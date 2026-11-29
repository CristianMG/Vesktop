#!/usr/bin/python3 -I
# Vesktop, a desktop app aiming to give you a snappier Discord Experience
# Copyright (c) 2026 Vendicated and Vesktop contributors
# SPDX-License-Identifier: GPL-3.0-or-later
"""
A minimal xdg-desktop-portal ScreenCast backend for SteamOS / Bazzite Game Mode.

Game Mode (gamescope) has no portal for screen sharing, so Chromium can't capture anything. gamescope already
publishes what it shows on screen as a PipeWire video node (the one Steam uses for recording and Remote Play); this
backend answers ScreenCast requests with it. There is only one thing to share, the screen, so there is no picker.

Apps never talk to gamescope's node directly: a small GStreamer bridge connects to it once, with a fixed format, and
re-publishes the picture as a node of its own. gamescope (3.17, at least with NVIDIA) crashes when a client
renegotiates buffers on its stream (its PipeWire thread frees buffers its compositor thread is still writing to), and
Chromium does exactly that when it can't import DMA-BUFs. The bridge also drops to 30 fps and scales to 1080p before
anything reaches the app.

Registered for XDG_CURRENT_DESKTOP=gamescope only (see install.sh), so desktop sessions keep their own portals.
"""

import atexit
import json
import subprocess
import sys
import time

import gi

gi.require_version("Gio", "2.0")
from gi.repository import Gio, GLib  # noqa: E402

BUS_NAME = "org.freedesktop.impl.portal.desktop.vesktopgamescope"
OBJECT_PATH = "/org/freedesktop/portal/desktop"

SOURCE_MONITOR = 1
CURSOR_HIDDEN, CURSOR_EMBEDDED = 1, 2

XML = """
<node>
  <interface name="org.freedesktop.impl.portal.ScreenCast">
    <method name="CreateSession">
      <arg type="o" name="handle" direction="in"/>
      <arg type="o" name="session_handle" direction="in"/>
      <arg type="s" name="app_id" direction="in"/>
      <arg type="a{sv}" name="options" direction="in"/>
      <arg type="u" name="response" direction="out"/>
      <arg type="a{sv}" name="results" direction="out"/>
    </method>
    <method name="SelectSources">
      <arg type="o" name="handle" direction="in"/>
      <arg type="o" name="session_handle" direction="in"/>
      <arg type="s" name="app_id" direction="in"/>
      <arg type="a{sv}" name="options" direction="in"/>
      <arg type="u" name="response" direction="out"/>
      <arg type="a{sv}" name="results" direction="out"/>
    </method>
    <method name="Start">
      <arg type="o" name="handle" direction="in"/>
      <arg type="o" name="session_handle" direction="in"/>
      <arg type="s" name="app_id" direction="in"/>
      <arg type="s" name="parent_window" direction="in"/>
      <arg type="a{sv}" name="options" direction="in"/>
      <arg type="u" name="response" direction="out"/>
      <arg type="a{sv}" name="results" direction="out"/>
    </method>
    <property name="AvailableSourceTypes" type="u" access="read"/>
    <property name="AvailableCursorModes" type="u" access="read"/>
    <property name="version" type="u" access="read"/>
  </interface>
</node>
"""

SESSION_XML = """
<node>
  <interface name="org.freedesktop.impl.portal.Session">
    <method name="Close"/>
    <signal name="Closed"/>
    <property name="version" type="u" access="read"/>
  </interface>
</node>
"""

RESPONSE_OK, RESPONSE_CANCELLED, RESPONSE_OTHER = 0, 1, 2


def log(*args):
    print("[vesktop-gamescope-portal]", *args, file=sys.stderr, flush=True)


BRIDGE_WIDTH, BRIDGE_HEIGHT, BRIDGE_FPS = 1920, 1080, 30


def find_node(name):
    """Id of the PipeWire Video/Source node called `name`, or None"""
    try:
        out = subprocess.run(["pw-dump"], capture_output=True, text=True, timeout=5, check=True).stdout
        objects = json.loads(out)
    except Exception as e:  # noqa: BLE001
        log("pw-dump failed:", e)
        return None
    for obj in objects:
        props = obj.get("info", {}).get("props", {})
        if obj.get("type", "").endswith(":Node") and props.get("node.name") == name:
            return obj["id"]
    return None


class Bridge:
    """gamescope's node → fixed-format GStreamer pipeline → a node of our own that apps may renegotiate freely"""

    count = 0

    def __init__(self):
        Bridge.count += 1
        self.name = f"vesktop-gamescope-share-{Bridge.count}"
        caps = f"video/x-raw,format=BGRx,width={BRIDGE_WIDTH},height={BRIDGE_HEIGHT},framerate={BRIDGE_FPS}/1"
        # gst-launch joins its arguments into one pipeline description; none of these contain spaces
        pipeline = [
            "pipewiresrc", "target-object=gamescope", "always-copy=true", "do-timestamp=true", "!",
            "videorate", "drop-only=true", "!", f"video/x-raw,framerate={BRIDGE_FPS}/1", "!",
            "videoconvert", "n-threads=4", "!", "videoscale", "n-threads=4", "!", caps, "!",
            "queue", "leaky=downstream", "max-size-buffers=2", "!",
            "pipewiresink", "mode=provide", f"stream-properties=props,media.class=Video/Source,node.name={self.name}",
        ]  # fmt: skip
        self.proc = subprocess.Popen(
            ["gst-launch-1.0", "-q", *pipeline],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )

    def wait_node(self, timeout=5.0):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self.proc.poll() is not None:
                log("bridge exited:", (self.proc.stderr.read() or b"").decode(errors="replace").strip()[:300])
                return None
            node = find_node(self.name)
            if node is not None:
                return node
            time.sleep(0.15)
        log("bridge node did not show up")
        return None

    def stop(self):
        if self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self.proc.kill()


class Portal:
    def __init__(self, connection):
        self.connection = connection
        self.sessions = {}
        self.bridges = {}
        atexit.register(lambda: [b.stop() for b in self.bridges.values()])
        node_info = Gio.DBusNodeInfo.new_for_xml(XML)
        self.session_info = Gio.DBusNodeInfo.new_for_xml(SESSION_XML).interfaces[0]
        connection.register_object(OBJECT_PATH, node_info.interfaces[0], self.on_call, self.on_get_property, None)

    # ── sessions ──

    def export_session(self, path):
        def on_call(conn, sender, obj_path, iface, method, params, invocation):
            if method == "Close":
                self.close_session(path)
                invocation.return_value(None)

        def on_get(conn, sender, obj_path, iface, prop):
            return GLib.Variant("u", 1) if prop == "version" else None

        reg_id = self.connection.register_object(path, self.session_info, on_call, on_get, None)
        self.sessions[path] = reg_id

    def close_session(self, path):
        bridge = self.bridges.pop(path, None)
        if bridge:
            bridge.stop()
        reg_id = self.sessions.pop(path, None)
        if reg_id is not None:
            self.connection.unregister_object(reg_id)
            log("session closed", path)

    # ── interface ──

    def on_get_property(self, conn, sender, obj_path, iface, prop):
        if prop == "AvailableSourceTypes":
            return GLib.Variant("u", SOURCE_MONITOR)
        if prop == "AvailableCursorModes":
            return GLib.Variant("u", CURSOR_HIDDEN | CURSOR_EMBEDDED)
        if prop == "version":
            return GLib.Variant("u", 4)
        return None

    def on_call(self, conn, sender, obj_path, iface, method, params, invocation):
        reply = lambda code, results: invocation.return_value(  # noqa: E731
            GLib.Variant("(ua{sv})", (code, results))
        )

        if method == "CreateSession":
            _handle, session_handle, app_id, _options = params.unpack()
            self.export_session(session_handle)
            log("session created", session_handle, "for", app_id or "?")
            reply(RESPONSE_OK, {"session_id": GLib.Variant("s", session_handle)})

        elif method == "SelectSources":
            # one source only (the screen), so nothing to choose
            reply(RESPONSE_OK, {})

        elif method == "Start":
            _handle, session_handle, _app_id, _parent, _options = params.unpack()
            if find_node("gamescope") is None:
                log("no gamescope video node: is this Game Mode?")
                reply(RESPONSE_OTHER, {})
                return
            old = self.bridges.pop(session_handle, None)
            if old:
                old.stop()
            bridge = Bridge()
            node_id = bridge.wait_node()
            if node_id is None:
                bridge.stop()
                reply(RESPONSE_OTHER, {})
                return
            self.bridges[session_handle] = bridge
            props = {
                "source_type": GLib.Variant("u", SOURCE_MONITOR),
                "size": GLib.Variant("(ii)", (BRIDGE_WIDTH, BRIDGE_HEIGHT)),
            }
            log("sharing gamescope through", bridge.name, "node", node_id)
            reply(
                RESPONSE_OK,
                {
                    "streams": GLib.Variant("a(ua{sv})", [(node_id, props)]),
                    "persist_mode": GLib.Variant("u", 0),
                },
            )
        else:
            invocation.return_dbus_error("org.freedesktop.DBus.Error.UnknownMethod", method)


def main():
    loop = GLib.MainLoop()
    holder = {}

    def on_bus(conn, _name):
        holder["portal"] = Portal(conn)

    def on_name(_conn, name):
        log("ready as", name)

    def on_lost(_conn, name):
        log("could not own", name)
        loop.quit()

    Gio.bus_own_name(Gio.BusType.SESSION, BUS_NAME, Gio.BusNameOwnerFlags.NONE, on_bus, on_name, on_lost)
    loop.run()


if __name__ == "__main__":
    main()

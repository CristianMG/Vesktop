#!/bin/sh
# Vesktop, a desktop app aiming to give you a snappier Discord Experience
# Copyright (c) 2026 Vendicated and Vesktop contributors
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Installs the gamescope ScreenCast portal backend for the current user (works on immutable systems: nothing goes
# to /usr). Only Game Mode (XDG_CURRENT_DESKTOP=gamescope) uses it; desktop sessions keep their portals.
#
#   ./install.sh            install / update
#   ./install.sh --remove   uninstall

set -eu

NAME=vesktopgamescope
BUS=org.freedesktop.impl.portal.desktop.$NAME
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
CONFIG="${XDG_CONFIG_HOME:-$HOME/.config}"
DIR="$DATA/vesktop-gamescope-portal"
PORTALS="$DIR/portals"
DBUS_SERVICE="$DATA/dbus-1/services/$BUS.service"
# XDG_DESKTOP_PORTAL_DIR also moves where the portal reads its *-portals.conf from
PORTAL_CONF="$PORTALS/gamescope-portals.conf"
DROPIN="$CONFIG/systemd/user/xdg-desktop-portal.service.d/vesktop-gamescope.conf"
SRC="$(cd "$(dirname "$0")" && pwd)"

restart_portal() {
    # the session bus only notices new activatable services after a reload
    busctl --user call org.freedesktop.DBus /org/freedesktop/DBus org.freedesktop.DBus ReloadConfig >/dev/null 2>&1 || true
    systemctl --user daemon-reload
    systemctl --user restart xdg-desktop-portal.service || true
}

if [ "${1:-}" = "--remove" ]; then
    rm -rf "$DIR" "$DBUS_SERVICE" "$DROPIN"
    pkill -f "[v]esktop-gamescope-portal.py" || true
    restart_portal
    echo "removed"
    exit 0
fi

command -v pw-dump >/dev/null || { echo "pw-dump (PipeWire) is required" >&2; exit 1; }
python3 -I -c 'import gi; gi.require_version("Gio", "2.0")' || { echo "PyGObject is required" >&2; exit 1; }

mkdir -p "$PORTALS" "$(dirname "$DBUS_SERVICE")" "$(dirname "$DROPIN")"

install -m 755 "$SRC/vesktop-gamescope-portal.py" "$DIR/vesktop-gamescope-portal.py"

cat > "$PORTALS/$NAME.portal" <<EOF
[portal]
DBusName=$BUS
Interfaces=org.freedesktop.impl.portal.ScreenCast;
UseIn=gamescope
EOF

cat > "$DBUS_SERVICE" <<EOF
[D-BUS Service]
Name=$BUS
Exec=/usr/bin/python3 -I $DIR/vesktop-gamescope-portal.py
EOF

# Game Mode had no backend at all: ScreenCast is the only thing this adds there (default=none keeps the rest as is,
# otherwise the portal would fall back to gtk for everything)
cat > "$PORTAL_CONF" <<EOF
[preferred]
default=none
org.freedesktop.impl.portal.ScreenCast=$NAME
EOF

# XDG_DESKTOP_PORTAL_DIR replaces the system portal directory (portals and their configuration), so the system ones
# are linked next to ours, refreshed on every start to follow system updates
cat > "$DROPIN" <<EOF
[Service]
Environment=XDG_DESKTOP_PORTAL_DIR=$PORTALS
ExecStartPre=/bin/sh -c 'find "$PORTALS" -type l -delete; ln -sf /usr/share/xdg-desktop-portal/portals/*.portal /usr/share/xdg-desktop-portal/*-portals.conf "$PORTALS/"'
EOF

restart_portal
echo "installed: Game Mode can now share its screen through $BUS"

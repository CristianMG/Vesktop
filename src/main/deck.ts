/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { app, BrowserWindow, ipcMain, screen } from "electron";
import { DeckEnvironment, DeckIpcEvents } from "shared/deck";

import { CommandLine } from "./cli";
import { Settings } from "./settings";
import { validateSender } from "./utils/ipcWrappers";
import { execSteamURL, isDeckGameMode } from "./utils/steamOS";
import { loadView } from "./vesktopStatic";

const isGamescope = process.env.XDG_CURRENT_DESKTOP === "gamescope" || !!process.env.GAMESCOPE_WAYLAND_DISPLAY;
const isSteam = !!process.env.SteamGameId || !!process.env.SteamAppId || !!process.env.STEAM_COMPAT_CLIENT_INSTALL_PATH;

/**
 * gamescope (SteamOS / Bazzite Game Mode) needs a few things from Chromium, set before it starts its other processes:
 *  - the GPU process crashes in its seccomp sandbox under Steam's runtime: no GPU sandbox
 *  - screen sharing: gamescope publishes its output as a PipeWire stream, reachable through the ScreenCast portal
 *    (packaging/steamos/gamescope-screencast). Chromium only uses PipeWire capture "under Wayland", so the capture
 *    code is told it is, while the window itself stays on XWayland (Ozone has already picked X11 by now).
 */
function applyGamescopeSwitches() {
    if (!isGamescope) return;
    app.commandLine.appendSwitch("disable-gpu-sandbox");

    process.env.XDG_SESSION_TYPE = "wayland";
    process.env.WAYLAND_DISPLAY ??= process.env.GAMESCOPE_WAYLAND_DISPLAY || "gamescope-0";

    const features = app.commandLine.getSwitchValue("enable-features").split(",").filter(Boolean);
    if (!features.includes("WebRTCPipeWireCapturer")) features.push("WebRTCPipeWireCapturer");
    app.commandLine.appendSwitch("enable-features", features.join(","));
}

applyGamescopeSwitches();

/** Screen capture goes through the ScreenCast portal (one source, chosen there) rather than a list of windows */
export const capturesThroughPortal = () => isGamescope;

export const deckEnvironment: DeckEnvironment = {
    isGameMode: isDeckGameMode,
    isGamescope,
    isSteam,
    forcedByCli: !!CommandLine.values["gamepad-ui"]
};

ipcMain.on(DeckIpcEvents.GET_ENVIRONMENT, e => {
    validateSender(e.senderFrame, DeckIpcEvents.GET_ENVIRONMENT);
    e.returnValue = deckEnvironment;
});

ipcMain.handle(DeckIpcEvents.OPEN_KEYBOARD, e => {
    validateSender(e.senderFrame, DeckIpcEvents.OPEN_KEYBOARD);
    // Only Steam can show its keyboard; outside of Steam the system IME (if any) handles focused inputs.
    if (!isSteam && !isGamescope) return false;
    execSteamURL("steam://open/keyboard");
    return true;
});

ipcMain.handle(DeckIpcEvents.CLOSE_KEYBOARD, e => {
    validateSender(e.senderFrame, DeckIpcEvents.CLOSE_KEYBOARD);
    if (!isSteam && !isGamescope) return;
    execSteamURL("steam://close/keyboard");
});

/**
 * Trusted mouse input for the gamepad pointer: events synthesized in the page can't reach a cross-origin captcha.
 * Goes through the DevTools protocol, which routes input into out-of-process frames (webContents.sendInputEvent
 * doesn't). Coordinates are CSS pixels of the top frame, as the page measures them.
 */
async function mouse(
    wc: Electron.WebContents,
    type: "mouseMoved" | "mousePressed" | "mouseReleased",
    x: number,
    y: number
) {
    if (!wc.debugger.isAttached()) wc.debugger.attach("1.3");
    await wc.debugger.sendCommand("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        button: type === "mouseMoved" ? "none" : "left",
        buttons: type === "mousePressed" ? 1 : 0,
        clickCount: type === "mouseMoved" ? 0 : 1,
        pointerType: "mouse"
    });
}

ipcMain.handle(DeckIpcEvents.POINTER, async (e, kind: "move" | "click", x: number, y: number) => {
    validateSender(e.senderFrame, DeckIpcEvents.POINTER);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const wc = e.sender;
    try {
        await mouse(wc, "mouseMoved", x, y);
        if (kind !== "click") return;
        await mouse(wc, "mousePressed", x, y);
        await new Promise(r => setTimeout(r, 50 + Math.random() * 60));
        await mouse(wc, "mouseReleased", x, y);
    } catch (err) {
        console.error("[gamepad UI] pointer input failed", err);
    }
});

ipcMain.handle(DeckIpcEvents.SET_FULLSCREEN, (e, value: boolean) => {
    validateSender(e.senderFrame, DeckIpcEvents.SET_FULLSCREEN);
    BrowserWindow.fromWebContents(e.sender)?.setFullScreen(!!value);
});

/**
 * Whether the windows shown before the gamepad UI (first launch, startup error) should be controller-driven and full
 * screen. Same rule as the renderer's enabledAtStartup, plus any gamescope session launched by Steam (Bazzite and
 * other SteamOS-likes don't always set SteamOS=1).
 */
export function useGamepadDialogs() {
    const { mode = "auto" } = Settings.store.gamepadUi ?? {};
    if (deckEnvironment.forcedByCli) return true;
    if (mode === "never") return false;
    if (mode === "always") return true;
    return deckEnvironment.isGameMode || (deckEnvironment.isGamescope && deckEnvironment.isSteam);
}

/** Query params that switch a static view (see static/views/gamepad-nav.js) to controller mode */
export function gamepadViewParams(params = new URLSearchParams()) {
    if (useGamepadDialogs()) params.set("gamepad", "1");
    return params;
}

export type StartupErrorAction = "repair" | "quit" | "dismiss";

/** Controller-driven replacement for the native startup error message box */
export function showGamepadStartupError(error: unknown, canDismiss: boolean) {
    return new Promise<StartupErrorAction>(resolve => {
        const win = new BrowserWindow({
            fullscreen: true,
            frame: false,
            backgroundColor: "#313338",
            autoHideMenuBar: true,
            alwaysOnTop: true
        });

        let done = false;
        const finish = (action: StartupErrorAction) => {
            if (done) return;
            done = true;
            resolve(action);
            if (!win.isDestroyed()) win.close();
        };

        win.webContents.on("console-message", ({ message }) => {
            if (!message.startsWith("choice:")) return;
            const action = message.slice(7) as StartupErrorAction;
            if (action === "repair" || action === "quit" || action === "dismiss") finish(action);
        });
        win.on("closed", () => finish(canDismiss ? "dismiss" : "quit"));

        const params = new URLSearchParams({ gamepad: "1", error: String(error) });
        if (canDismiss) params.set("dismiss", "1");
        loadView(win, "startup-error.html", params);
        win.focus();
    });
}

/**
 * On a 4K TV, Discord's own screens (its settings, dialogs, the classic UI) are laid out for a desktop and become
 * unreadably small. In gamepad mode every window is zoomed so it lays out like 1080p. The gamepad UI sizes itself from
 * the viewport height, so it looks the same either way.
 */
function applyTvZoom(win: BrowserWindow) {
    if (win.isDestroyed() || !useGamepadDialogs()) return;
    const { height } = screen.getDisplayMatching(win.getBounds()).size;
    const factor = height > 1300 ? Math.round((height / 1080) * 100) / 100 : 1;
    if (win.webContents.getZoomFactor() !== factor) win.webContents.setZoomFactor(factor);
}

app.on("browser-window-created", (_, win) => {
    win.webContents.on("did-finish-load", () => applyTvZoom(win));
    win.on("enter-full-screen", () => applyTvZoom(win));
});

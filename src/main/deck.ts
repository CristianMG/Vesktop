/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { BrowserWindow, ipcMain } from "electron";
import { DeckEnvironment, DeckIpcEvents } from "shared/deck";

import { CommandLine } from "./cli";
import { validateSender } from "./utils/ipcWrappers";
import { execSteamURL, isDeckGameMode } from "./utils/steamOS";

const isGamescope = process.env.XDG_CURRENT_DESKTOP === "gamescope" || !!process.env.GAMESCOPE_WAYLAND_DISPLAY;
const isSteam = !!process.env.SteamGameId || !!process.env.SteamAppId || !!process.env.STEAM_COMPAT_CLIENT_INSTALL_PATH;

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

ipcMain.handle(DeckIpcEvents.SET_FULLSCREEN, (e, value: boolean) => {
    validateSender(e.senderFrame, DeckIpcEvents.SET_FULLSCREEN);
    BrowserWindow.fromWebContents(e.sender)?.setFullScreen(!!value);
});

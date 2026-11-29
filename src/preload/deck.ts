/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ipcRenderer } from "electron/renderer";
import { DeckEnvironment, DeckIpcEvents } from "shared/deck";

export const DeckNative = {
    getEnvironment: () => ipcRenderer.sendSync(DeckIpcEvents.GET_ENVIRONMENT) as DeckEnvironment,
    openKeyboard: () => ipcRenderer.invoke(DeckIpcEvents.OPEN_KEYBOARD) as Promise<boolean>,
    closeKeyboard: () => ipcRenderer.invoke(DeckIpcEvents.CLOSE_KEYBOARD) as Promise<void>,
    setFullscreen: (value: boolean) => ipcRenderer.invoke(DeckIpcEvents.SET_FULLSCREEN, value) as Promise<void>,
    pointer: (kind: "move" | "click", x: number, y: number) =>
        ipcRenderer.invoke(DeckIpcEvents.POINTER, kind, x, y) as Promise<void>
};

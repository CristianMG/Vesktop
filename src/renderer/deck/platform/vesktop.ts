/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { VesktopLogger } from "../../logger";
import { Settings } from "../../settings";
import type { DeckPlatform } from "./platform";

export function createVesktopPlatform(): DeckPlatform {
    const env = VesktopNative.deck.getEnvironment();
    const hasSteamKeyboard = env.isGameMode || env.isSteam || env.isGamescope;

    return {
        env,
        openKeyboard: () => (hasSteamKeyboard ? VesktopNative.deck.openKeyboard() : Promise.resolve(false)),
        closeKeyboard: () => (hasSteamKeyboard ? VesktopNative.deck.closeKeyboard() : Promise.resolve()),
        pointer: (kind, x, y) => void VesktopNative.deck.pointer(kind, x, y),
        loadSettings: () => ({ ...Settings.store.gamepadUi }),
        saveSettings: settings => (Settings.store.gamepadUi = settings),
        log: (...args) => VesktopLogger.log("[gamepad UI]", ...args),
        error: (...args) => VesktopLogger.error("[gamepad UI]", ...args)
    };
}

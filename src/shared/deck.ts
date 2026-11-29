/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Everything specific to the gamepad ("Deck") UI lives in files named deck.* or under renderer/deck.
// Keeping it out of the upstream enums and files keeps merges from upstream Vesktop trivial.

export const enum DeckIpcEvents {
    GET_ENVIRONMENT = "VCD_DECK_GET_ENVIRONMENT",
    OPEN_KEYBOARD = "VCD_DECK_OPEN_KEYBOARD",
    CLOSE_KEYBOARD = "VCD_DECK_CLOSE_KEYBOARD",
    SET_FULLSCREEN = "VCD_DECK_SET_FULLSCREEN",
    POINTER = "VCD_DECK_POINTER"
}

export interface DeckEnvironment {
    /** Running inside SteamOS Game Mode (gamescope + Steam gamepad UI) */
    isGameMode: boolean;
    /** Running under gamescope at all (Game Mode, or a nested gamescope session) */
    isGamescope: boolean;
    /** Launched by Steam (as a non-Steam game or otherwise) */
    isSteam: boolean;
    /** Started with --gamepad-ui */
    forcedByCli: boolean;
}

export type DeckUiMode = "auto" | "always" | "never";
export type DeckGlyphStyle = "auto" | "xbox" | "playstation" | "nintendo";

export interface DeckSettings {
    /** auto: only in SteamOS Game Mode (or with --gamepad-ui) */
    mode?: DeckUiMode;
    /** UI scale multiplier, 0.8 - 1.6 */
    scale?: number;
    haptics?: boolean;
    glyphs?: DeckGlyphStyle;
    /** Show in-app toasts for mentions and DMs */
    toasts?: boolean;
    /** Open the Steam on-screen keyboard automatically when writing */
    autoKeyboard?: boolean;
    /** Collapse the channel column while reading a chat on narrow screens */
    focusLayout?: boolean;
}

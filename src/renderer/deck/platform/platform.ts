/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { DeckEnvironment, DeckSettings } from "shared/deck";

/** What the gamepad UI needs from the app around it (Vesktop today, a browser for the preview) */
export interface DeckPlatform {
    env: DeckEnvironment;
    /** show the system on-screen keyboard (Steam's in Game Mode). Returns false if there is none */
    openKeyboard(): Promise<boolean>;
    closeKeyboard(): Promise<void>;
    /**
     * Real (trusted) mouse input at a point of the page, in CSS pixels. Needed for content web pages can't script,
     * like a captcha in a cross-origin frame.
     */
    pointer(kind: "move" | "click", x: number, y: number): void;
    loadSettings(): DeckSettings;
    saveSettings(settings: DeckSettings): void;
    log(...args: unknown[]): void;
    error(...args: unknown[]): void;
}

let current: DeckPlatform | null = null;

export function setPlatform(platform: DeckPlatform) {
    current = platform;
}

export const platform: DeckPlatform = new Proxy({} as DeckPlatform, {
    get(_, key) {
        if (!current) throw new Error("Gamepad UI: no platform set");
        return current[key as keyof DeckPlatform];
    }
});

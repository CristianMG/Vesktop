/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Gamepad UI for Vesktop: plugs the Discord engine and the Vesktop platform into the generic UI.
 * See docs/gamepad-ui.md.
 */

import { enabledAtStartup, setActive, startDeck } from "./boot";
import { discordEngine } from "./engine/discord";
import { createVesktopPlatform } from "./platform/vesktop";

const platform = createVesktopPlatform();
const start = () => startDeck(discordEngine, platform).catch(e => platform.error("failed to start", e));

if (enabledAtStartup(platform)) {
    start();
} else {
    // Opt in at runtime with F9, without restarting
    const onKey = (e: KeyboardEvent) => {
        if (e.key !== "F9") return;
        window.removeEventListener("keydown", onKey, true);
        e.preventDefault();
        start().then(() => setActive(true));
    };
    window.addEventListener("keydown", onKey, true);
}

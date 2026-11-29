/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { DeckGlyphStyle } from "shared/deck";

import type { ControllerFamily, DeckButton } from "../input/gamepad";
import { deckSettingsStore, ui } from "../state";

type Style = Exclude<DeckGlyphStyle, "auto"> | "steam";

const FACE: Record<Style, Partial<Record<DeckButton, string>>> = {
    xbox: { A: "A", B: "B", X: "X", Y: "Y" },
    steam: { A: "A", B: "B", X: "X", Y: "Y" },
    playstation: { A: "✕", B: "○", X: "□", Y: "△" },
    // standard mapping is positional: the bottom button is "B" on Nintendo controllers
    nintendo: { A: "B", B: "A", X: "Y", Y: "X" }
};

const SHOULDERS: Record<Style, Partial<Record<DeckButton, string>>> = {
    xbox: { LB: "LB", RB: "RB", LT: "LT", RT: "RT", L3: "LS", R3: "RS" },
    steam: { LB: "L1", RB: "R1", LT: "L2", RT: "R2", L3: "L3", R3: "R3" },
    playstation: { LB: "L1", RB: "R1", LT: "L2", RT: "R2", L3: "L3", R3: "R3" },
    nintendo: { LB: "L", RB: "R", LT: "ZL", RT: "ZR", L3: "LS", R3: "RS" }
};

const SYSTEM: Record<Style, Partial<Record<DeckButton, string>>> = {
    xbox: { SELECT: "⧉", START: "≡" },
    steam: { SELECT: "⧉", START: "≡" },
    playstation: { SELECT: "▤", START: "≡" },
    nintendo: { SELECT: "−", START: "+" }
};

const DPAD: Partial<Record<DeckButton, string>> = { UP: "▲", DOWN: "▼", LEFT: "◀", RIGHT: "▶" };

export function resolveStyle(setting: DeckGlyphStyle, family: ControllerFamily | null): Style {
    if (setting !== "auto") return setting;
    if (family === "playstation" || family === "nintendo" || family === "steam") return family;
    return "xbox";
}

export function useGlyphStyle() {
    const setting = deckSettingsStore.use(s => s.glyphs);
    const family = ui.use(s => s.controller);
    return resolveStyle(setting, family);
}

export function glyphLabel(button: DeckButton, style: Style) {
    return FACE[style][button] ?? SHOULDERS[style][button] ?? SYSTEM[style][button] ?? DPAD[button] ?? button;
}

export function Glyph({ button, extra }: { button: DeckButton | "RSTICK" | "DPAD"; extra?: string }) {
    const style = useGlyphStyle();

    if (button === "RSTICK") return <span className="vd-glyph vd-glyph-stick">R</span>;
    if (button === "DPAD") return <span className="vd-glyph vd-glyph-dpad">✥</span>;

    const label = glyphLabel(button, style);
    const kind = FACE[style][button]
        ? "face"
        : SHOULDERS[style][button]
          ? "shoulder"
          : SYSTEM[style][button]
            ? "system"
            : "dpad";

    return (
        <span className={`vd-glyph vd-glyph-${kind} vd-glyph-${style}`} data-button={button}>
            {label}
            {extra}
        </span>
    );
}

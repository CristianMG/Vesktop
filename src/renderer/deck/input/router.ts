/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Turns button presses into DOM events.
 *
 * A "vd-button" CustomEvent is dispatched on the focused element and bubbles up: the element itself, then its zone,
 * its layer, and finally the app root get a chance to handle it. This keeps every component's controls next to the
 * component and needs no central registry.
 *
 * When Discord itself shows something (a dialog, the classic UI), the same buttons drive Discord's own DOM with
 * generic spatial navigation instead.
 */

import { platform } from "../platform/platform";
import { deckSettingsStore, ui } from "../state";
import { activeLayer, Direction, focusFirst, move } from "./focus";
import { ButtonEvent, DeckButton, Gamepad } from "./gamepad";
import { clickPointer, nudgePointer, pointerActive } from "./pointer";

export type DeckButtonEvent = CustomEvent<ButtonEvent>;

const DIRECTIONS = new Set<DeckButton>(["UP", "DOWN", "LEFT", "RIGHT"]);

let root: HTMLElement | null = null;
let toggleUi: () => void = () => {};
let foreignContainer: () => HTMLElement | null = () => null;

export function initRouter(opts: {
    root: HTMLElement;
    toggle: () => void;
    getForeignContainer: () => HTMLElement | null;
}) {
    root = opts.root;
    toggleUi = opts.toggle;
    foreignContainer = opts.getForeignContainer;

    const offButton = Gamepad.onButton(route);
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
        offButton();
        window.removeEventListener("keydown", onKeyDown, true);
    };
}

function haptic(kind: Parameters<typeof Gamepad.rumble>[0]) {
    if (deckSettingsStore.get().haptics) Gamepad.rumble(kind);
}

function dispatchKey(target: Element, key: string) {
    const init: KeyboardEventInit = { key, code: key, bubbles: true, cancelable: true };
    target.dispatchEvent(new KeyboardEvent("keydown", init));
    target.dispatchEvent(new KeyboardEvent("keyup", init));
}

/** Gamepad over UI we don't own: Discord dialogs, context menus, or the whole classic client */
function routeForeign(container: HTMLElement, e: ButtonEvent) {
    const active = document.activeElement as HTMLElement | null;
    const focusedInside = !!active && container.contains(active) && active !== container;

    // A captcha is up: the controller drives a mouse pointer (see pointer.ts)
    if (pointerActive()) {
        if (DIRECTIONS.has(e.button)) nudgePointer(e.button as Direction, e.repeat);
        else if (e.button === "A" && !e.repeat && !e.long) {
            haptic("confirm");
            clickPointer();
        } else if (e.button === "B" && !e.repeat && !e.long) dispatchKey(active ?? container, "Escape");
        return;
    }

    if (DIRECTIONS.has(e.button)) {
        // sliders and selects use arrow keys themselves
        if (focusedInside && active!.matches("[role='slider'], input[type='range']")) {
            dispatchKey(active!, "Arrow" + e.button[0] + e.button.slice(1).toLowerCase());
            return;
        }
        if (!move(container, e.button as Direction, true)) haptic("tick");
        return;
    }

    switch (e.button) {
        case "A":
            if (e.repeat || e.long) return;
            if (!focusedInside) {
                focusFirst(container, true);
                return;
            }
            haptic("confirm");
            if (active!.matches("input, textarea, [contenteditable='true']")) {
                platform.openKeyboard();
            } else {
                active!.click();
            }
            return;
        case "B":
            if (e.repeat || e.long) return;
            dispatchKey(active ?? document.body, "Escape");
            return;
        case "LT":
        case "RT":
            (findScrollable(active) ?? container).scrollBy({
                top: (e.button === "LT" ? -0.8 : 0.8) * innerHeight,
                behavior: "smooth"
            });
            return;
    }
}

function findScrollable(from: Element | null): HTMLElement | null {
    let el = from as HTMLElement | null;
    while (el && el !== document.body) {
        const style = getComputedStyle(el);
        if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) return el;
        el = el.parentElement;
    }
    return null;
}

let lastSelect = 0;
let lastStart = 0;

export function route(e: ButtonEvent) {
    if (!root) return;
    const state = ui.get();

    // View + Menu together toggles between the gamepad UI and the classic UI, from anywhere
    if (!e.repeat && !e.long && (e.button === "SELECT" || e.button === "START")) {
        const now = performance.now();
        if (e.button === "SELECT") lastSelect = now;
        else lastStart = now;
        if (Gamepad.isHeld(e.button === "SELECT" ? "START" : "SELECT") || Math.abs(lastSelect - lastStart) < 120) {
            lastSelect = lastStart = 0;
            toggleUi();
            haptic("confirm");
            return;
        }
    }

    if (!state.active || state.foreignDialog) {
        const container = foreignContainer();
        if (container) routeForeign(container, e);
        return;
    }

    // Our UI: dispatch to the focused element, falling back to the active layer
    const layer = activeLayer(root);
    let target = document.activeElement as HTMLElement | null;
    if (!target || !layer.contains(target)) target = layer;

    const event = new CustomEvent("vd-button", { detail: e, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    if (event.defaultPrevented) return;

    if (DIRECTIONS.has(e.button)) {
        if (move(root, e.button as Direction)) haptic("tick");
        else if (!e.repeat) {
            haptic("error");
            root.dispatchEvent(new CustomEvent("vd-edge", { detail: e.button }));
        }
    }
}

// ───────────────────────────── keyboard ─────────────────────────────

const KEYMAP: Record<string, DeckButton> = {
    ArrowUp: "UP",
    ArrowDown: "DOWN",
    ArrowLeft: "LEFT",
    ArrowRight: "RIGHT",
    Enter: "A",
    " ": "A",
    Escape: "B",
    Backspace: "B",
    PageUp: "LT",
    PageDown: "RT",
    "[": "LB",
    "]": "RB",
    ContextMenu: "Y",
    F10: "START",
    F8: "SELECT"
};

function isTextField(el: Element | null) {
    return !!el?.matches(
        "input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable='true']"
    );
}

/**
 * The keyboard feeds the same pipeline, which makes the UI testable on a desktop and works with
 * Steam Input layouts that map the controller to keys.
 */
function onKeyDown(e: KeyboardEvent) {
    if (!root) return;

    if (e.key === "F9") {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleUi();
        return;
    }

    const state = ui.get();
    if (!state.active || state.foreignDialog) return;

    const target = e.target as HTMLElement;
    const inOurUi = root.contains(target) || target === document.body || target === document.documentElement;
    if (!inOurUi) return;

    if (isTextField(target)) {
        // typing: only leave the field with Escape or vertical arrows. Enter is handled by the field itself.
        const button = e.key === "Escape" ? "B" : e.key === "ArrowUp" ? "UP" : e.key === "ArrowDown" ? "DOWN" : null;
        if (button && !e.isComposing) {
            e.preventDefault();
            Gamepad.emit({ button, repeat: e.repeat, long: false, source: "keyboard" });
        }
        // Not stopped here so React (our composer) still sees Enter. The deck root stops it from bubbling further,
        // which keeps Discord's global "type anywhere to focus the chat box" from stealing our keystrokes.
        return;
    }

    const button = KEYMAP[e.key];
    // Never let keys reach Discord's hidden client while our UI is up
    e.stopImmediatePropagation();
    if (!button || e.ctrlKey || e.altKey || e.metaKey) return;

    e.preventDefault();
    Gamepad.emit({ button, repeat: e.repeat, long: false, source: "keyboard" });
}

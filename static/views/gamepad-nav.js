/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Controller navigation for the static views (first launch, startup error), so nothing before the gamepad UI needs a
// mouse. Only active with ?gamepad=1. Self-contained on purpose: these pages load before Vencord and React.
//
// Markup contract:
//   [data-nav]            focusable stop (buttons, selects and checkbox rows are picked up automatically)
//   [data-nav-back]       clicked on B / Escape
//   [data-nav-autofocus]  focused first
// A / Enter clicks the focused element; on a row containing a checkbox it toggles it; on a <select>, A and
// left/right cycle the options.

(() => {
    if (new URLSearchParams(location.search).get("gamepad") !== "1") return;
    document.documentElement.classList.add("gamepad");

    const SELECTOR = "[data-nav], button, select";
    const REPEAT_DELAY = 400;
    const REPEAT_RATE = 120;
    const DEADZONE = 0.5;

    const stops = () => [...document.querySelectorAll(SELECTOR)].filter(el => !el.disabled && el.offsetParent !== null);

    function focus(el) {
        if (!el) return;
        if (!el.hasAttribute("tabindex") && !/^(BUTTON|SELECT|INPUT)$/.test(el.tagName)) el.tabIndex = 0;
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    function current() {
        const all = stops();
        const active = document.activeElement;
        return all.find(el => el === active || el.contains(active));
    }

    function move(dir) {
        const all = stops();
        const from = current();
        if (!from) return focus(document.querySelector("[data-nav-autofocus]") ?? all[0]);

        const a = from.getBoundingClientRect();
        const ax = a.left + a.width / 2;
        const ay = a.top + a.height / 2;
        let best;
        let bestScore = Infinity;

        for (const el of all) {
            if (el === from) continue;
            const b = el.getBoundingClientRect();
            const dx = b.left + b.width / 2 - ax;
            const dy = b.top + b.height / 2 - ay;
            const primary = dir === "up" ? -dy : dir === "down" ? dy : dir === "left" ? -dx : dx;
            if (primary <= 1) continue;
            const secondary = dir === "up" || dir === "down" ? Math.abs(dx) : Math.abs(dy);
            const score = primary + secondary * 2;
            if (score < bestScore) {
                bestScore = score;
                best = el;
            }
        }

        if (best) focus(best);
    }

    function cycleSelect(select, delta) {
        const n = select.options.length;
        select.selectedIndex = (select.selectedIndex + delta + n) % n;
        select.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function activate() {
        const el = current();
        if (!el) return;
        const select = el.tagName === "SELECT" ? el : el.querySelector("select");
        if (select) return cycleSelect(select, 1);
        const checkbox = el.matches("input[type=checkbox]") ? el : el.querySelector("input[type=checkbox]");
        if (checkbox) {
            checkbox.checked = !checkbox.checked;
            checkbox.dispatchEvent(new Event("change", { bubbles: true }));
            return;
        }
        el.click();
    }

    function back() {
        document.querySelector("[data-nav-back]")?.click();
    }

    function press(action) {
        const el = current();
        const select = el?.tagName === "SELECT" ? el : el?.querySelector("select");
        if (select && (action === "left" || action === "right")) return cycleSelect(select, action === "left" ? -1 : 1);

        if (action === "a") activate();
        else if (action === "b") back();
        else move(action);
    }

    // Keyboard (also what Steam Input sends with a keyboard-style layout)
    window.addEventListener(
        "keydown",
        e => {
            const map = {
                ArrowUp: "up",
                ArrowDown: "down",
                ArrowLeft: "left",
                ArrowRight: "right",
                Enter: "a",
                " ": "a",
                Escape: "b",
                Backspace: "b"
            };
            const action = map[e.key];
            if (!action) return;
            e.preventDefault();
            press(action);
        },
        true
    );

    // Gamepad API, standard mapping
    const held = new Map();
    // Buttons already down when a pad first shows up (e.g. the A that launched the app from Steam; Chromium only
    // exposes a pad after one of its buttons is pressed) wait for a release
    const seenPads = new Set();
    function poll(now) {
        const pads = navigator.getGamepads?.() ?? [];
        const state = { a: false, b: false, up: false, down: false, left: false, right: false };
        let newPad = false;

        for (const pad of pads) {
            if (!pad) continue;
            if (!seenPads.has(pad.index)) {
                seenPads.add(pad.index);
                newPad = true;
            }
            const btn = i => !!pad.buttons[i]?.pressed;
            const [x = 0, y = 0] = pad.axes;
            state.a ||= btn(0);
            state.b ||= btn(1);
            state.up ||= btn(12) || y < -DEADZONE;
            state.down ||= btn(13) || y > DEADZONE;
            state.left ||= btn(14) || x < -DEADZONE;
            state.right ||= btn(15) || x > DEADZONE;
        }

        for (const [action, pressed] of Object.entries(state)) {
            const since = held.get(action);
            if (!pressed) {
                held.delete(action);
                continue;
            }
            if (since === undefined && newPad) {
                held.set(action, { start: -Infinity, last: Infinity, stale: true });
            } else if (since?.stale) {
                // ignore until released
            } else if (since === undefined) {
                held.set(action, { start: now, last: now });
                press(action);
            } else if (
                action !== "a" &&
                action !== "b" &&
                now - since.start > REPEAT_DELAY &&
                now - since.last > REPEAT_RATE
            ) {
                since.last = now;
                press(action);
            }
        }

        requestAnimationFrame(poll);
    }

    function init() {
        focus(document.querySelector("[data-nav-autofocus]") ?? stops()[0]);
        requestAnimationFrame(poll);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
    else init();
})();

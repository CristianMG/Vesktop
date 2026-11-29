/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Reads controllers through the standard Gamepad API.
 *
 * In SteamOS Game Mode, Steam Input exposes every controller (Deck built-in controls, Xbox, DualSense, Switch Pro…)
 * as a virtual XInput pad with the "standard" mapping, as long as the per-game layout is a Gamepad template.
 * Outside of Steam, Chromium maps most known controllers to the standard layout itself.
 */

export type DeckButton =
    | "A"
    | "B"
    | "X"
    | "Y"
    | "LB"
    | "RB"
    | "LT"
    | "RT"
    | "SELECT"
    | "START"
    | "L3"
    | "R3"
    | "UP"
    | "DOWN"
    | "LEFT"
    | "RIGHT"
    | "GUIDE";

export type ControllerFamily = "xbox" | "playstation" | "nintendo" | "steam" | "generic";

// Index = button index in the W3C "standard" gamepad mapping
const STANDARD_BUTTONS: DeckButton[] = [
    "A",
    "B",
    "X",
    "Y",
    "LB",
    "RB",
    "LT",
    "RT",
    "SELECT",
    "START",
    "L3",
    "R3",
    "UP",
    "DOWN",
    "LEFT",
    "RIGHT",
    "GUIDE"
];

const REPEATABLE = new Set<DeckButton>(["UP", "DOWN", "LEFT", "RIGHT", "LT", "RT", "LB", "RB"]);

const REPEAT_DELAY = 380;
const REPEAT_RATE_START = 110;
const REPEAT_RATE_MIN = 40;
const STICK_PRESS = 0.55;
const STICK_RELEASE = 0.35;
const TRIGGER_PRESS = 0.5;
const SCROLL_DEADZONE = 0.18;
const LONG_PRESS = 550;

export interface ButtonEvent {
    button: DeckButton;
    /** true for auto-repeat events of a held button */
    repeat: boolean;
    /** true once the button has been held for LONG_PRESS ms. Fired once per hold */
    long: boolean;
    source: "gamepad" | "keyboard";
}

type ButtonListener = (e: ButtonEvent) => void;
type ScrollListener = (dx: number, dy: number, dt: number) => void;
type ConnectionListener = (family: ControllerFamily | null) => void;

interface HeldState {
    since: number;
    nextRepeat: number;
    repeats: number;
    longFired: boolean;
}

export function detectFamily(id: string): ControllerFamily {
    const s = id.toLowerCase();
    // Steam's virtual controller reports the physical vendor in the name on recent clients
    if (s.includes("054c") || s.includes("dualsense") || s.includes("dualshock") || s.includes("playstation"))
        return "playstation";
    if (s.includes("057e") || s.includes("nintendo") || s.includes("pro controller") || s.includes("joy-con"))
        return "nintendo";
    if (s.includes("28de") || s.includes("steam deck") || s.includes("steam controller") || s.includes("valve"))
        return "steam";
    if (s.includes("045e") || s.includes("xbox") || s.includes("xinput") || s.includes("x-box")) return "xbox";
    return "generic";
}

class GamepadInput {
    private buttonListeners = new Set<ButtonListener>();
    private scrollListeners = new Set<ScrollListener>();
    private connectionListeners = new Set<ConnectionListener>();
    private pointerListeners = new Set<ScrollListener>();
    /** left stick drives a pointer (smooth, analog) instead of acting as a d-pad */
    pointerMode = false;

    private held = new Map<DeckButton, HeldState>();
    private stickDir: DeckButton | null = null;
    private raf = 0;
    private lastFrame = 0;
    private running = false;

    /** the pad that most recently produced input */
    activeIndex: number | null = null;
    family: ControllerFamily | null = null;
    lastInputAt = 0;
    enabled = true;

    start() {
        if (this.running) return;
        this.running = true;
        window.addEventListener("gamepadconnected", this.onConnect);
        window.addEventListener("gamepaddisconnected", this.onDisconnect);
        this.lastFrame = performance.now();
        this.raf = requestAnimationFrame(this.tick);
    }

    stop() {
        this.running = false;
        cancelAnimationFrame(this.raf);
        window.removeEventListener("gamepadconnected", this.onConnect);
        window.removeEventListener("gamepaddisconnected", this.onDisconnect);
        this.held.clear();
    }

    onButton(cb: ButtonListener) {
        this.buttonListeners.add(cb);
        return () => void this.buttonListeners.delete(cb);
    }

    onScroll(cb: ScrollListener) {
        this.scrollListeners.add(cb);
        return () => void this.scrollListeners.delete(cb);
    }

    /** analog left stick while pointerMode is on: (x, y, dt) with x/y in -1…1 after the response curve */
    onPointer(cb: ScrollListener) {
        this.pointerListeners.add(cb);
        return () => void this.pointerListeners.delete(cb);
    }

    onConnection(cb: ConnectionListener) {
        this.connectionListeners.add(cb);
        return () => void this.connectionListeners.delete(cb);
    }

    /** Lets other input sources (keyboard, Steam layouts mapped to keys) feed the same pipeline */
    emit(e: ButtonEvent) {
        this.lastInputAt = performance.now();
        for (const cb of [...this.buttonListeners]) cb(e);
    }

    isHeld(button: DeckButton) {
        return this.held.has(button);
    }

    rumble(kind: "tick" | "confirm" | "error" | "notify") {
        if (this.activeIndex == null) return;
        const pad = navigator.getGamepads()[this.activeIndex];
        const actuator = (pad as any)?.vibrationActuator;
        if (!actuator?.playEffect) return;

        const effects = {
            tick: { duration: 12, strongMagnitude: 0, weakMagnitude: 0.25 },
            confirm: { duration: 30, strongMagnitude: 0.2, weakMagnitude: 0.4 },
            error: { duration: 120, strongMagnitude: 0.6, weakMagnitude: 0.2 },
            notify: { duration: 60, strongMagnitude: 0.3, weakMagnitude: 0.5 }
        };

        actuator.playEffect("dual-rumble", { startDelay: 0, ...effects[kind] }).catch(() => {});
    }

    private onConnect = (e: GamepadEvent) => {
        if (this.activeIndex == null) this.setActive(e.gamepad);
    };

    private onDisconnect = (e: GamepadEvent) => {
        if (e.gamepad.index !== this.activeIndex) return;
        this.activeIndex = null;
        this.family = null;
        this.held.clear();
        const next = navigator.getGamepads().find(p => p?.connected);
        if (next) this.setActive(next);
        else this.connectionListeners.forEach(cb => cb(null));
    };

    private setActive(pad: Gamepad) {
        if (this.activeIndex === pad.index) return;
        this.activeIndex = pad.index;
        this.family = detectFamily(pad.id);
        this.connectionListeners.forEach(cb => cb(this.family));
    }

    private tick = (now: number) => {
        if (!this.running) return;
        this.raf = requestAnimationFrame(this.tick);

        const dt = Math.min(now - this.lastFrame, 100);
        this.lastFrame = now;

        // Don't steal input from other apps when we're in the background (e.g. a game launched from Game Mode)
        if (!this.enabled || !document.hasFocus()) {
            this.held.clear();
            this.stickDir = null;
            return;
        }

        const pads = navigator.getGamepads();
        const pressed = new Set<DeckButton>();
        let scrollX = 0;
        let scrollY = 0;
        let pointerX = 0;
        let pointerY = 0;

        for (const pad of pads) {
            if (!pad?.connected) continue;

            let padActive = false;

            pad.buttons.forEach((b, i) => {
                const name = STANDARD_BUTTONS[i];
                if (!name) return;
                const threshold = name === "LT" || name === "RT" ? TRIGGER_PRESS : 0.5;
                const isDown = b.pressed && (b.value === 0 || b.value >= threshold);
                if (isDown) {
                    pressed.add(name);
                    padActive = true;
                }
            });

            const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;

            // Left stick acts as a d-pad, with hysteresis so it doesn't flicker around the threshold
            const mag = Math.max(Math.abs(lx), Math.abs(ly));
            const limit = this.stickDir ? STICK_RELEASE : STICK_PRESS;
            if (this.pointerMode) {
                if (Math.hypot(lx, ly) > SCROLL_DEADZONE) {
                    pointerX += lx;
                    pointerY += ly;
                    padActive = true;
                }
            } else if (mag > limit) {
                const dir: DeckButton =
                    Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? "RIGHT" : "LEFT") : ly > 0 ? "DOWN" : "UP";
                pressed.add(dir);
                padActive = true;
            }

            // Right stick scrolls content smoothly
            if (Math.abs(rx) > SCROLL_DEADZONE) scrollX += rx;
            if (Math.abs(ry) > SCROLL_DEADZONE) scrollY += ry;
            if (scrollX || scrollY) padActive = true;

            if (padActive) this.setActive(pad);
        }

        this.stickDir = (["UP", "DOWN", "LEFT", "RIGHT"] as DeckButton[]).find(d => pressed.has(d)) ?? null;

        // Releases
        for (const button of [...this.held.keys()]) {
            if (!pressed.has(button)) this.held.delete(button);
        }

        // Presses, repeats and long presses
        for (const button of pressed) {
            const state = this.held.get(button);
            if (!state) {
                this.held.set(button, { since: now, nextRepeat: now + REPEAT_DELAY, repeats: 0, longFired: false });
                this.emit({ button, repeat: false, long: false, source: "gamepad" });
                continue;
            }

            if (!state.longFired && now - state.since >= LONG_PRESS) {
                state.longFired = true;
                this.emit({ button, repeat: false, long: true, source: "gamepad" });
            }

            if (REPEATABLE.has(button) && now >= state.nextRepeat) {
                state.repeats++;
                const rate = Math.max(REPEAT_RATE_MIN, REPEAT_RATE_START - state.repeats * 8);
                state.nextRepeat = now + rate;
                this.emit({ button, repeat: true, long: false, source: "gamepad" });
            }
        }

        if (pointerX || pointerY) {
            this.lastInputAt = now;
            const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.6);
            for (const cb of this.pointerListeners) cb(curve(pointerX), curve(pointerY), dt);
        }

        if (scrollX || scrollY) {
            this.lastInputAt = now;
            // ease-in curve: precise when barely tilted, fast at full tilt
            const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.8);
            for (const cb of this.scrollListeners) cb(curve(scrollX), curve(scrollY), dt);
        }
    };
}

export const Gamepad = new GamepadInput();

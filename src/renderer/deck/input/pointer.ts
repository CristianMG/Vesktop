/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * A controller-driven mouse pointer, for content focus navigation can't reach: a captcha lives in a cross-origin frame
 * and only accepts real mouse input. The left stick moves it (analog), the d-pad nudges it, A clicks through the
 * platform (trusted input). It shows up on its own when one of the service's dialogs contains a frame, already placed
 * where the captcha checkbox usually is, so most of the time A is all it takes.
 */

import { t } from "../i18n";
import { platform } from "../platform/platform";
import { pushToast } from "../state";
import { Gamepad } from "./gamepad";

/** CSS pixels per frame-millisecond at full tilt, as a fraction of the viewport height */
const SPEED = 1.4;
const NUDGE = 0.012;

let cursor: HTMLDivElement | null = null;
let x = 0;
let y = 0;
let offStick: (() => void) | null = null;
let lastMove = 0;
let toastShown = false;

export const pointerActive = () => !!cursor;

function render() {
    if (!cursor) return;
    cursor.style.transform = `translate(${x}px, ${y}px)`;
}

function moveTo(nx: number, ny: number) {
    x = Math.min(Math.max(nx, 0), innerWidth - 1);
    y = Math.min(Math.max(ny, 0), innerHeight - 1);
    render();
    // hover states and the captcha's own movement checks need the real pointer to follow
    const now = performance.now();
    if (now - lastMove > 16) {
        lastMove = now;
        platform.pointer("move", x, y);
    }
}

function start(frame: HTMLElement) {
    if (cursor) return;
    cursor = document.createElement("div");
    cursor.id = "vd-cursor";
    document.documentElement.appendChild(cursor);

    // where a captcha checkbox sits: the left part of the frame, vertically centered
    const r = frame.getBoundingClientRect();
    moveTo(r.left + Math.min(r.width * 0.12, 36), r.top + r.height / 2);

    Gamepad.pointerMode = true;
    offStick = Gamepad.onPointer((dx, dy, dt) => {
        const speed = (innerHeight / 1000) * SPEED * dt;
        moveTo(x + dx * speed, y + dy * speed);
    });

    if (!toastShown) {
        toastShown = true;
        pushToast({ title: t("pointerTitle"), body: t("pointerHint"), accent: "info" }, 9000);
    }
}

function stop() {
    if (!cursor) return;
    cursor.remove();
    cursor = null;
    Gamepad.pointerMode = false;
    offStick?.();
    offStick = null;
    toastShown = false;
}

/** Frames inside `dialog` (the captcha widget). Its image challenge opens in another frame outside it, also fine */
function findFrame(dialog: HTMLElement | null) {
    if (!dialog) return null;
    for (const frame of dialog.querySelectorAll<HTMLIFrameElement>("iframe")) {
        const r = frame.getBoundingClientRect();
        if (r.width > 20 && r.height > 20) return frame;
    }
    return null;
}

/** Called whenever the service's overlay dialog may have changed */
export function syncPointer(dialog: HTMLElement | null) {
    const frame = findFrame(dialog);
    if (frame) start(frame);
    else stop();
}

export function nudgePointer(dir: "UP" | "DOWN" | "LEFT" | "RIGHT", repeat: boolean) {
    const step = innerHeight * NUDGE * (repeat ? 2.5 : 1);
    moveTo(
        x + (dir === "LEFT" ? -step : dir === "RIGHT" ? step : 0),
        y + (dir === "UP" ? -step : dir === "DOWN" ? step : 0)
    );
}

export function clickPointer() {
    if (!cursor) return;
    cursor.dataset.pressed = "";
    setTimeout(() => cursor && delete cursor.dataset.pressed, 180);
    platform.pointer("click", x, y);
}

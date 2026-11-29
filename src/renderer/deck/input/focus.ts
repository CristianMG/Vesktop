/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Spatial focus navigation.
 *
 * Works on real DOM focus so screen readers, :focus-visible and Discord's own keyboard handling keep working.
 * Two modes:
 *  - "own" elements marked with data-vd-focus inside our UI, grouped in zones (data-vd-zone) and layers (data-vd-layer)
 *  - "foreign" any keyboard focusable element inside a container we don't control (Discord dialogs, classic UI)
 */

export type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";

const ROVING_ITEM = "[data-list-item-id]";

const OWN_SELECTOR = "[data-vd-focus]:not([disabled]):not([aria-disabled='true'])";
const FOREIGN_SELECTOR = [
    "button:not([disabled])",
    "a[href]",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[role='button']",
    "[role='switch']",
    "[role='checkbox']",
    "[role='radio']",
    "[role='tab']",
    "[role='option']",
    "[role='menuitem']",
    "[role='slider']",
    "[tabindex]:not([tabindex='-1'])",
    "[contenteditable='true']",
    // "roving tabindex" lists (Discord's settings sidebar, server list…): items are tabindex=-1 and the container
    // moves focus among them with arrow keys. We reach the items directly instead.
    ROVING_ITEM
].join(",");

const zoneMemory = new Map<string, WeakRef<HTMLElement>>();
let lastZone: string | null = null;

function isVisible(el: HTMLElement) {
    if (!el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const style = getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none";
}

export function zoneOf(el: Element | null) {
    return (el?.closest("[data-vd-zone]") as HTMLElement | null)?.dataset.vdZone ?? null;
}

/** The topmost layer (modal, menu…) inside root. Navigation never leaves it */
export function activeLayer(root: HTMLElement): HTMLElement {
    const layers = root.querySelectorAll<HTMLElement>("[data-vd-layer]");
    for (let i = layers.length - 1; i >= 0; i--) {
        if (isVisible(layers[i])) return layers[i];
    }
    return root;
}

/** The container of a roving tabindex list: never a stop itself, its items are */
const isRovingContainer = (el: HTMLElement) => !el.matches(ROVING_ITEM) && !!el.querySelector(ROVING_ITEM);

/** Focus moved onto a roving list container (by the service itself, or a click): hand it to an item */
function rovingEntry(el: HTMLElement | null) {
    if (!el || !isRovingContainer(el)) return null;
    const items = [...el.querySelectorAll<HTMLElement>(ROVING_ITEM)].filter(isVisible);
    return (
        items.find(
            i => i.getAttribute("aria-selected") === "true" || /\bactive|selected\b/.test(String(i.className))
        ) ??
        items[0] ??
        null
    );
}

export function candidates(container: HTMLElement, foreign = false) {
    const list = [...container.querySelectorAll<HTMLElement>(foreign ? FOREIGN_SELECTOR : OWN_SELECTOR)];
    if (foreign) return list.filter(el => isVisible(el) && !isRovingContainer(el));

    // Only elements of the container's own layer: never reach into a nested layer, or out of the active one
    const layer = container.closest<HTMLElement>("[data-vd-layer]");
    return list.filter(el => el.closest("[data-vd-layer]") === layer && isVisible(el));
}

function rect(el: HTMLElement) {
    return el.getBoundingClientRect();
}

/** Scores how good `to` is as the next element from `from` in `dir`. Lower is better, null means not in that direction */
function score(from: DOMRect, to: DOMRect, dir: Direction): number | null {
    const fcx = from.left + from.width / 2;
    const fcy = from.top + from.height / 2;
    const tcx = to.left + to.width / 2;
    const tcy = to.top + to.height / 2;

    let primary: number;
    let overlap: number;
    let ortho: number;

    switch (dir) {
        case "UP":
            if (tcy >= fcy - 1 || to.top >= from.top) return null;
            primary = Math.max(0, from.top - to.bottom);
            overlap = Math.min(from.right, to.right) - Math.max(from.left, to.left);
            ortho = Math.abs(tcx - fcx);
            break;
        case "DOWN":
            if (tcy <= fcy + 1 || to.bottom <= from.bottom) return null;
            primary = Math.max(0, to.top - from.bottom);
            overlap = Math.min(from.right, to.right) - Math.max(from.left, to.left);
            ortho = Math.abs(tcx - fcx);
            break;
        case "LEFT":
            if (tcx >= fcx - 1 || to.left >= from.left) return null;
            primary = Math.max(0, from.left - to.right);
            overlap = Math.min(from.bottom, to.bottom) - Math.max(from.top, to.top);
            ortho = Math.abs(tcy - fcy);
            break;
        case "RIGHT":
            if (tcx <= fcx + 1 || to.right <= from.right) return null;
            primary = Math.max(0, to.left - from.right);
            overlap = Math.min(from.bottom, to.bottom) - Math.max(from.top, to.top);
            ortho = Math.abs(tcy - fcy);
            break;
    }

    // Elements that overlap on the perpendicular axis are strongly preferred (same row / same column)
    return overlap > 0 ? primary : primary + ortho * 2 + 10000;
}

function best(from: HTMLElement, list: HTMLElement[], dir: Direction) {
    const fr = rect(from);
    let winner: HTMLElement | null = null;
    let winnerScore = Infinity;
    for (const el of list) {
        if (el === from || el.contains(from) || from.contains(el)) continue;
        const s = score(fr, rect(el), dir);
        if (s != null && s < winnerScore) {
            winner = el;
            winnerScore = s;
        }
    }
    return winner;
}

/** In linear zones (lists) up/down follows DOM order, which is more predictable than geometry with uneven rows */
function linearNeighbour(from: HTMLElement, list: HTMLElement[], dir: Direction) {
    const zone = zoneOf(from);
    const sameZone = list.filter(el => zoneOf(el) === zone);
    const idx = sameZone.indexOf(from);
    if (idx === -1) return null;
    return dir === "UP" ? (sameZone[idx - 1] ?? null) : (sameZone[idx + 1] ?? null);
}

export interface FocusOptions {
    scroll?: "nearest" | "center" | "none";
    /** play a haptic tick */
    silent?: boolean;
}

export function focusElement(el: HTMLElement, { scroll = "nearest" }: FocusOptions = {}) {
    el.focus({ preventScroll: true });
    if (scroll !== "none") el.scrollIntoView({ block: scroll, inline: "nearest", behavior: "smooth" });
    rememberFocus(el);
    return true;
}

/** Records el as the place to come back to in its zone. Also called for focus changes we didn't cause (touch, mouse) */
export function rememberFocus(el: HTMLElement) {
    const zone = zoneOf(el);
    if (!zone || el.closest("[data-vd-layer]")) return;
    zoneMemory.set(zone, new WeakRef(el));
    lastZone = zone;
}

/**
 * Puts focus back somewhere sensible after the focused element disappeared (list re-render, closed menu, switched
 * channel). Without this the browser parks focus on <body> and the next D-pad press would jump to the top of the page.
 */
export function recoverFocus(root: HTMLElement) {
    const layer = activeLayer(root);
    if (layer !== root) return focusFirst(layer);
    const order = [lastZone, "messages", "channels", "rail"].filter(Boolean) as string[];
    return order.some(zone => focusZone(root, zone, { scroll: "none" }));
}

export function rememberedIn(zone: string) {
    const el = zoneMemory.get(zone)?.deref();
    return el && isVisible(el) ? el : null;
}

export function forgetZone(zone: string) {
    zoneMemory.delete(zone);
}

/** Focus the remembered element of a zone, or its preferred / first element */
export function focusZone(root: HTMLElement, zone: string, opts?: FocusOptions) {
    const layer = activeLayer(root);
    const remembered = rememberedIn(zone);
    if (remembered && layer.contains(remembered)) return focusElement(remembered, opts);

    const zoneEl = layer.querySelector<HTMLElement>(`[data-vd-zone="${zone}"]`);
    if (!zoneEl) return false;
    const list = candidates(zoneEl);
    const preferred = list.find(el => el.dataset.vdPreferred != null) ?? list[0];
    return preferred ? focusElement(preferred, opts) : false;
}

/** Focus something sensible inside a container: the preferred element, the first one, or nothing */
export function focusFirst(container: HTMLElement, foreign = false) {
    const list = candidates(container, foreign);
    const target = list.find(el => el.dataset.vdPreferred != null || el.autofocus) ?? list[0];
    return target ? focusElement(target) : false;
}

/**
 * Moves focus in a direction. Returns false when there is nothing in that direction
 * (callers use that to e.g. load older messages or play an "edge" haptic).
 */
export function move(root: HTMLElement, dir: Direction, foreign = false): boolean {
    const layer = foreign ? root : activeLayer(root);
    const list = candidates(layer, foreign);
    if (!list.length) return false;

    const current = document.activeElement as HTMLElement | null;
    if (foreign) {
        const entry = rovingEntry(current);
        if (entry && layer.contains(entry)) return focusElement(entry);
    }
    if (!current || !layer.contains(current) || !list.includes(current)) {
        return foreign ? focusFirst(layer, true) : recoverFocus(root);
    }

    if (!foreign) {
        const zoneEl = current.closest<HTMLElement>("[data-vd-zone]");
        const linear = zoneEl?.dataset.vdLinear != null;

        if (linear && (dir === "UP" || dir === "DOWN")) {
            const next = linearNeighbour(current, list, dir);
            if (next) return focusElement(next);
            // at the edge of a linear zone: let geometry pick e.g. the composer below the message list
        }
    }

    let target = best(current, list, dir);
    const fromZone = zoneOf(current);

    // Vertical moves only leave a zone into something directly above/below (no jumping from the bottom of the
    // server list into the voice panel of the next column)
    if (target && !foreign && zoneOf(target) !== fromZone && (dir === "UP" || dir === "DOWN")) {
        const a = rect(current);
        const b = rect(target);
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) <= 0) target = null;
    }

    // moving inside the same zone always wins
    if (target && zoneOf(target) === fromZone) return focusElement(target);

    if (!foreign) {
        // leaving the zone: explicit targets (data-vd-left="channels") beat geometry
        const key = `vd${dir[0]}${dir.slice(1).toLowerCase()}`;
        const override = current.closest<HTMLElement>(`[data-vd-${dir.toLowerCase()}]`)?.dataset[key];
        if (override && override !== fromZone && focusZone(root, override)) return true;
    }

    if (!target) return false;

    if (!foreign) {
        // Entering another zone: go back to where the user was in it, like the Steam UI does
        const toZone = zoneOf(target);
        if (toZone && toZone !== fromZone) {
            const remembered = rememberedIn(toZone);
            if (remembered && layer.contains(remembered)) return focusElement(remembered);
        }
    }

    return focusElement(target);
}

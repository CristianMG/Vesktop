/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { DeckEnvironment, DeckSettings } from "shared/deck";

import type { ControllerFamily, DeckButton } from "./input/gamepad";
import { platform } from "./platform/platform";
import { React } from "./react";

/** Minimal observable store usable from React and plain code */
export function createStore<T extends object>(initial: T) {
    let state = initial;
    const listeners = new Set<() => void>();
    return {
        get: () => state,
        set(patch: Partial<T> | ((s: T) => Partial<T>)) {
            const next = typeof patch === "function" ? patch(state) : patch;
            state = { ...state, ...next };
            listeners.forEach(l => l());
        },
        subscribe(l: () => void) {
            listeners.add(l);
            return () => void listeners.delete(l);
        },
        use<S>(selector: (s: T) => S): S {
            return React.useSyncExternalStore(this.subscribe, () => selector(state));
        }
    };
}

export const DefaultDeckSettings: Required<DeckSettings> = {
    mode: "auto",
    scale: 1,
    haptics: true,
    glyphs: "auto",
    toasts: true,
    autoKeyboard: true,
    focusLayout: true
};

export function getDeckSettings(): Required<DeckSettings> {
    return { ...DefaultDeckSettings, ...platform.loadSettings() };
}

export function setDeckSetting<K extends keyof DeckSettings>(key: K, value: DeckSettings[K]) {
    platform.saveSettings({ ...platform.loadSettings(), [key]: value });
    deckSettingsStore.set(getDeckSettings());
}

/** Filled from the platform at boot */
export const deckSettingsStore = createStore<Required<DeckSettings>>({ ...DefaultDeckSettings });

export type Hints = Partial<Record<DeckButton, string>>;

export type DeckView = { kind: "chat" } | { kind: "voice"; channelId: string };

export interface Toast {
    id: number;
    title: string;
    body: string;
    icon?: string;
    channelId?: string;
    accent?: "mention" | "dm" | "info" | "error";
}

export interface UiState {
    env: DeckEnvironment;
    /** our UI is on screen (false = classic Discord UI) */
    active: boolean;
    /** a Discord dialog opened on top of our UI */
    foreignDialog: boolean;
    controller: ControllerFamily | null;
    /** hints for the element that currently has focus */
    focusHints: Hints;
    toasts: Toast[];
    /**
     * What the right panel shows. "chat" follows the channel open in the service (a text channel, or the text chat of
     * a voice channel); "voice" is the room of a voice channel, ours alone (the service has no such page to open).
     */
    view: DeckView;
}

export const ui = createStore<UiState>({
    env: { isGameMode: false, isGamescope: false, isSteam: false, forcedByCli: false },
    active: false,
    foreignDialog: false,
    controller: null,
    focusHints: {},
    toasts: [],
    view: { kind: "chat" }
});

let toastId = 0;
export function pushToast(t: Omit<Toast, "id">, timeout = 6000) {
    const id = ++toastId;
    ui.set(s => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
    setTimeout(() => dismissToast(id), timeout);
    return id;
}

export function dismissToast(id: number) {
    ui.set(s => ({ toasts: s.toasts.filter(t => t.id !== id) }));
}

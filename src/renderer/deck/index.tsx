/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Gamepad UI ("Deck mode").
 *
 * Discord's web client keeps running underneath, untouched, as the engine: networking, voice, notifications logic,
 * read states, everything. We hide its interface and render our own on top, driving it through its stores and router.
 * Any time, View + Menu (or F9) swaps back to the classic interface.
 */

import "./deck.css";
import { ErrorBoundary } from "@vencord/types/components";
import { onceReady } from "@vencord/types/webpack";
import { createRoot, useEffect, useState } from "@vencord/types/webpack/common";

import { VesktopLogger } from "../logger";
import { isLoggedIn, subscribe } from "./engine/discord";
import { startNotifications } from "./engine/notifications";
import { t } from "./i18n";
import { focusZone, recoverFocus } from "./input/focus";
import { Gamepad } from "./input/gamepad";
import { initRouter } from "./input/router";
import { deckSettingsStore, getDeckSettings, pushToast, ui } from "./state";
import { App } from "./ui/App";
import { ControllerGuide } from "./ui/ControllerGuide";

const env = VesktopNative.deck.getEnvironment();
const settings = getDeckSettings();

function enabledAtStartup() {
    if (env.forcedByCli) return true;
    if (settings.mode === "never") return false;
    if (settings.mode === "always") return true;
    return env.isGameMode;
}

const DIALOG_SELECTOR = "#app-mount [role='dialog'], #app-mount [role='alertdialog'], #app-mount [role='menu']";

function findDiscordDialog(): HTMLElement | null {
    const all = document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR);
    for (let i = all.length - 1; i >= 0; i--) {
        // computed visibility is "hidden" while our UI covers Discord, so only look at the size
        const r = all[i].getBoundingClientRect();
        if (r.width > 1 && r.height > 1) return all[i];
    }
    return null;
}

let rootEl: HTMLElement;

function setActive(active: boolean) {
    if (active && !isLoggedIn()) return;
    ui.set({ active });
}

function applyActive(active: boolean) {
    document.documentElement.classList.toggle("vd-active", active);
    if (active) {
        requestAnimationFrame(() => {
            if (!rootEl.contains(document.activeElement) && !focusZone(rootEl, "messages")) focusZone(rootEl, "rail");
        });
    } else if (rootEl.contains(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
    }
}

function watchDialogs() {
    let current: HTMLElement | null = null;
    let scheduled = false;

    const check = () => {
        scheduled = false;
        const dialog = findDiscordDialog();
        if (dialog === current) return;
        current?.removeAttribute("data-vd-foreign");
        current = dialog;
        dialog?.setAttribute("data-vd-foreign", "");
        document.documentElement.classList.toggle("vd-foreign", !!dialog);
        ui.set({ foreignDialog: !!dialog && ui.get().active });
        if (dialog) requestAnimationFrame(() => focusFirstIn(dialog));
        // dialog closed: give focus back to our UI
        else if (ui.get().active) requestAnimationFrame(() => recoverFocus(rootEl));
    };

    new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(check);
    }).observe(document.body, { childList: true, subtree: true });

    ui.subscribe(() => {
        const { active, foreignDialog } = ui.get();
        if (foreignDialog !== (!!current && active)) ui.set({ foreignDialog: !!current && active });
    });
}

function focusFirstIn(el: HTMLElement) {
    if (el.contains(document.activeElement)) return;
    const target = el.querySelector<HTMLElement>(
        "input:not([type=hidden]), textarea, button, [role='menuitem'], a[href], [tabindex]:not([tabindex='-1'])"
    );
    target?.focus();
}

function Root() {
    const active = ui.use(s => s.active);
    const [mounted, setMounted] = useState(active);

    useEffect(() => {
        if (active) setMounted(true);
        applyActive(active);
    }, [active]);

    if (!mounted) return null;

    return (
        <ErrorBoundary
            fallback={() => {
                // never leave the user stuck on a broken screen: fall back to Discord's UI
                setTimeout(() => {
                    ui.set({ active: false });
                    pushToast({ title: "Vesktop", body: t("crashed"), accent: "error" });
                });
                return null;
            }}
        >
            <App rootEl={rootEl} />
            <ControllerGuide />
        </ErrorBoundary>
    );
}

const domReady = () =>
    new Promise<void>(resolve => {
        if (document.body) resolve();
        else document.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
    });

let started = false;

async function start() {
    if (started) return;
    started = true;

    ui.set({ env });
    await domReady();
    document.documentElement.classList.toggle("vd-gamemode", env.isGameMode);

    rootEl = document.createElement("div");
    rootEl.id = "vd-root";
    document.body.appendChild(rootEl);
    // Keep keystrokes typed in our UI away from Discord's document listeners (it would steal focus to its chat box)
    rootEl.addEventListener("keydown", e => e.stopPropagation());

    deckSettingsStore.subscribe(() => {
        rootEl.style.setProperty("--vd-scale", String(deckSettingsStore.get().scale));
    });

    Gamepad.onConnection(family => ui.set({ controller: family }));
    Gamepad.start();

    initRouter({
        root: rootEl,
        toggle: () => setActive(!ui.get().active),
        getForeignContainer: () =>
            findDiscordDialog() ?? (ui.get().active ? null : document.getElementById("app-mount"))
    });

    watchDialogs();

    // React, the stores and the dispatcher all come from Discord's webpack: nothing can render before it loaded.
    // Until then (splash, login screen) the controller already drives Discord's own UI through the router.
    await onceReady;

    createRoot(rootEl).render(<Root />);
    startNotifications();

    const activate = () => {
        VesktopLogger.log("Gamepad UI active");
        setActive(true);
    };

    if (isLoggedIn()) activate();
    else {
        // On the login screen the classic UI stays, driven with the controller like any other dialog
        const off = subscribe("CONNECTION_OPEN", () => {
            off();
            setTimeout(activate, 300);
        });
    }

    subscribe("LOGOUT", () => ui.set({ active: false }));
}

if (enabledAtStartup()) {
    start().catch(e => VesktopLogger.error("Failed to start the gamepad UI", e));
} else {
    // Still allow opting in at runtime with F9 without restarting
    const onKey = (e: KeyboardEvent) => {
        if (e.key !== "F9") return;
        window.removeEventListener("keydown", onKey, true);
        e.preventDefault();
        start()
            .then(() => setActive(true))
            .catch(err => VesktopLogger.error("Failed to start the gamepad UI", err));
    };
    window.addEventListener("keydown", onKey, true);
}

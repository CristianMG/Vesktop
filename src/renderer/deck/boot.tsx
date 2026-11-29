/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Starts the gamepad UI on top of a host app, given an engine (the chat service) and a platform (the app around it).
 * Knows nothing about Discord or Vesktop: see ./index.ts for how they are plugged in.
 *
 * The service's own UI keeps running underneath. Ours is rendered above it, and View + Menu (or F9) swaps back to
 * the classic interface at any time.
 */

import "./deck.css";
import { DeckEngine, setEngine } from "./engine/engine";
import { setLocaleSource, t } from "./i18n";
import { focusZone, recoverFocus } from "./input/focus";
import { Gamepad } from "./input/gamepad";
import { syncPointer } from "./input/pointer";
import { initRouter } from "./input/router";
import { startNotifications } from "./notifications";
import { DeckPlatform, platform, setPlatform } from "./platform/platform";
import { createRoot, useEffect, useState } from "./react";
import { deckSettingsStore, getDeckSettings, pushToast, ui } from "./state";
import { App } from "./ui/App";
import { ControllerGuide } from "./ui/ControllerGuide";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { SignIn } from "./ui/SignIn";

let engine: DeckEngine;
let rootEl: HTMLElement;
let started = false;

/** Whether the UI should come up on its own, from the settings and the environment */
export function enabledAtStartup(platform: DeckPlatform) {
    const { mode = "auto" } = platform.loadSettings();
    if (platform.env.forcedByCli) return true;
    if (mode === "never") return false;
    if (mode === "always") return true;
    return platform.env.isGameMode;
}

export function setActive(active: boolean) {
    ui.set({ active });
}

function applyActive(active: boolean) {
    document.documentElement.toggleAttribute("data-vd-active", active);
    if (active) {
        requestAnimationFrame(() => {
            if (!rootEl.contains(document.activeElement) && !focusZone(rootEl, "messages")) focusZone(rootEl, "rail");
        });
    } else if (rootEl.contains(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
    }
}

function focusFirstIn(el: HTMLElement) {
    if (el.contains(document.activeElement)) return;
    el.querySelector<HTMLElement>(
        "input:not([type=hidden]), textarea, button, [role='menuitem'], a[href], [tabindex]:not([tabindex='-1'])"
    )?.focus();
}

/** Shows dialogs the service opens on top of our UI, and gives focus back when they close */
function watchOverlayDialogs() {
    let current: HTMLElement | null = null;
    let scheduled = false;

    const check = () => {
        scheduled = false;
        const dialog = engine.host.findOverlayDialog();
        // its captcha frame may load after the dialog itself
        syncPointer(dialog);
        if (dialog === current) return;
        current?.removeAttribute("data-vd-foreign");
        current = dialog;
        dialog?.setAttribute("data-vd-foreign", "");
        document.documentElement.toggleAttribute("data-vd-overlay", !!dialog);
        ui.set({ foreignDialog: !!dialog && ui.get().active });
        if (dialog) requestAnimationFrame(() => focusFirstIn(dialog));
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

function Root() {
    const active = ui.use(s => s.active);
    // no session: our own sign-in screen instead of the app
    const signedIn = engine.useTopics(["session"], () => !!engine.getCurrentUser(), []);
    const [mounted, setMounted] = useState(active);
    // remount after a crash, when the user comes back
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (active) setMounted(true);
        applyActive(active);
    }, [active]);

    if (!mounted) return null;

    return (
        <ErrorBoundary
            key={attempt}
            onError={error => {
                platform.error("crashed", error);
                // never leave the user on a broken screen: fall back to the classic UI
                ui.set({ active: false });
                pushToast({ title: "Vesktop", body: t("crashed"), accent: "error" });
                setAttempt(a => a + 1);
            }}
        >
            {signedIn ? (
                <>
                    <App rootEl={rootEl} />
                    <ControllerGuide />
                </>
            ) : (
                <SignIn />
            )}
        </ErrorBoundary>
    );
}

const domReady = () =>
    new Promise<void>(resolve => {
        if (document.body) resolve();
        else document.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
    });

export async function startDeck(deckEngine: DeckEngine, deckPlatform: DeckPlatform) {
    if (started) return;
    started = true;

    engine = deckEngine;
    setEngine(deckEngine);
    setPlatform(deckPlatform);
    setLocaleSource(() => engine.getLocale());
    deckSettingsStore.set(getDeckSettings());
    ui.set({ env: platform.env });

    await domReady();
    document.documentElement.toggleAttribute("data-vd-gamemode", platform.env.isGameMode);

    rootEl = document.createElement("div");
    rootEl.id = "vd-root";
    document.body.appendChild(rootEl);
    // Keep keystrokes typed in our UI away from the service's document listeners (Discord would steal focus)
    rootEl.addEventListener("keydown", e => e.stopPropagation());

    deckSettingsStore.subscribe(() => rootEl.style.setProperty("--vd-scale", String(deckSettingsStore.get().scale)));

    Gamepad.onConnection(family => ui.set({ controller: family }));
    Gamepad.start();

    initRouter({
        root: rootEl,
        toggle: () => setActive(!ui.get().active),
        getForeignContainer: () =>
            engine.host.findOverlayDialog() ?? (ui.get().active ? null : engine.host.classicRoot())
    });

    watchOverlayDialogs();

    // Leaving the gamepad UI should only ever happen on purpose: log who did it, to track down surprises
    let wasActive = ui.get().active;
    ui.subscribe(() => {
        const { active } = ui.get();
        if (active === wasActive) return;
        wasActive = active;
        if (!active) platform.log("switched to the classic UI", new Error().stack?.split("\n").slice(2, 7).join(" | "));
    });

    // Nothing can render before the engine is ready (in Discord, React itself comes from its webpack).
    // Until then (splash) the controller already drives the service's own UI through the router.
    await engine.host.ready;

    engine.host.classicRoot()?.setAttribute("data-vd-classic", "");
    createRoot(rootEl).render(<Root />);
    startNotifications();

    const activate = () => {
        platform.log("active");
        setActive(true);
    };

    // Signed out, Root shows our sign-in screen; the service's login page keeps running hidden underneath it
    activate();

    // Signing in or out always lands in the gamepad UI (the app, or our sign-in screen), even if the classic UI was
    // up: logging out from Discord's own settings must not leave the user on Discord's desktop login page
    engine.onSessionChange(() => {
        if (!ui.get().active) setTimeout(activate, 300);
    });
}

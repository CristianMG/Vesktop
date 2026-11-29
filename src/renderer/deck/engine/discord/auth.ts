/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Signing in, on top of Discord's own login page, which keeps running hidden under our sign-in screen.
 *
 * Discord's page does the real work (remote auth for the QR code, fingerprinting, captcha, two-factor), so nothing of
 * it is reimplemented: the state comes from AuthenticationStore, the QR code is read from the page, and credentials
 * are typed into its fields and submitted like a user would. If Discord changes its login page, the selectors below
 * are the only thing to look at. They rely on stable attributes (input names, button types, ARIA roles) and on the
 * readable part of class names, never on hashes.
 */

import { findByPropsLazy } from "@vencord/types/webpack";
import { AuthenticationStore } from "@vencord/types/webpack/common";

import type { DeckAuth, DeckAuthState } from "../types";
import { safe } from "./models";

/** Discord's own session actions (login, loginReset, logout…) */
export const AuthActions = findByPropsLazy("logout", "loginReset");

const ROOT = "#app-mount";
const QR_SVG = `${ROOT} [class*='qrLogin'] [role='img'] svg`;
const QR_AREA = `${ROOT} [class*='qrLogin']`;
const AVATAR = `${ROOT} [class*='qrLogin'] img[src*='avatars']`;
const ERRORS = `${ROOT} form [class*='errorMessage'], ${ROOT} form [class*='error_']`;
const SUBMIT = "button[type='submit']";

// Not in Vencord's typings, but part of AuthenticationStore for years
const authStore = () =>
    AuthenticationStore as typeof AuthenticationStore & {
        getLoginStatus?(): string;
        getToken?(): string | null;
    };
const status = () => safe(() => String(authStore().getLoginStatus?.() ?? "NONE"), "NONE");
const hasToken = () => safe(() => !!authStore().getToken?.(), false);

function authForm(): HTMLFormElement | null {
    const forms = document.querySelectorAll<HTMLFormElement>(`${ROOT} form`);
    for (const form of forms) if (form.querySelector(SUBMIT)) return form;
    return null;
}

/** Types into a React controlled input: React only notices values set through the native setter */
function fill(input: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!setter) return false;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
}

function submit(form: HTMLFormElement) {
    const button = form.querySelector<HTMLButtonElement>(SUBMIT);
    if (button) button.click();
    else form.requestSubmit();
}

function readQr(): Pick<DeckAuthState, "qrSvg" | "qrScanned"> {
    const svg = document.querySelector(QR_SVG);
    if (svg) return { qrSvg: svg.outerHTML, qrScanned: null };

    const avatar = document.querySelector<HTMLImageElement>(AVATAR);
    if (avatar) {
        const area = document.querySelector<HTMLElement>(QR_AREA);
        const detail = [...(area?.querySelectorAll("h1, h2, h3, div:not(:has(*))") ?? [])]
            .map(el => el.textContent?.trim())
            .filter(Boolean)
            .join(" · ");
        return { qrSvg: null, qrScanned: { avatarUrl: avatar.src, detail } };
    }

    return { qrSvg: null, qrScanned: null };
}

function readErrors() {
    const texts = [...document.querySelectorAll(ERRORS)]
        .map(el => el.textContent?.replace(/^\s*-\s*/, "").trim())
        .filter(Boolean);
    return texts.length ? [...new Set(texts)].join(" · ") : null;
}

function compute(): DeckAuthState {
    const s = status();
    const code = s === "MFA_STEP" || s === "LOGGING_IN_MFA" || s.startsWith("MFA_");
    return {
        // a token and no pending step: the session is opening (startup, or right after signing in)
        connecting: hasToken() && !code,
        ...readQr(),
        step: code ? "code" : "credentials",
        busy: s === "LOGGING_IN" || s === "LOGGING_IN_MFA",
        error: readErrors()
    };
}

function sameState(a: DeckAuthState, b: DeckAuthState) {
    return (
        a.connecting === b.connecting &&
        a.qrSvg === b.qrSvg &&
        a.qrScanned?.avatarUrl === b.qrScanned?.avatarUrl &&
        a.qrScanned?.detail === b.qrScanned?.detail &&
        a.step === b.step &&
        a.busy === b.busy &&
        a.error === b.error
    );
}

let state = compute();
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

function refresh() {
    const next = compute();
    if (sameState(state, next)) return;
    state = next;
    listeners.forEach(l => l());
}

/** Watches the page and the store only while someone listens (i.e. while the sign-in screen is up) */
function start() {
    let scheduled = false;
    const schedule = () => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
            scheduled = false;
            refresh();
        });
    };

    const observer = new MutationObserver(schedule);
    observer.observe(document.getElementById("app-mount") ?? document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["src", "d"]
    });
    safe(() => AuthenticationStore.addChangeListener(schedule), undefined);
    refresh();

    return () => {
        observer.disconnect();
        safe(() => AuthenticationStore.removeChangeListener(schedule), undefined);
    };
}

export const discordAuth: DeckAuth = {
    getState: () => state,

    subscribe(cb) {
        listeners.add(cb);
        stop ??= start();
        return () => {
            listeners.delete(cb);
            if (!listeners.size) {
                stop?.();
                stop = null;
            }
        };
    },

    submitPassword(login, password) {
        const form = authForm();
        const loginInput = form?.querySelector<HTMLInputElement>("input[name='email']");
        const passwordInput = form?.querySelector<HTMLInputElement>("input[name='password']");
        if (!form || !loginInput || !passwordInput) return false;
        if (!fill(loginInput, login) || !fill(passwordInput, password)) return false;
        // let React commit the values before submitting
        requestAnimationFrame(() => submit(form));
        return true;
    },

    submitCode(code) {
        const form = authForm();
        const input = form?.querySelector<HTMLInputElement>(
            "input:not([type='hidden']):not([type='checkbox']):not([name='email']):not([name='password'])"
        );
        if (!form || !input || !fill(input, code)) return false;
        requestAnimationFrame(() => submit(form));
        return true;
    },

    reset() {
        safe(() => AuthActions.loginReset(), undefined);
        refresh();
    }
};

/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Sign-in screen, shown instead of the app while there is no session. The QR code comes first because it needs no
 * typing at all; email and password (and the two-factor code) are a secondary path with the Steam keyboard.
 */

import { engine } from "../engine/engine";
import type { DeckAuthState } from "../engine/types";
import { t } from "../i18n";
import { focusElement, focusZone } from "../input/focus";
import { platform } from "../platform/platform";
import { React, useEffect, useRef, useState } from "../react";
import { Hints, ui } from "../state";
import { Battery, Clock, HintBar } from "./Chrome";
import { Focusable, useDeckActions } from "./Focusable";
import { Glyph } from "./Glyph";
import { Layer } from "./Layer";

function useAuthState(): DeckAuthState {
    return React.useSyncExternalStore(engine.auth.subscribe, engine.auth.getState);
}

export function BrandMark({ size = 1 }: { size?: number }) {
    return (
        <svg className="vd-brand-mark" viewBox="0 0 48 48" style={{ "--vd-mark": size } as any} aria-hidden>
            <defs>
                <linearGradient id="vd-brand-gradient" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#7983f5" />
                    <stop offset="1" stopColor="#4752c4" />
                </linearGradient>
            </defs>
            <rect width="48" height="48" rx="13" fill="url(#vd-brand-gradient)" />
            <path
                fill="#fff"
                d="M15.6 15h16.8a7.6 7.6 0 0 1 7.5 6.4l1.4 8.7a4.6 4.6 0 0 1-8.2 3.6L30.6 31H17.4l-2.5 2.7a4.6 4.6 0 0 1-8.2-3.6l1.4-8.7A7.6 7.6 0 0 1 15.6 15Zm.9 4.4v2.4h-2.4v2.6h2.4v2.4h2.6v-2.4h2.4v-2.6h-2.4v-2.4h-2.6Zm13.8 2.3a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Zm3.6-3a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z"
            />
        </svg>
    );
}

function Spinner() {
    return <span className="vd-spinner" aria-hidden />;
}

/** A text field driven with the controller: A opens the Steam keyboard, Enter submits */
function Field({
    label,
    value,
    onChange,
    onSubmit,
    type = "text",
    autoFocus,
    inputMode,
    autoComplete
}: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    onSubmit: () => void;
    type?: "text" | "password";
    autoFocus?: boolean;
    inputMode?: "numeric" | "text" | "email";
    autoComplete?: string;
}) {
    const ref = useRef<HTMLInputElement>(null);

    useDeckActions(ref, {
        A: () => {
            platform.openKeyboard();
        }
    });

    useEffect(() => {
        if (autoFocus && ref.current) {
            focusElement(ref.current, { scroll: "none" });
            platform.openKeyboard();
        }
    }, []);

    return (
        <label className="vd-field">
            <span>{label}</span>
            <input
                ref={ref}
                className="vd-field-input vd-focusable"
                data-vd-focus=""
                type={type}
                value={value}
                inputMode={inputMode}
                autoComplete={autoComplete}
                spellCheck={false}
                onFocus={() => ui.set({ focusHints: { A: t("keyboard"), B: t("back") } })}
                onChange={e => onChange(e.currentTarget.value)}
                onKeyDown={e => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        onSubmit();
                    }
                }}
            />
        </label>
    );
}

function ErrorBanner({ error }: { error: string | null }) {
    if (!error) return null;
    return (
        <p className="vd-signin-error" role="alert">
            {error}
        </p>
    );
}

function PasswordPanel({ auth, onClose }: { auth: DeckAuthState; onClose: () => void }) {
    const [login, setLogin] = useState("");
    const [password, setPassword] = useState("");
    const [unavailable, setUnavailable] = useState(false);
    const canSubmit = !!login.trim() && !!password && !auth.busy;

    const submit = () => {
        if (!canSubmit) return;
        setUnavailable(!engine.auth.submitPassword(login.trim(), password));
    };

    return (
        <Layer onClose={onClose} className="vd-signin-panel" label={t("usePassword")}>
            <h2>{t("usePassword")}</h2>
            <p className="vd-signin-panel-sub">{t("usePasswordHint")}</p>
            <Field
                label={t("emailLabel")}
                value={login}
                onChange={setLogin}
                onSubmit={submit}
                autoComplete="username"
                inputMode="email"
            />
            <Field
                label={t("passwordLabel")}
                value={password}
                onChange={setPassword}
                onSubmit={submit}
                type="password"
                autoComplete="current-password"
            />
            <ErrorBanner error={unavailable ? t("signInUnavailable") : auth.error} />
            <Focusable
                className="vd-signin-primary"
                onActivate={submit}
                disabled={!canSubmit}
                hints={{ A: t("signIn") }}
            >
                {auth.busy ? (
                    <>
                        <Spinner /> {t("signingIn")}
                    </>
                ) : (
                    t("signIn")
                )}
            </Focusable>
        </Layer>
    );
}

function CodePanel({ auth }: { auth: DeckAuthState }) {
    const [code, setCode] = useState("");
    const [unavailable, setUnavailable] = useState(false);
    const canSubmit = code.replace(/\s/g, "").length >= 6 && !auth.busy;

    const submit = () => {
        if (!canSubmit) return;
        setUnavailable(!engine.auth.submitCode(code.replace(/\s/g, "")));
    };

    return (
        <Layer onClose={() => engine.auth.reset()} className="vd-signin-panel" label={t("codeTitle")}>
            <h2>{t("codeTitle")}</h2>
            <p className="vd-signin-panel-sub">{t("codeSubtitle")}</p>
            <Field
                label={t("codeLabel")}
                value={code}
                onChange={setCode}
                onSubmit={submit}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
            />
            <ErrorBanner error={unavailable ? t("signInUnavailable") : auth.error} />
            <Focusable
                className="vd-signin-primary"
                onActivate={submit}
                disabled={!canSubmit}
                hints={{ A: t("verify") }}
            >
                {auth.busy ? (
                    <>
                        <Spinner /> {t("signingIn")}
                    </>
                ) : (
                    t("verify")
                )}
            </Focusable>
        </Layer>
    );
}

function QrCard({ auth }: { auth: DeckAuthState }) {
    if (auth.qrScanned) {
        return (
            <div className="vd-qr-card vd-qr-scanned" aria-live="polite">
                {auth.qrScanned.avatarUrl && <img src={auth.qrScanned.avatarUrl} alt="" />}
                <strong>{t("qrScanned")}</strong>
                <span>{t("qrScannedHint")}</span>
            </div>
        );
    }

    return (
        <div className="vd-qr-card">
            {auth.qrSvg ? (
                // Markup generated by the service's own page (a plain QR SVG), not user content
                <div className="vd-qr" dangerouslySetInnerHTML={{ __html: auth.qrSvg }} />
            ) : (
                <div className="vd-qr vd-qr-loading">
                    <Spinner />
                    <span>{t("qrLoading")}</span>
                </div>
            )}
        </div>
    );
}

export function Connecting() {
    return (
        <div className="vd-connecting">
            <BrandMark size={2.4} />
            <div>
                <Spinner /> {t("connecting")}
            </div>
        </div>
    );
}

export function SignIn() {
    const auth = useAuthState();
    const [panel, setPanel] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useDeckActions(ref, {
        Y: () => setPanel(true)
    });

    // Focus can't land while the root is still hidden, so (re)claim it once the screen is actually shown
    const active = ui.use(s => s.active);
    useEffect(() => {
        if (!active) return;
        const id = requestAnimationFrame(() => {
            const root = ref.current?.closest<HTMLElement>("#vd-root");
            if (root && !root.contains(document.activeElement)) focusZone(root, "signin");
        });
        return () => cancelAnimationFrame(id);
    }, [active, auth.connecting]);

    if (auth.connecting && !auth.qrScanned) return <Connecting />;

    const global: Hints = { Y: t("usePassword") };

    return (
        <div ref={ref} className="vd-signin" data-vd-zone="signin">
            <header className="vd-signin-top">
                <div className="vd-brand">
                    <BrandMark />
                    <span>
                        <strong>Vesktop</strong>
                        <small>{t("tagline")}</small>
                    </span>
                </div>
                <div className="vd-topbar-right">
                    <Battery />
                    <Clock />
                </div>
            </header>

            <main className="vd-signin-main">
                <section className="vd-signin-intro">
                    <h1>{t("signInTitle")}</h1>
                    <p>{t("signInSubtitle")}</p>
                    <ol className="vd-signin-steps">
                        <li>{t("qrStep1")}</li>
                        <li>{t("qrStep2")}</li>
                        <li>{t("qrStep3")}</li>
                    </ol>
                    {!panel && auth.step === "credentials" && <ErrorBanner error={auth.error} />}
                    <div className="vd-signin-actions">
                        <Focusable
                            className="vd-signin-secondary"
                            onActivate={() => setPanel(true)}
                            hints={{ A: t("select") }}
                            preferred
                        >
                            <Glyph button="Y" /> {t("usePassword")}
                        </Focusable>
                        <Focusable className="vd-signin-link" onActivate={() => ui.set({ active: false })}>
                            {t("classicUi")}
                        </Focusable>
                    </div>
                </section>
                <section className="vd-signin-qr">
                    <QrCard auth={auth} />
                    {!auth.qrScanned && <small>{t("qrRefresh")}</small>}
                </section>
            </main>

            <HintBar global={global} />

            {auth.step === "code" ? (
                <CodePanel auth={auth} />
            ) : (
                panel && <PasswordPanel auth={auth} onClose={() => setPanel(false)} />
            )}
        </div>
    );
}

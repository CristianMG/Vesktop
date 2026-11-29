/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useChannel, useCurrentUser, useGuild, useSelectedChannelId, useSelfVoice } from "../engine/hooks";
import { t } from "../i18n";
import type { DeckButton } from "../input/gamepad";
import { useEffect, useState } from "../react";
import { dismissToast, Hints, ui } from "../state";
import { Glyph } from "./Glyph";
import { HeadsetIcon, MicIcon } from "./icons";

export function Clock() {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 15_000);
        return () => clearInterval(id);
    }, []);
    return <time className="vd-clock">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>;
}

/** Steam hides its own top bar while an app is in front, so we show the essentials ourselves */
export function Battery() {
    const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);
    useEffect(() => {
        let manager: any;
        const update = () => manager && setBattery({ level: manager.level, charging: manager.charging });
        (navigator as any)
            .getBattery?.()
            .then((b: any) => {
                manager = b;
                // desktops report a permanently full, charging battery
                if (b.level === 1 && b.charging && b.chargingTime === 0) return;
                update();
                b.addEventListener("levelchange", update);
                b.addEventListener("chargingchange", update);
            })
            .catch(() => {});
        return () => {
            manager?.removeEventListener("levelchange", update);
            manager?.removeEventListener("chargingchange", update);
        };
    }, []);
    if (!battery) return null;
    const pct = Math.round(battery.level * 100);
    return (
        <span className="vd-battery" data-low={pct <= 15 && !battery.charging ? "" : undefined}>
            <span className="vd-battery-body">
                <span style={{ width: `${pct}%` }} />
            </span>
            {battery.charging ? "⚡" : ""}
            {pct}%
        </span>
    );
}

export function TopBar({ browsing }: { browsing: string | null }) {
    const view = ui.use(s => s.view);
    const guild = useGuild(browsing);
    const selected = useChannel(useSelectedChannelId());
    const voiceChannel = useChannel(view.kind === "voice" ? view.channelId : null);
    const shown = view.kind === "voice" ? voiceChannel : selected;
    // the open channel only belongs in the breadcrumb of the server being browsed
    const channel = shown && (shown.guildId ?? null) === browsing ? shown : null;
    const { channelId: voiceId, muted, deafened } = useSelfVoice();
    const me = useCurrentUser();

    return (
        <div className="vd-topbar">
            <div className="vd-breadcrumb vd-ellipsis">
                <span>{guild?.name ?? t("home")}</span>
                {channel && (
                    <>
                        <span className="vd-breadcrumb-sep">›</span>
                        <span>{channel.name}</span>
                    </>
                )}
            </div>
            <div className="vd-topbar-right">
                {voiceId && (
                    <span className="vd-topbar-voice" title={t("voiceConnected")}>
                        <span className="vd-live-dot" />
                        <MicIcon off={muted} />
                        {deafened && <HeadsetIcon off />}
                    </span>
                )}
                <Battery />
                <Clock />
                {me && <img className="vd-topbar-avatar" src={me.avatarUrl(48)} alt="" />}
            </div>
        </div>
    );
}

const ORDER: DeckButton[] = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "SELECT", "START"];

export function HintBar({ global }: { global: Hints }) {
    const focus = ui.use(s => s.focusHints);
    const controller = ui.use(s => s.controller);
    const merged: Hints = { ...global, ...focus };

    return (
        <footer className="vd-hintbar">
            {!controller && <span className="vd-hint vd-hint-warning">🎮 {t("noController")}</span>}
            <div className="vd-hints">
                {ORDER.filter(b => merged[b]).map(b => (
                    <span key={b} className="vd-hint">
                        <Glyph button={b} />
                        {merged[b]}
                    </span>
                ))}
            </div>
        </footer>
    );
}

export function Toasts({ onOpen }: { onOpen: (channelId: string) => void }) {
    const toasts = ui.use(s => s.toasts);
    if (!toasts.length) return null;
    return (
        <div className="vd-toasts" aria-live="polite">
            {toasts.map((toast, i) => (
                <div
                    key={toast.id}
                    className={`vd-toast vd-toast-${toast.accent ?? "info"}`}
                    onClick={() => {
                        if (toast.channelId) onOpen(toast.channelId);
                        dismissToast(toast.id);
                    }}
                >
                    {toast.icon && <img src={toast.icon} alt="" />}
                    <div className="vd-toast-text">
                        <strong className="vd-ellipsis">{toast.title}</strong>
                        <span>{toast.body}</span>
                    </div>
                    {toast.channelId && i === toasts.length - 1 && (
                        <span className="vd-toast-action">
                            <Glyph button="R3" /> {t("open")}
                        </span>
                    )}
                </div>
            ))}
        </div>
    );
}

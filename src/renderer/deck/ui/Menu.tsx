/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { DeckSettings } from "shared/deck";

import { engine } from "../engine/engine";
import { useCurrentUser, useSelfVoice, useUserStatus } from "../engine/hooks";
import type { UserStatus } from "../engine/types";
import { StringKey, t } from "../i18n";
import { useState } from "../react";
import { deckSettingsStore, setDeckSetting, ui } from "../state";
import { Focusable } from "./Focusable";
import { HangUpIcon, HeadsetIcon, MicIcon } from "./icons";
import { Layer } from "./Layer";

const STATUS_LABEL: Record<UserStatus, StringKey> = {
    online: "statusOnline",
    idle: "statusIdle",
    dnd: "statusDnd",
    offline: "statusInvisible",
    streaming: "statusStreaming"
};

/** Avatar, name and status of the signed-in account */
function ProfileCard({ large }: { large?: boolean }) {
    const me = useCurrentUser();
    const status = useUserStatus(me?.id) ?? "offline";
    if (!me) return null;
    return (
        <div className={`vd-profile-card${large ? " vd-profile-card-large" : ""}`}>
            <span className="vd-avatar">
                <img src={me.avatarUrl(large ? 160 : 80)} alt="" />
                <span className={`vd-status vd-status-${status}`} />
            </span>
            <span className="vd-profile-names">
                <strong className="vd-ellipsis">{me.name}</strong>
                <small className="vd-ellipsis">
                    @{me.username} · {t(STATUS_LABEL[status])}
                </small>
            </span>
        </div>
    );
}

/** Opens the service's settings as a dialog on top of our UI: B closes it and lands back here */
function openServiceSettings(onClose: () => void) {
    onClose();
    engine.openServiceSettings();
}

export function ProfileScreen({ onClose }: { onClose: () => void }) {
    const [confirm, setConfirm] = useState(false);

    return (
        <Layer onClose={onClose} variant="sheet" className="vd-profile" label={t("profile")}>
            <h2>{t("profile")}</h2>
            <ProfileCard large />
            <div className="vd-menu-list">
                <Focusable className="vd-menu-item" onActivate={() => openServiceSettings(onClose)} preferred>
                    👤 {t("accountSettings")}
                    <small>{t("accountSettingsHint")}</small>
                </Focusable>
                <div className="vd-menu-separator" />
                <Focusable className="vd-menu-item vd-danger" onActivate={() => setConfirm(true)}>
                    ⎋ {t("logout")}
                </Focusable>
            </div>
            {confirm && (
                <Layer onClose={() => setConfirm(false)} className="vd-confirm" label={t("logout")}>
                    <h2>{t("logoutConfirm")}</h2>
                    <p>{t("logoutConfirmBody")}</p>
                    <div className="vd-confirm-buttons">
                        <Focusable className="vd-menu-item" onActivate={() => setConfirm(false)} preferred>
                            {t("cancel")}
                        </Focusable>
                        <Focusable
                            className="vd-menu-item vd-danger"
                            onActivate={() => {
                                setConfirm(false);
                                onClose();
                                engine.logout();
                            }}
                        >
                            {t("logout")}
                        </Focusable>
                    </div>
                </Layer>
            )}
        </Layer>
    );
}

export function MainMenu({
    onClose,
    onSettings,
    onProfile,
    onVoiceRoom
}: {
    onClose: () => void;
    onSettings: () => void;
    onProfile: () => void;
    onVoiceRoom: (channelId: string) => void;
}) {
    const { channelId, muted, deafened } = useSelfVoice();
    const env = ui.use(s => s.env);

    return (
        <Layer
            onClose={onClose}
            variant="sheet"
            className="vd-main-menu"
            label={t("menu")}
            actions={{ START: () => onClose() }}
        >
            <h2>{t("menu")}</h2>
            <Focusable className="vd-menu-item vd-profile-entry" onActivate={onProfile} hints={{ A: t("open") }}>
                <ProfileCard />
                <span className="vd-profile-entry-arrow">›</span>
            </Focusable>
            <div className="vd-menu-list">
                <Focusable className="vd-menu-item" onActivate={() => engine.toggleMute()} preferred>
                    <MicIcon off={muted} /> {muted ? t("unmute") : t("mute")}
                </Focusable>
                <Focusable className="vd-menu-item" onActivate={() => engine.toggleDeafen()}>
                    <HeadsetIcon off={deafened} /> {deafened ? t("undeafen") : t("deafen")}
                </Focusable>
                {channelId && (
                    <Focusable className="vd-menu-item" onActivate={() => onVoiceRoom(channelId)}>
                        🔊 {t("voiceRoom")}
                    </Focusable>
                )}
                {channelId && (
                    <Focusable
                        className="vd-menu-item vd-danger"
                        onActivate={() => {
                            engine.leaveVoice();
                            onClose();
                        }}
                    >
                        <HangUpIcon /> {t("disconnect")}
                    </Focusable>
                )}
                <div className="vd-menu-separator" />
                <Focusable className="vd-menu-item" onActivate={onSettings}>
                    ⚙ {t("deckSettings")}
                </Focusable>
                <Focusable className="vd-menu-item" onActivate={() => openServiceSettings(onClose)}>
                    🛠 {t("discordSettings")}
                    <small>{t("discordSettingsHint")}</small>
                </Focusable>
                <Focusable
                    className="vd-menu-item"
                    onActivate={() => {
                        onClose();
                        ui.set({ active: false });
                    }}
                >
                    🖥 {t("classicUi")}
                    <small>{t("classicUiHint")}</small>
                </Focusable>
            </div>
            {env.isGameMode && <p className="vd-menu-footnote">{t("controllerHelp")}</p>}
        </Layer>
    );
}

type Option<V> = { value: V; label: string };

function SettingRow<K extends keyof DeckSettings>({
    setting,
    label,
    options,
    preferred
}: {
    setting: K;
    label: StringKey;
    options: Option<NonNullable<DeckSettings[K]>>[];
    preferred?: boolean;
}) {
    const value = deckSettingsStore.use(s => s[setting]);
    const idx = Math.max(
        0,
        options.findIndex(o => o.value === value)
    );
    const step = (d: number) =>
        setDeckSetting(setting, options[(idx + d + options.length) % options.length].value as DeckSettings[K]);

    return (
        <Focusable
            className="vd-setting"
            preferred={preferred}
            onActivate={() => step(1)}
            actions={{ LEFT: () => step(-1), RIGHT: () => step(1) }}
            hints={{ A: t("select") }}
        >
            <span>{t(label)}</span>
            <span className="vd-setting-value">
                <span className="vd-setting-arrow">◀</span>
                {options[idx].label}
                <span className="vd-setting-arrow">▶</span>
            </span>
        </Focusable>
    );
}

const onOff = () => [
    { value: true, label: t("on") },
    { value: false, label: t("off") }
];

export function DeckSettingsScreen({ onClose }: { onClose: () => void }) {
    return (
        <Layer onClose={onClose} variant="sheet" className="vd-settings" label={t("deckSettings")}>
            <h2>{t("deckSettings")}</h2>
            <div className="vd-menu-list">
                <SettingRow
                    setting="scale"
                    label="scale"
                    preferred
                    options={[0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6].map(v => ({
                        value: v,
                        label: `${Math.round(v * 100)}%`
                    }))}
                />
                <SettingRow setting="haptics" label="haptics" options={onOff()} />
                <SettingRow
                    setting="glyphs"
                    label="glyphs"
                    options={[
                        { value: "auto", label: t("glyphsAuto") },
                        { value: "xbox", label: "Xbox / Steam Deck" },
                        { value: "playstation", label: "PlayStation" },
                        { value: "nintendo", label: "Nintendo" }
                    ]}
                />
                <SettingRow setting="toasts" label="toasts" options={onOff()} />
                <SettingRow setting="autoKeyboard" label="autoKeyboard" options={onOff()} />
                <SettingRow setting="focusLayout" label="focusLayout" options={onOff()} />
                <SettingRow
                    setting="mode"
                    label="mode"
                    options={[
                        { value: "auto", label: t("modeAuto") },
                        { value: "always", label: t("modeAlways") },
                        { value: "never", label: t("modeNever") }
                    ]}
                />
            </div>
        </Layer>
    );
}

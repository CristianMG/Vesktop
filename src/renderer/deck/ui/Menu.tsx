/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { DeckSettings } from "shared/deck";

import { leaveVoice, openDiscordSettings, toggleDeaf, toggleMute } from "../engine/discord";
import { StringKey, t } from "../i18n";
import { deckSettingsStore, setDeckSetting, ui } from "../state";
import { Focusable } from "./Focusable";
import { HangUpIcon, HeadsetIcon, MicIcon } from "./icons";
import { Layer } from "./Layer";
import { useVoiceStatus } from "./VoicePanel";

export function MainMenu({ onClose, onSettings }: { onClose: () => void; onSettings: () => void }) {
    const { channelId, muted, deafened } = useVoiceStatus();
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
            <div className="vd-menu-list">
                <Focusable className="vd-menu-item" onActivate={toggleMute} preferred>
                    <MicIcon off={muted} /> {muted ? t("unmute") : t("mute")}
                </Focusable>
                <Focusable className="vd-menu-item" onActivate={toggleDeaf}>
                    <HeadsetIcon off={deafened} /> {deafened ? t("undeafen") : t("deafen")}
                </Focusable>
                {channelId && (
                    <Focusable
                        className="vd-menu-item vd-danger"
                        onActivate={() => {
                            leaveVoice();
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
                <Focusable
                    className="vd-menu-item"
                    onActivate={() => {
                        onClose();
                        ui.set({ active: false });
                        openDiscordSettings();
                    }}
                >
                    🛠 {t("discordSettings")}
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

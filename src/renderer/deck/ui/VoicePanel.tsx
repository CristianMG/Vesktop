/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useStateFromStores } from "@vencord/types/webpack/common";

import {
    avatarUrl,
    getVoiceChannelId,
    getVoiceParticipants,
    isSelfDeaf,
    isSelfMute,
    isSpeaking,
    leaveVoice,
    openChannel,
    SpeakingStore,
    Stores,
    toggleDeaf,
    toggleMute,
    User
} from "../engine/discord";
import { t } from "../i18n";
import { Focusable } from "./Focusable";
import { HangUpIcon, HeadsetIcon, MicIcon } from "./icons";

function Speaker({ user }: { user: User }) {
    const speaking = useStateFromStores([SpeakingStore], () => isSpeaking(user.id), [user.id]);
    return (
        <img
            className="vd-voice-face"
            data-speaking={speaking ? "" : undefined}
            src={avatarUrl(user, 40)}
            alt={user.username}
        />
    );
}

export function useVoiceStatus() {
    const channelId = useStateFromStores([Stores.SelectedChannelStore], getVoiceChannelId);
    const muted = useStateFromStores([Stores.MediaEngineStore], isSelfMute);
    const deafened = useStateFromStores([Stores.MediaEngineStore], isSelfDeaf);
    return { channelId, muted, deafened };
}

export function VoicePanel() {
    const { channelId, muted, deafened } = useVoiceStatus();
    const channel = useStateFromStores(
        [Stores.ChannelStore],
        () => (channelId ? Stores.ChannelStore.getChannel(channelId) : null),
        [channelId]
    );
    const participants = useStateFromStores(
        [Stores.VoiceStateStore],
        () => (channelId ? getVoiceParticipants(channelId) : []),
        [channelId]
    );

    if (!channelId || !channel) return null;
    const guild = channel.guild_id ? Stores.GuildStore.getGuild(channel.guild_id) : null;

    return (
        <section className="vd-voice-panel" data-vd-zone="voice">
            <div className="vd-voice-info">
                <span className="vd-voice-state">{t("voiceConnected")}</span>
                <span className="vd-ellipsis vd-voice-where">
                    {channel.name}
                    {guild && <> · {guild.name}</>}
                </span>
                <div className="vd-voice-faces">
                    {participants.slice(0, 8).map(u => (
                        <Speaker key={u.id} user={u} />
                    ))}
                    {participants.length > 8 && <span className="vd-count">+{participants.length - 8}</span>}
                </div>
            </div>
            <div className="vd-voice-buttons">
                <Focusable
                    className="vd-icon-button"
                    data-active={muted ? "" : undefined}
                    aria-label={muted ? t("unmute") : t("mute")}
                    onActivate={toggleMute}
                    hints={{ A: muted ? t("unmute") : t("mute") }}
                >
                    <MicIcon off={muted} />
                </Focusable>
                <Focusable
                    className="vd-icon-button"
                    data-active={deafened ? "" : undefined}
                    aria-label={deafened ? t("undeafen") : t("deafen")}
                    onActivate={toggleDeaf}
                    hints={{ A: deafened ? t("undeafen") : t("deafen") }}
                >
                    <HeadsetIcon off={deafened} />
                </Focusable>
                <Focusable
                    className="vd-icon-button vd-danger"
                    aria-label={t("disconnect")}
                    onActivate={leaveVoice}
                    hints={{ A: t("disconnect"), Y: t("textChannel") }}
                    actions={{ Y: () => openChannel(channelId) }}
                >
                    <HangUpIcon />
                </Focusable>
            </div>
        </section>
    );
}

/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { engine } from "../engine/engine";
import { useChannel, useGuild, useSelfVoice, useSpeaking, useVoiceParticipants } from "../engine/hooks";
import type { DeckUser } from "../engine/types";
import { t } from "../i18n";
import { Focusable } from "./Focusable";
import { HangUpIcon, HeadsetIcon, MicIcon } from "./icons";
import { showVoiceRoom } from "./VoiceRoom";

function Speaker({ user }: { user: DeckUser }) {
    const speaking = useSpeaking(user.id);
    return (
        <img
            className="vd-voice-face"
            data-speaking={speaking ? "" : undefined}
            src={user.avatarUrl(40)}
            alt={user.name}
        />
    );
}

export function VoicePanel() {
    const { channelId, muted, deafened } = useSelfVoice();
    const channel = useChannel(channelId);
    const guild = useGuild(channel?.guildId ?? null);
    const participants = useVoiceParticipants(channelId);

    if (!channelId || !channel) return null;

    return (
        <section className="vd-voice-panel" data-vd-zone="voice">
            <Focusable
                as="div"
                className="vd-voice-info"
                onActivate={() => showVoiceRoom(channelId)}
                hints={{ A: t("voiceRoom") }}
            >
                <span className="vd-voice-state">{t("voiceConnected")}</span>
                <span className="vd-ellipsis vd-voice-where">
                    {channel.name}
                    {guild && <> · {guild.name}</>}
                </span>
                <div className="vd-voice-faces">
                    {participants.slice(0, 8).map(p => (
                        <Speaker key={p.user.id} user={p.user} />
                    ))}
                    {participants.length > 8 && <span className="vd-count">+{participants.length - 8}</span>}
                </div>
            </Focusable>
            <div className="vd-voice-buttons">
                <Focusable
                    className="vd-icon-button"
                    data-active={muted ? "" : undefined}
                    aria-label={muted ? t("unmute") : t("mute")}
                    onActivate={() => engine.toggleMute()}
                    hints={{ A: muted ? t("unmute") : t("mute") }}
                >
                    <MicIcon off={muted} />
                </Focusable>
                <Focusable
                    className="vd-icon-button"
                    data-active={deafened ? "" : undefined}
                    aria-label={deafened ? t("undeafen") : t("deafen")}
                    onActivate={() => engine.toggleDeafen()}
                    hints={{ A: deafened ? t("undeafen") : t("deafen") }}
                >
                    <HeadsetIcon off={deafened} />
                </Focusable>
                <Focusable
                    className="vd-icon-button vd-danger"
                    aria-label={t("disconnect")}
                    onActivate={() => engine.leaveVoice()}
                    hints={{ A: t("disconnect"), Y: t("textChannel") }}
                    actions={{ Y: () => engine.openChannel(channelId) }}
                >
                    <HangUpIcon />
                </Focusable>
            </div>
        </section>
    );
}

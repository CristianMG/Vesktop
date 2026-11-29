/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * A voice channel in the right panel, like a text channel shows its chat there: who is in it, who is talking, and
 * the call controls (or "Join" when you're not in it).
 */

import { engine } from "../engine/engine";
import { useChannel, useGuild, useSelfVoice, useSpeaking, useVoiceParticipants } from "../engine/hooks";
import type { DeckVoiceParticipant } from "../engine/types";
import { t } from "../i18n";
import { focusZone } from "../input/focus";
import { pushToast, ui } from "../state";
import { Focusable } from "./Focusable";
import { ChannelIcon, HangUpIcon, HeadsetIcon, MicIcon, ScreenIcon } from "./icons";

/** Shows a voice channel's room in the right panel and moves focus into it */
export function showVoiceRoom(channelId: string) {
    ui.set({ view: { kind: "voice", channelId } });
    setTimeout(() => {
        const root = document.getElementById("vd-root");
        if (root) focusZone(root, "room", { scroll: "none" });
    }, 60);
}

function Tile({ participant }: { participant: DeckVoiceParticipant }) {
    const speaking = useSpeaking(participant.user.id);
    return (
        <li className="vd-voice-tile" data-speaking={speaking ? "" : undefined}>
            <span className="vd-voice-tile-avatar">
                <img src={participant.user.avatarUrl(160)} alt="" />
                {(participant.muted || participant.deafened) && (
                    <span className="vd-voice-tile-flag">
                        {participant.deafened ? <HeadsetIcon off /> : <MicIcon off />}
                    </span>
                )}
            </span>
            <span className="vd-voice-tile-name vd-ellipsis">{participant.user.name}</span>
            {participant.streaming && <span className="vd-live">LIVE</span>}
        </li>
    );
}

export function VoiceRoom({ channelId, onOpenText }: { channelId: string; onOpenText: (channelId: string) => void }) {
    const self = useSelfVoice();
    const channel = useChannel(channelId);
    const guild = useGuild(channel?.guildId ?? null);
    const participants = useVoiceParticipants(channelId);
    const connected = self.channelId === channelId;

    if (!channel) return <main className="vd-chat" data-vd-zone="room" />;

    return (
        <main className="vd-chat vd-voice-room" data-vd-zone="room" data-vd-left="channels">
            <header className="vd-chat-header">
                <ChannelIcon kind={channel.kind} />
                <h2 className="vd-ellipsis">{channel.name}</h2>
                {connected && (
                    <span className="vd-voice-state">
                        <span className="vd-live-dot" /> {t("voiceConnected")}
                    </span>
                )}
            </header>

            {participants.length ? (
                <ul className="vd-voice-grid" data-count={Math.min(participants.length, 9)} data-vd-scroll="">
                    {participants.map(p => (
                        <Tile key={p.user.id} participant={p} />
                    ))}
                </ul>
            ) : (
                <div className="vd-chat-empty">
                    <p>{t("voiceEmpty", guild?.name ?? channel.name)}</p>
                </div>
            )}

            <div className="vd-voice-controls">
                {connected ? (
                    <>
                        <Focusable
                            className="vd-voice-control"
                            data-active={self.muted ? "" : undefined}
                            onActivate={() => engine.toggleMute()}
                            hints={{ A: self.muted ? t("unmute") : t("mute") }}
                            preferred
                        >
                            <MicIcon off={self.muted} />
                            <span>{self.muted ? t("unmute") : t("mute")}</span>
                        </Focusable>
                        <Focusable
                            className="vd-voice-control"
                            data-active={self.deafened ? "" : undefined}
                            onActivate={() => engine.toggleDeafen()}
                            hints={{ A: self.deafened ? t("undeafen") : t("deafen") }}
                        >
                            <HeadsetIcon off={self.deafened} />
                            <span>{self.deafened ? t("undeafen") : t("deafen")}</span>
                        </Focusable>
                        <Focusable
                            className="vd-voice-control"
                            data-live={self.streaming ? "" : undefined}
                            onActivate={() => {
                                if (self.streaming) return engine.stopScreenShare();
                                engine.startScreenShare().then(ok => {
                                    if (!ok)
                                        pushToast(
                                            { title: t("shareScreen"), body: t("shareFailed"), accent: "error" },
                                            9000
                                        );
                                });
                            }}
                            hints={{ A: self.streaming ? t("stopSharing") : t("shareScreen") }}
                        >
                            <ScreenIcon />
                            <span>{self.streaming ? t("stopSharing") : t("shareScreen")}</span>
                        </Focusable>
                    </>
                ) : (
                    <Focusable
                        className="vd-voice-control vd-success"
                        onActivate={() => engine.joinVoice(channelId)}
                        hints={{ A: t("join") }}
                        preferred
                    >
                        <HeadsetIcon />
                        <span>{self.channelId ? t("switchHere") : t("joinVoice")}</span>
                    </Focusable>
                )}
                <Focusable
                    className="vd-voice-control"
                    onActivate={() => onOpenText(channelId)}
                    hints={{ A: t("textChannel") }}
                >
                    <span className="vd-voice-control-glyph">#</span>
                    <span>{t("textChannel")}</span>
                </Focusable>
                {connected && (
                    <Focusable
                        className="vd-voice-control vd-danger"
                        onActivate={() => engine.leaveVoice()}
                        hints={{ A: t("disconnect") }}
                    >
                        <HangUpIcon />
                        <span>{t("disconnect")}</span>
                    </Focusable>
                )}
            </div>
        </main>
    );
}

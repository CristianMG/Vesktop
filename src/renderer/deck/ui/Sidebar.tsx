/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { engine } from "../engine/engine";
import {
    useChannelMuted,
    useChannelSections,
    useChannelUnread,
    useGuild,
    usePrivateChannels,
    useSelectedChannelId,
    useSelfVoice,
    useSpeaking,
    useUserStatus,
    useVoiceParticipants
} from "../engine/hooks";
import type { DeckChannel, DeckVoiceParticipant } from "../engine/types";
import { t } from "../i18n";
import { focusZone } from "../input/focus";
import { ui } from "../state";
import { Focusable } from "./Focusable";
import { ChannelIcon } from "./icons";
import { Badge } from "./Rail";
import { VoicePanel } from "./VoicePanel";
import { showVoiceRoom } from "./VoiceRoom";

interface SidebarProps {
    guildId: string | null;
    root: () => HTMLElement;
}

export function openAndRead(root: () => HTMLElement, channelId: string) {
    ui.set({ view: { kind: "chat" } });
    engine.openChannel(channelId);
    // wait for the chat to render, then jump into it. An empty channel has nothing to focus but the message box.
    setTimeout(() => {
        if (!focusZone(root(), "messages", { scroll: "none" })) focusZone(root(), "composer");
    }, 60);
}

function UnreadMarker({ channelId }: { channelId: string }) {
    const { unread, mentions } = useChannelUnread(channelId);
    return <Badge mentions={mentions} unread={unread} />;
}

function VoiceUser({ participant }: { participant: DeckVoiceParticipant }) {
    const { user } = participant;
    const speaking = useSpeaking(user.id);
    return (
        <li className="vd-voice-user" data-speaking={speaking ? "" : undefined}>
            <img src={user.avatarUrl(40)} alt="" />
            <span className="vd-ellipsis">{user.name}</span>
            {participant.muted && <span className="vd-voice-flag">🎙️̸</span>}
            {participant.deafened && <span className="vd-voice-flag">🎧̸</span>}
            {participant.streaming && <span className="vd-live">LIVE</span>}
        </li>
    );
}

const isVoiceKind = (c: DeckChannel) => c.kind === "voice" || c.kind === "stage";

function ChannelRow({ channel, selected, root }: { channel: DeckChannel; selected: boolean; root: () => HTMLElement }) {
    const voice = isVoiceKind(channel);
    const { channelId: voiceChannelId } = useSelfVoice();
    const participants = useVoiceParticipants(voice ? channel.id : null);
    const muted = useChannelMuted(channel.id);
    const connected = voiceChannelId === channel.id;
    const viewing = ui.use(s => s.view.kind === "voice" && s.view.channelId === channel.id);

    return (
        <>
            <Focusable
                className="vd-channel"
                selected={selected || viewing || connected}
                preferred={selected || viewing}
                data-muted={muted ? "" : undefined}
                data-connected={connected ? "" : undefined}
                onActivate={() => {
                    if (!voice) return openAndRead(root, channel.id);
                    // like a text channel opens its chat, a voice channel opens its room (and joins it)
                    if (!connected) engine.joinVoice(channel.id);
                    showVoiceRoom(channel.id);
                }}
                // voice channels have a text chat too
                actions={voice ? { Y: () => openAndRead(root, channel.id) } : undefined}
                hints={voice ? { A: connected ? t("voiceRoom") : t("join"), Y: t("textChannel") } : { A: t("open") }}
            >
                <ChannelIcon kind={channel.kind} />
                <span className="vd-ellipsis">{channel.name}</span>
                {!voice && <UnreadMarker channelId={channel.id} />}
                {participants.length > 0 && <span className="vd-count">{participants.length}</span>}
            </Focusable>
            {participants.length > 0 && (
                <ul className="vd-voice-users">
                    {participants.map(p => (
                        <VoiceUser key={p.user.id} participant={p} />
                    ))}
                </ul>
            )}
        </>
    );
}

function GuildChannels({ guildId, root }: { guildId: string; root: () => HTMLElement }) {
    const sections = useChannelSections(guildId);
    const guild = useGuild(guildId);
    const selected = useSelectedChannelId();

    return (
        <>
            <header className="vd-sidebar-header">
                <h2 className="vd-ellipsis">{guild?.name}</h2>
            </header>
            <div
                className="vd-sidebar-scroll"
                data-vd-zone="channels"
                data-vd-linear=""
                data-vd-left="rail"
                data-vd-right="messages"
            >
                {sections.length === 0 && <p className="vd-empty">{t("noChannels")}</p>}
                {sections.map(section => (
                    <section key={section.category?.id ?? "none"} className="vd-channel-section">
                        {section.category && <h3 className="vd-category vd-ellipsis">{section.category.name}</h3>}
                        {section.channels.map(c => (
                            <ChannelRow key={c.id} channel={c} selected={c.id === selected} root={root} />
                        ))}
                    </section>
                ))}
            </div>
        </>
    );
}

function DMRow({ channel, selected, root }: { channel: DeckChannel; selected: boolean; root: () => HTMLElement }) {
    const status = useUserStatus(channel.recipient?.id);
    const icon = channel.iconUrl(64);

    return (
        <Focusable
            className="vd-dm"
            selected={selected}
            preferred={selected}
            onActivate={() => openAndRead(root, channel.id)}
            hints={{ A: t("open") }}
        >
            <span className="vd-avatar">
                {icon ? <img src={icon} alt="" /> : <span>{channel.name[0]}</span>}
                {status && <span className={`vd-status vd-status-${status}`} />}
            </span>
            <span className="vd-ellipsis">{channel.name}</span>
            <UnreadMarker channelId={channel.id} />
        </Focusable>
    );
}

function DirectMessages({ root }: { root: () => HTMLElement }) {
    const channels = usePrivateChannels();
    const selected = useSelectedChannelId();

    return (
        <>
            <header className="vd-sidebar-header">
                <h2>{t("directMessages")}</h2>
            </header>
            <div
                className="vd-sidebar-scroll"
                data-vd-zone="channels"
                data-vd-linear=""
                data-vd-left="rail"
                data-vd-right="messages"
            >
                {channels.length === 0 && <p className="vd-empty">{t("noDMs")}</p>}
                {channels.map(c => (
                    <DMRow key={c.id} channel={c} selected={c.id === selected} root={root} />
                ))}
            </div>
        </>
    );
}

export function Sidebar({ guildId, root }: SidebarProps) {
    return (
        <aside className="vd-sidebar">
            {guildId ? <GuildChannels guildId={guildId} root={root} /> : <DirectMessages root={root} />}
            <VoicePanel />
        </aside>
    );
}

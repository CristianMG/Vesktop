/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useStateFromStores } from "@vencord/types/webpack/common";

import {
    avatarUrl,
    Channel,
    channelIconUrl,
    ChannelTypes,
    channelUnread,
    getChannelName,
    getDMUser,
    getGuildChannelSections,
    getPrivateChannels,
    getUserStatus,
    getVoiceChannelId,
    getVoiceParticipants,
    isChannelMuted,
    isSpeaking,
    isTextLike,
    isVoice,
    joinVoice,
    openChannel,
    SpeakingStore,
    Stores,
    User
} from "../engine/discord";
import { t } from "../i18n";
import { focusZone } from "../input/focus";
import { Focusable } from "./Focusable";
import { ChannelIcon } from "./icons";
import { VoicePanel } from "./VoicePanel";

interface SidebarProps {
    guildId: string | null;
    root: () => HTMLElement;
}

function useSelectedChannel() {
    return useStateFromStores([Stores.SelectedChannelStore], () => Stores.SelectedChannelStore.getChannelId());
}

function openAndRead(root: () => HTMLElement, channelId: string) {
    openChannel(channelId);
    // wait for the chat to render, then jump into it
    setTimeout(() => {
        // an empty channel has nothing to focus but the message box
        if (!focusZone(root(), "messages", { scroll: "none" })) focusZone(root(), "composer");
    }, 60);
}

function UnreadMarker({ channelId }: { channelId: string }) {
    const { unread, mentions } = useStateFromStores(
        [Stores.ReadStateStore],
        () => channelUnread(channelId),
        [channelId],
        (a, b) => a.unread === b.unread && a.mentions === b.mentions
    );
    if (mentions) return <span className="vd-badge">{mentions}</span>;
    if (unread) return <span className="vd-pip" />;
    return null;
}

function VoiceUser({ user, channelId }: { user: User; channelId: string }) {
    const speaking = useStateFromStores([SpeakingStore], () => isSpeaking(user.id), [user.id]);
    const state = useStateFromStores(
        [Stores.VoiceStateStore],
        () => Stores.VoiceStateStore.getVoiceStateForChannel(channelId, user.id),
        [channelId, user.id]
    );
    return (
        <li className="vd-voice-user" data-speaking={speaking ? "" : undefined}>
            <img src={avatarUrl(user, 40)} alt="" />
            <span className="vd-ellipsis">{(user as any).globalName || user.username}</span>
            {(state?.selfMute || state?.mute) && <span className="vd-voice-flag">🎙️̸</span>}
            {(state?.selfDeaf || state?.deaf) && <span className="vd-voice-flag">🎧̸</span>}
            {state?.selfStream && <span className="vd-live">LIVE</span>}
        </li>
    );
}

function ChannelRow({ channel, selected, root }: { channel: Channel; selected: boolean; root: () => HTMLElement }) {
    const voice = isVoice(channel);
    const voiceChannelId = useStateFromStores([Stores.SelectedChannelStore], getVoiceChannelId);
    const participants = useStateFromStores(
        [Stores.VoiceStateStore],
        () => (voice ? getVoiceParticipants(channel.id) : []),
        [channel.id]
    );
    const muted = isChannelMuted(channel);
    const connected = voiceChannelId === channel.id;

    return (
        <>
            <Focusable
                className="vd-channel"
                selected={selected || connected}
                preferred={selected}
                data-muted={muted ? "" : undefined}
                data-connected={connected ? "" : undefined}
                onActivate={() => {
                    if (voice) {
                        if (!connected) joinVoice(channel.id);
                    } else openAndRead(root, channel.id);
                }}
                actions={
                    voice
                        ? {
                              // voice channels have a text chat too
                              Y: () => openAndRead(root, channel.id)
                          }
                        : undefined
                }
                hints={
                    voice ? { A: connected ? t("voiceConnected") : t("join"), Y: t("textChannel") } : { A: t("open") }
                }
            >
                <ChannelIcon channel={channel} />
                <span className="vd-ellipsis">{channel.name}</span>
                {!voice && <UnreadMarker channelId={channel.id} />}
                {voice && participants.length > 0 && <span className="vd-count">{participants.length}</span>}
            </Focusable>
            {voice && participants.length > 0 && (
                <ul className="vd-voice-users">
                    {participants.map(u => (
                        <VoiceUser key={u.id} user={u} channelId={channel.id} />
                    ))}
                </ul>
            )}
        </>
    );
}

function GuildChannels({ guildId, root }: { guildId: string; root: () => HTMLElement }) {
    const sections = useStateFromStores(
        [Stores.GuildChannelStore, Stores.ChannelStore],
        () => getGuildChannelSections(guildId),
        [guildId]
    );
    const guild = useStateFromStores([Stores.GuildStore], () => Stores.GuildStore.getGuild(guildId), [guildId]);
    const selected = useSelectedChannel();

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

function DMRow({ channel, selected, root }: { channel: Channel; selected: boolean; root: () => HTMLElement }) {
    const user = getDMUser(channel);
    const status = useStateFromStores([Stores.PresenceStore], () => (user ? getUserStatus(user.id) : null), [user?.id]);
    const icon = channelIconUrl(channel, 64) || avatarUrl(user, 64);
    const name = getChannelName(channel);

    return (
        <Focusable
            className="vd-dm"
            selected={selected}
            preferred={selected}
            onActivate={() => openAndRead(root, channel.id)}
            hints={{ A: t("open") }}
        >
            <span className="vd-avatar">
                {icon ? <img src={icon} alt="" /> : <span>{name[0]}</span>}
                {status && channel.type === ChannelTypes.DM && <span className={`vd-status vd-status-${status}`} />}
            </span>
            <span className="vd-ellipsis">{name}</span>
            <UnreadMarker channelId={channel.id} />
        </Focusable>
    );
}

function DirectMessages({ root }: { root: () => HTMLElement }) {
    const channels = useStateFromStores([Stores.PrivateChannelSortStore, Stores.ChannelStore], getPrivateChannels);
    const selected = useSelectedChannel();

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
                {channels.filter(isTextLike).map(c => (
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

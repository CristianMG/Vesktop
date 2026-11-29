/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * The single place where the gamepad UI touches Discord internals.
 *
 * Rule of thumb: prefer what Vencord already exposes and maintains (webpack/common stores and actions, utils),
 * then lazy finds by property names, and never regex patches against Discord's code. When Discord changes something,
 * Vencord's update usually fixes it for us; if not, this file is the only one to look at.
 */

import type { Channel, Guild, Message, User } from "@vencord/discord-types";
import { sendMessage as vcSendMessage } from "@vencord/types/utils";
import { findByPropsLazy, findStoreLazy } from "@vencord/types/webpack";
import {
    AuthenticationStore,
    ChannelActionCreators,
    ChannelStore,
    FluxDispatcher,
    GuildChannelStore,
    GuildStore,
    IconUtils,
    MediaEngineStore,
    MessageActions,
    MessageStore,
    NavigationRouter,
    Parser,
    PresenceStore,
    PrivateChannelSortStore,
    ReadStateStore,
    RelationshipStore,
    RestAPI,
    SelectedChannelStore,
    SelectedGuildStore,
    SettingsRouter,
    SortedGuildStore,
    TypingStore,
    UserGuildSettingsStore,
    UserStore,
    VoiceStateStore
} from "@vencord/types/webpack/common";

export type { Channel, Guild, Message, User };

export const Stores = {
    AuthenticationStore,
    ChannelStore,
    GuildChannelStore,
    GuildStore,
    MediaEngineStore,
    MessageStore,
    PresenceStore,
    PrivateChannelSortStore,
    ReadStateStore,
    RelationshipStore,
    SelectedChannelStore,
    SelectedGuildStore,
    SortedGuildStore,
    TypingStore,
    UserGuildSettingsStore,
    UserStore,
    VoiceStateStore
};

// Not part of Vencord's common exports. Lazy, so a missing store only disables the feature using it.
export const GuildReadStateStore = findStoreLazy("GuildReadStateStore");
export const SpeakingStore = findStoreLazy("SpeakingStore");
const VoiceActions = findByPropsLazy("toggleSelfMute", "toggleSelfDeaf");
const TypingActions = findByPropsLazy("startTyping", "stopTyping");

function safe<T>(fn: () => T, fallback: T): T {
    try {
        return fn();
    } catch {
        return fallback;
    }
}

export const ChannelTypes = {
    GUILD_TEXT: 0,
    DM: 1,
    GUILD_VOICE: 2,
    GROUP_DM: 3,
    GUILD_CATEGORY: 4,
    GUILD_ANNOUNCEMENT: 5,
    ANNOUNCEMENT_THREAD: 10,
    PUBLIC_THREAD: 11,
    PRIVATE_THREAD: 12,
    GUILD_STAGE_VOICE: 13,
    GUILD_DIRECTORY: 14,
    GUILD_FORUM: 15,
    GUILD_MEDIA: 16
} as const;

export const isDM = (c?: Channel | null) => c?.type === ChannelTypes.DM || c?.type === ChannelTypes.GROUP_DM;
export const isVoice = (c?: Channel | null) =>
    c?.type === ChannelTypes.GUILD_VOICE || c?.type === ChannelTypes.GUILD_STAGE_VOICE;
export const isTextLike = (c?: Channel | null) => c != null && [0, 1, 3, 5, 10, 11, 12].includes(c.type as number);
/** Channels with a message list we can show: text-like ones plus the text chat of voice and stage channels */
export const hasChat = (c?: Channel | null) => isTextLike(c) || isVoice(c);

// ───────────────────────────── session ─────────────────────────────

export const getCurrentUser = () => safe(() => UserStore.getCurrentUser(), null as User | null);
export const isLoggedIn = () => safe(() => !!AuthenticationStore.getId?.() || !!UserStore.getCurrentUser(), false);

// ───────────────────────────── navigation ─────────────────────────────

/** Navigating Discord's own router keeps the hidden client in sync: it fetches messages, acks read states, etc. */
export function openChannel(channelId: string) {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return;
    NavigationRouter.transitionTo(`/channels/${channel.guild_id ?? "@me"}/${channelId}`);
}

export function openGuild(guildId: string) {
    const last = SelectedChannelStore.getChannelId(guildId);
    const lastChannel = last ? ChannelStore.getChannel(last) : null;
    if (lastChannel && lastChannel.guild_id === guildId && isTextLike(lastChannel)) {
        NavigationRouter.transitionToGuild(guildId, last);
        return;
    }
    const fallback = safe(() => GuildChannelStore.getDefaultChannel(guildId), null);
    if (fallback) NavigationRouter.transitionToGuild(guildId, fallback.id);
    else NavigationRouter.transitionToGuild(guildId);
}

export function openHome() {
    const last = SelectedChannelStore.getChannelId(null);
    const channel = last ? ChannelStore.getChannel(last) : null;
    NavigationRouter.transitionTo(channel && isDM(channel) ? `/channels/@me/${last}` : "/channels/@me");
}

export function openDiscordSettings(target?: string) {
    safe(() => void SettingsRouter.openUserSettings(target), undefined);
}

// ───────────────────────────── guilds & channels ─────────────────────────────

export interface GuildEntry {
    type: "guild";
    guild: Guild;
}
export interface FolderEntry {
    type: "folder";
    id: string;
    name: string | null;
    color: number | null;
    guilds: Guild[];
}

export function getGuildTree(): (GuildEntry | FolderEntry)[] {
    const folders = safe(() => SortedGuildStore.getGuildFolders(), []);
    const out: (GuildEntry | FolderEntry)[] = [];
    for (const folder of folders) {
        const guilds = folder.guildIds.map(id => GuildStore.getGuild(id)).filter(Boolean) as Guild[];
        if (!guilds.length) continue;
        if (folder.folderId == null || guilds.length === 1) {
            guilds.forEach(guild => out.push({ type: "guild", guild }));
        } else {
            out.push({
                type: "folder",
                id: String(folder.folderId),
                name: folder.folderName ?? null,
                color: folder.folderColor ?? null,
                guilds
            });
        }
    }
    return out;
}

export function getFlatGuildIds(): string[] {
    return safe(() => SortedGuildStore.getFlattenedGuildIds(), []);
}

export interface ChannelSection {
    category: Channel | null;
    channels: Channel[];
}

export function getGuildChannelSections(guildId: string): ChannelSection[] {
    const all = safe(() => GuildChannelStore.getChannels(guildId), null);
    if (!all) return [];

    const categories = (all[ChannelTypes.GUILD_CATEGORY] ?? []).map(c => c.channel).filter(c => c.id !== "null");
    const selectable = (all.SELECTABLE ?? []).map((c: any) => c.channel as Channel);
    const vocal = (all.VOCAL ?? []).map(c => c.channel);

    const byParent = new Map<string | null, Channel[]>();
    for (const c of [...selectable, ...vocal]) {
        // forums and media channels are not usable from the gamepad UI (yet), keep them visible but last
        const key = c.parent_id ?? null;
        if (!byParent.has(key)) byParent.set(key, []);
        byParent.get(key)!.push(c);
    }

    const sortChannels = (list: Channel[]) =>
        list.sort((a, b) => Number(isVoice(a)) - Number(isVoice(b)) || a.position - b.position);

    const sections: ChannelSection[] = [];
    const orphans = byParent.get(null);
    if (orphans?.length) sections.push({ category: null, channels: sortChannels(orphans) });
    for (const category of categories.sort((a, b) => a.position - b.position)) {
        const channels = byParent.get(category.id);
        if (channels?.length) sections.push({ category, channels: sortChannels(channels) });
    }
    return sections;
}

export function getPrivateChannels(): Channel[] {
    const ids = safe(() => PrivateChannelSortStore.getPrivateChannelIds(), []);
    return ids.map(id => ChannelStore.getChannel(id)).filter(Boolean);
}

export function getChannelName(channel: Channel): string {
    if (channel.name) return channel.name;
    if (isDM(channel)) {
        const users = (channel.recipients ?? [])
            .map(id => UserStore.getUser(id))
            .filter(Boolean)
            .map(u => getDisplayName(u, null));
        return users.join(", ") || "?";
    }
    return "?";
}

export function getUserStatus(userId: string): string | null {
    return safe(() => PresenceStore.getStatus(userId) as string, null);
}

export function getDMUser(channel: Channel): User | null {
    if (channel.type !== ChannelTypes.DM) return null;
    const id = channel.recipients?.[0];
    return id ? (UserStore.getUser(id) ?? null) : null;
}

export function isChannelMuted(channel: Channel) {
    return safe(() => UserGuildSettingsStore.isChannelMuted(channel.guild_id ?? null, channel.id), false);
}

export function isGuildMuted(guildId: string) {
    return safe(() => UserGuildSettingsStore.isMuted(guildId), false);
}

// ───────────────────────────── unread state ─────────────────────────────

export function channelUnread(channelId: string) {
    return {
        unread: safe(() => ReadStateStore.hasUnread(channelId), false),
        mentions: safe(() => ReadStateStore.getMentionCount(channelId), 0)
    };
}

export function guildUnread(guildId: string) {
    return {
        unread: safe(() => !!GuildReadStateStore.hasUnread(guildId), false),
        mentions: safe(() => GuildReadStateStore.getMentionCount(guildId) as number, 0)
    };
}

export function totalDMMentions() {
    return getPrivateChannels().reduce((n, c) => n + channelUnread(c.id).mentions, 0);
}

// ───────────────────────────── users ─────────────────────────────

export function getDisplayName(user: User, guildId: string | null | undefined) {
    const nick = guildId ? safe(() => Vencord.Webpack.Common.GuildMemberStore.getNick(guildId, user.id), null) : null;
    return nick || (user as any).globalName || user.username;
}

export function avatarUrl(user: User | null | undefined, size = 80) {
    if (!user) return "";
    return safe(() => IconUtils.getUserAvatarURL(user, false, size), "");
}

export function guildIconUrl(guild: Guild, size = 96) {
    return safe(() => IconUtils.getGuildIconURL({ id: guild.id, icon: guild.icon ?? undefined, size }), undefined);
}

export function channelIconUrl(channel: Channel, size = 80) {
    if (channel.type === ChannelTypes.DM) return avatarUrl(getDMUser(channel), size);
    return safe(
        () => IconUtils.getChannelIconURL({ id: channel.id, icon: channel.icon ?? undefined, size }),
        undefined
    );
}

export function guildAcronym(name: string) {
    return name
        .replace(/'s /g, " ")
        .replace(/\w+/g, w => w[0])
        .replace(/\s/g, "")
        .slice(0, 4);
}

// ───────────────────────────── messages ─────────────────────────────

export function getMessages(channelId: string): Message[] {
    const store = safe(() => MessageStore.getMessages(channelId), null);
    return (store?._array as Message[] | undefined) ?? [];
}

export function getChannelMessageState(channelId: string) {
    const store = safe(() => MessageStore.getMessages(channelId), null);
    return {
        ready: store?.ready ?? false,
        hasMoreBefore: store?.hasMoreBefore ?? false,
        loadingMore: store?.loadingMore ?? false
    };
}

export function ensureMessages(channelId: string) {
    const store = safe(() => MessageStore.getMessages(channelId), null);
    if (store?.ready || store?.loadingMore) return;
    safe(() => MessageActions.fetchMessages({ channelId, limit: 50 }), undefined);
}

export function loadOlderMessages(channelId: string) {
    const store = safe(() => MessageStore.getMessages(channelId), null);
    if (!store?.hasMoreBefore || store.loadingMore) return false;
    const oldest = store._array?.[0];
    if (!oldest) return false;
    safe(() => MessageActions.fetchMessages({ channelId, limit: 50, before: oldest.id }), undefined);
    return true;
}

export function jumpToPresent(channelId: string) {
    safe(() => MessageActions.jumpToPresent(channelId, 50), undefined);
}

export function sendMessage(channelId: string, content: string, replyTo?: Message | null) {
    const channel = ChannelStore.getChannel(channelId);
    return vcSendMessage(
        channelId,
        { content },
        true,
        replyTo
            ? {
                  messageReference: {
                      channel_id: channelId,
                      message_id: replyTo.id,
                      guild_id: channel?.guild_id ?? undefined
                  } as any,
                  allowedMentions: { parse: ["users", "roles", "everyone"], replied_user: true }
              }
            : undefined
    );
}

export async function toggleReaction(message: Message, emoji: string) {
    const encoded = encodeURIComponent(emoji);
    const mine = (message.reactions ?? []).some(r => r.emoji.name === emoji && r.me);
    const url = `/channels/${message.channel_id}/messages/${message.id}/reactions/${encoded}/@me`;
    try {
        if (mine) await RestAPI.del({ url });
        else await RestAPI.put({ url });
        return true;
    } catch {
        return false;
    }
}

export function getReferencedMessage(message: Message): Message | null {
    const ref = message.messageReference;
    if (!ref?.message_id) return null;
    return safe(() => MessageStore.getMessage(ref.channel_id, ref.message_id!), null) ?? null;
}

/** Renders Discord markdown with Discord's own parser: mentions, emoji, spoilers and code blocks all just work */
export function renderMarkdown(content: string, channelId: string, messageId?: string) {
    return safe(
        () =>
            Parser.parse(content, true, {
                channelId,
                messageId,
                allowLinks: true,
                allowHeading: true,
                allowList: true,
                allowEmojiLinks: true,
                previewLinkTarget: true,
                mentionChannels: true
            }),
        content as any
    );
}

let lastTypingPing = 0;
/** Lets others see "… is typing". Discord throttles on its side too, this just avoids spamming dispatches */
export function notifyTyping(channelId: string) {
    const now = Date.now();
    if (now - lastTypingPing < 8000) return;
    lastTypingPing = now;
    safe(() => TypingActions.startTyping(channelId), undefined);
}

export function getTypingUsers(channelId: string): User[] {
    const me = getCurrentUser()?.id;
    const typing = safe(() => TypingStore.getTypingUsers(channelId), {} as Record<string, number>);
    return Object.keys(typing)
        .filter(id => id !== me)
        .map(id => UserStore.getUser(id))
        .filter(Boolean);
}

// ───────────────────────────── voice ─────────────────────────────

export function getVoiceChannelId() {
    return safe(() => SelectedChannelStore.getVoiceChannelId(), undefined) ?? null;
}

export function getVoiceParticipants(channelId: string): User[] {
    const states = safe(() => VoiceStateStore.getVoiceStatesForChannel(channelId), {});
    return Object.values(states)
        .map(s => UserStore.getUser(s.userId))
        .filter(Boolean);
}

export function getVoiceState(userId: string, channelId: string) {
    return safe(() => VoiceStateStore.getVoiceStateForChannel(channelId, userId), undefined);
}

export function isSpeaking(userId: string) {
    return safe(() => !!SpeakingStore.isSpeaking(userId), false);
}

export function joinVoice(channelId: string) {
    safe(() => ChannelActionCreators.selectVoiceChannel(channelId), undefined);
}

export function leaveVoice() {
    safe(() => ChannelActionCreators.selectVoiceChannel(null), undefined);
}

export const isSelfMute = () => safe(() => MediaEngineStore.isSelfMute(), false);
export const isSelfDeaf = () => safe(() => MediaEngineStore.isSelfDeaf(), false);

export function toggleMute() {
    safe(() => VoiceActions.toggleSelfMute(), undefined);
}

export function toggleDeaf() {
    safe(() => VoiceActions.toggleSelfDeaf(), undefined);
}

// ───────────────────────────── events ─────────────────────────────

export function subscribe(event: string, cb: (payload: any) => void) {
    FluxDispatcher.subscribe(event, cb);
    return () => FluxDispatcher.unsubscribe(event, cb);
}

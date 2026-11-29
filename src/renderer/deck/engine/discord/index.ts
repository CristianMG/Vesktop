/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * DeckEngine on top of Discord's web client, which keeps running untouched underneath the gamepad UI.
 *
 * Together with ./models.ts, this is the only code that knows about Discord. Order of preference for every access:
 *   1. what Vencord maintains (webpack/common stores and actions, utils)
 *   2. lazy finds by property or store name
 *   3. never regex patches against Discord's code
 * Every call is guarded so that something Discord removed disables one feature instead of the whole UI.
 */

import type { Channel, Message } from "@vencord/discord-types";
import { sendMessage as vcSendMessage } from "@vencord/types/utils";
import { findByCodeLazy, findByPropsLazy, findStoreLazy, onceReady } from "@vencord/types/webpack";
import {
    AuthenticationStore,
    ChannelActionCreators,
    ChannelStore,
    createRoot,
    FluxDispatcher,
    GuildChannelStore,
    GuildMemberStore,
    GuildStore,
    LocaleStore,
    MediaEngineStore,
    MessageActions,
    MessageStore,
    NavigationRouter,
    Parser,
    PresenceStore,
    PrivateChannelSortStore,
    React,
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
    useStateFromStores,
    VoiceStateStore
} from "@vencord/types/webpack/common";

import type { DeckEngine, DeckHost } from "../engine";
import type {
    ChannelSection,
    DeckChannel,
    DeckGuildEntry,
    DeckMessage,
    DeckNotification,
    DeckUser,
    Topic,
    UnreadState,
    UserStatus
} from "../types";
import { AuthActions, discordAuth } from "./auth";
import { channelById, createMessageConverter, displayName, safe, toChannel, toGuild, toUser, userById } from "./models";

// Not part of Vencord's common exports. Lazy: a missing one only disables the feature using it.
const GuildReadStateStore = findStoreLazy("GuildReadStateStore");
const SpeakingStore = findStoreLazy("SpeakingStore");
const VoiceActions = findByPropsLazy("toggleSelfMute", "toggleSelfDeaf");
const ApplicationStreamingStore = findStoreLazy("ApplicationStreamingStore");
// Go Live: Discord's action creators, found by what they dispatch (their export names are minified)
const startStream = findByCodeLazy('type:"STREAM_START"');
const StreamingSettingsStore = findStoreLazy("ApplicationStreamingSettingsStore");
const stopStream = findByCodeLazy('type:"STREAM_STOP"');
// selectVoiceChannel moved out of the module Vencord exports as ChannelActionCreators
const VoiceChannelActions = findByPropsLazy("selectVoiceChannel", "disconnect");
const TypingActions = findByPropsLazy("startTyping", "stopTyping");

const TOPIC_STORES: Record<Topic, () => any[]> = {
    session: () => [UserStore, AuthenticationStore],
    guilds: () => [GuildStore, SortedGuildStore],
    channels: () => [ChannelStore, GuildChannelStore, PrivateChannelSortStore, UserGuildSettingsStore],
    selection: () => [SelectedChannelStore, SelectedGuildStore],
    messages: () => [MessageStore],
    unread: () => [ReadStateStore, GuildReadStateStore],
    typing: () => [TypingStore],
    voice: () => [VoiceStateStore, SelectedChannelStore, ApplicationStreamingStore],
    speaking: () => [SpeakingStore],
    media: () => [MediaEngineStore],
    presence: () => [PresenceStore]
};

/** Stores that resolved: a lazy store Discord removed would throw when subscribed to */
function storesFor(topics: Topic[]) {
    const out = new Set<any>();
    for (const topic of topics) {
        for (const store of TOPIC_STORES[topic]()) {
            if (safe(() => typeof store?.addChangeListener === "function", false)) out.add(store);
        }
    }
    return [...out];
}

const storeCache = new Map<string, any[]>();

/** Returns `value`, or the previous value for `key` if equal, keeping identities stable across calls */
function stable<T>(cache: Map<string, T>, key: string, value: T, isEqual: (a: T, b: T) => boolean): T {
    const prev = cache.get(key);
    if (prev !== undefined && isEqual(prev, value)) return prev;
    cache.set(key, value);
    return value;
}

const sameArray = <T>(a: T[], b: T[]) => a.length === b.length && a.every((v, i) => v === b[i]);

const myId = () => safe(() => AuthenticationStore.getId() || UserStore.getCurrentUser()?.id, undefined);
const myRoles = (guildId: string) => {
    const id = myId();
    return (id && safe(() => GuildMemberStore.getMember(guildId, id)?.roles, undefined)) || [];
};

const toMessage = createMessageConverter(myId, myRoles);
const messageArrays = new WeakMap<object, DeckMessage[]>();

const treeCache = new Map<string, DeckGuildEntry[]>();
const sectionCache = new Map<string, ChannelSection[]>();
const dmCache = new Map<string, DeckChannel[]>();
const typingCache = new Map<string, DeckUser[]>();

const voiceKinds = new Set(["voice", "stage"]);

function getRawMessages(channelId: string) {
    return safe(() => MessageStore.getMessages(channelId), null);
}

// ───────────────────────────── notifications ─────────────────────────────

function shouldNotify(message: any, channel: Channel) {
    const me = myId();
    if (!me || message.author?.id === me) return false;
    if (message.state === "SENDING") return false;
    if (safe(() => RelationshipStore.isBlocked(message.author.id), false)) return false;

    const muted =
        safe(() => UserGuildSettingsStore.isChannelMuted(channel.guild_id ?? null, channel.id), false) ||
        (!!channel.guild_id && safe(() => UserGuildSettingsStore.isMuted(channel.guild_id), false));

    if (channel.type === 1 || channel.type === 3) return !muted;

    const direct = (message.mentions ?? []).some((u: any) => u.id === me);
    const everyone =
        !!message.mention_everyone &&
        !safe(() => UserGuildSettingsStore.isSuppressEveryoneEnabled(channel.guild_id), false);
    const role = (message.mention_roles ?? []).some((r: string) => myRoles(channel.guild_id).includes(r));

    // like Discord: muting doesn't silence direct mentions
    if (direct) return true;
    return (everyone || role) && !muted;
}

function summarize(message: any) {
    const content: string = message.content ?? "";
    if (content) return content.length > 140 ? content.slice(0, 140) + "…" : content;
    if (message.attachments?.length) return "📎 " + message.attachments.map((a: any) => a.filename).join(", ");
    if (message.sticker_items?.length) return "🖼️ " + message.sticker_items[0].name;
    if (message.embeds?.length) return message.embeds[0].title ?? message.embeds[0].description ?? "";
    return "";
}

function subscribe(event: string, cb: (payload: any) => void) {
    FluxDispatcher.subscribe(event, cb);
    return () => FluxDispatcher.unsubscribe(event, cb);
}

// ───────────────────────────── host ─────────────────────────────

const DIALOG_SELECTOR = "#app-mount [role='dialog'], #app-mount [role='alertdialog'], #app-mount [role='menu']";

/**
 * Vencord's onceReady only resolves once a session opens, but the sign-in screen needs React and the stores before
 * that. Ready as soon as everything we render with is there (whichever comes first).
 */
const usable = () =>
    safe(
        () =>
            typeof React?.useState === "function" &&
            typeof createRoot === "function" &&
            typeof useStateFromStores === "function" &&
            typeof AuthenticationStore?.getId === "function",
        false
    );
const ready = Promise.race([
    onceReady,
    new Promise<void>(resolve => {
        const check = () => (usable() ? resolve() : setTimeout(check, 100));
        check();
    })
]);

const host: DeckHost = {
    ready,
    classicRoot: () => document.getElementById("app-mount"),
    findOverlayDialog() {
        const all = document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR);
        for (let i = all.length - 1; i >= 0; i--) {
            // Discord's UI is visibility:hidden under ours, so only the size tells whether a dialog is open
            const r = all[i].getBoundingClientRect();
            if (r.width > 1 && r.height > 1) return all[i];
        }
        return null;
    }
};

// ───────────────────────────── engine ─────────────────────────────

let lastTypingPing = 0;

export const discordEngine: DeckEngine = {
    useTopics(topics, getter, deps, isEqual) {
        const key = topics.join();
        let stores = storeCache.get(key);
        if (!stores) storeCache.set(key, (stores = storesFor(topics)));
        return useStateFromStores(stores, getter, deps, isEqual);
    },

    host,

    // ── session ──
    isLoggedIn: () => !!myId(),
    auth: discordAuth,
    logout() {
        safe(() => void AuthActions.logout(), undefined);
    },
    getCurrentUser() {
        const u = safe(() => UserStore.getCurrentUser(), undefined);
        return u ? toUser(u) : null;
    },
    getLocale: () => safe(() => LocaleStore.locale, navigator.language),

    // ── navigation ──
    getSelectedGuildId: () => safe(() => SelectedGuildStore.getGuildId(), null) ?? null,
    getSelectedChannelId: () => safe(() => SelectedChannelStore.getChannelId(), null) ?? null,

    openGuild(guildId) {
        const last = safe(() => SelectedChannelStore.getChannelId(guildId), undefined);
        const lastChannel = last ? channelById(last) : null;
        if (
            lastChannel &&
            lastChannel.guildId === guildId &&
            lastChannel.hasChat &&
            !voiceKinds.has(lastChannel.kind)
        ) {
            NavigationRouter.transitionToGuild(guildId, last);
            return;
        }
        const fallback = safe(() => GuildChannelStore.getDefaultChannel(guildId), null);
        NavigationRouter.transitionToGuild(guildId, fallback?.id);
    },

    openHome() {
        const last = safe(() => SelectedChannelStore.getChannelId(null), undefined);
        const channel = last ? channelById(last) : null;
        NavigationRouter.transitionTo(channel && !channel.guildId ? `/channels/@me/${last}` : "/channels/@me");
    },

    openChannel(channelId) {
        const channel = channelById(channelId);
        if (channel) NavigationRouter.transitionTo(`/channels/${channel.guildId ?? "@me"}/${channelId}`);
    },

    openServiceSettings() {
        safe(() => void SettingsRouter.openUserSettings(), undefined);
    },

    // ── servers & channels ──
    getGuildTree() {
        const folders = safe(() => SortedGuildStore.getGuildFolders(), []);
        const tree: DeckGuildEntry[] = [];
        for (const folder of folders) {
            const guilds = folder.guildIds.map(id => safe(() => GuildStore.getGuild(id), undefined)).filter(Boolean);
            if (!guilds.length) continue;
            if (folder.folderId == null || guilds.length === 1) {
                for (const g of guilds) tree.push({ type: "guild", guild: toGuild(g!) });
            } else {
                tree.push({
                    type: "folder",
                    id: String(folder.folderId),
                    name: folder.folderName ?? null,
                    color: folder.folderColor ? `#${folder.folderColor.toString(16).padStart(6, "0")}` : null,
                    guilds: guilds.map(g => toGuild(g!))
                });
            }
        }
        // folders are new objects every time: keep the previous tree when nothing really changed
        return stable(treeCache, "tree", tree, sameTree);
    },

    getGuildOrder: () => safe(() => SortedGuildStore.getFlattenedGuildIds(), []),

    getGuild(guildId) {
        const g = safe(() => GuildStore.getGuild(guildId), undefined);
        return g ? toGuild(g) : null;
    },

    getChannel: channelById,

    getChannelSections(guildId) {
        const all: any = safe(() => GuildChannelStore.getChannels(guildId), null);
        if (!all) return [];

        const categories: DeckChannel[] = (all[4] ?? [])
            .map((c: any) => c.channel)
            .filter((c: Channel) => c.id !== "null")
            .map(toChannel);
        const listed: DeckChannel[] = [...(all.SELECTABLE ?? []), ...(all.VOCAL ?? [])].map((c: any) =>
            toChannel(c.channel)
        );

        const byParent = new Map<string | null, DeckChannel[]>();
        for (const c of listed) {
            const list = byParent.get(c.parentId) ?? [];
            list.push(c);
            byParent.set(c.parentId, list);
        }

        const sort = (list: DeckChannel[]) =>
            list.sort(
                (a, b) => Number(voiceKinds.has(a.kind)) - Number(voiceKinds.has(b.kind)) || a.position - b.position
            );

        const sections: ChannelSection[] = [];
        const orphans = byParent.get(null);
        if (orphans?.length) sections.push({ category: null, channels: sort(orphans) });
        for (const category of categories.sort((a, b) => a.position - b.position)) {
            const channels = byParent.get(category.id);
            if (channels?.length) sections.push({ category, channels: sort(channels) });
        }

        return stable(
            sectionCache,
            guildId,
            sections,
            (a, b) =>
                a.length === b.length &&
                a.every((s, i) => s.category === b[i].category && sameArray(s.channels, b[i].channels))
        );
    },

    getPrivateChannels() {
        const list = safe(() => PrivateChannelSortStore.getPrivateChannelIds(), [])
            .map(channelById)
            .filter((c): c is DeckChannel => !!c && c.hasChat);
        return stable(dmCache, "dms", list, sameArray);
    },

    isChannelMuted(channelId) {
        const c = channelById(channelId);
        return !!c && safe(() => UserGuildSettingsStore.isChannelMuted(c.guildId, channelId), false);
    },

    getChannelUnread: (channelId): UnreadState => ({
        unread: safe(() => ReadStateStore.hasUnread(channelId), false),
        mentions: safe(() => ReadStateStore.getMentionCount(channelId), 0)
    }),

    getGuildUnread: (guildId): UnreadState => ({
        unread: safe(() => !!GuildReadStateStore.hasUnread(guildId), false),
        mentions: safe(() => GuildReadStateStore.getMentionCount(guildId) as number, 0)
    }),

    getDMMentionCount: () =>
        safe(() => PrivateChannelSortStore.getPrivateChannelIds(), []).reduce(
            (n, id) => n + safe(() => ReadStateStore.getMentionCount(id), 0),
            0
        ),

    getUserStatus: userId => safe(() => PresenceStore.getStatus(userId) as UserStatus, null),

    // ── messages ──
    getMessages(channelId) {
        const array = getRawMessages(channelId)?._array as Message[] | undefined;
        if (!array) return [];
        let converted = messageArrays.get(array);
        if (!converted) messageArrays.set(array, (converted = array.map(toMessage)));
        return converted;
    },

    getMessage(channelId, messageId) {
        const m = safe(() => MessageStore.getMessage(channelId, messageId), undefined);
        return m ? toMessage(m) : null;
    },

    getMessageListState(channelId) {
        const store = getRawMessages(channelId);
        return {
            ready: store?.ready ?? false,
            hasMoreBefore: store?.hasMoreBefore ?? false,
            loadingMore: store?.loadingMore ?? false
        };
    },

    ensureMessages(channelId) {
        const store = getRawMessages(channelId);
        if (store?.ready || store?.loadingMore) return;
        safe(() => MessageActions.fetchMessages({ channelId, limit: 50 }), undefined);
    },

    loadOlderMessages(channelId) {
        const store = getRawMessages(channelId);
        const oldest = store?._array?.[0];
        if (!store?.hasMoreBefore || store.loadingMore || !oldest) return false;
        safe(() => MessageActions.fetchMessages({ channelId, limit: 50, before: oldest.id }), undefined);
        return true;
    },

    async sendMessage(channelId, content, replyToId) {
        const channel = channelById(channelId);
        await vcSendMessage(
            channelId,
            { content },
            true,
            replyToId
                ? {
                      messageReference: {
                          channel_id: channelId,
                          message_id: replyToId,
                          guild_id: channel?.guildId ?? undefined
                      } as any,
                      allowedMentions: { parse: ["users", "roles", "everyone"], replied_user: true }
                  }
                : undefined
        );
    },

    async toggleReaction(channelId, messageId, emoji) {
        const message = discordEngine.getMessage(channelId, messageId);
        const mine = message?.reactions.some(r => r.key === emoji && r.me);
        const url = `/channels/${channelId}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}/@me`;
        try {
            if (mine) await RestAPI.del({ url });
            else await RestAPI.put({ url });
            return true;
        } catch {
            return false;
        }
    },

    notifyTyping(channelId) {
        // Discord throttles too; this just avoids a dispatch per keystroke
        const now = Date.now();
        if (now - lastTypingPing < 8000) return;
        lastTypingPing = now;
        safe(() => TypingActions.startTyping(channelId), undefined);
    },

    getTypingUsers(channelId) {
        const me = myId();
        const typing = safe(() => TypingStore.getTypingUsers(channelId), {} as Record<string, number>);
        const users = Object.keys(typing)
            .filter(id => id !== me)
            .map(userById)
            .filter((u): u is DeckUser => !!u);
        return stable(typingCache, channelId, users, sameArray);
    },

    renderMarkdown: (content, channelId, messageId) =>
        safe(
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
        ),

    // ── voice ──
    getSelfVoice: () => ({
        channelId: safe(() => SelectedChannelStore.getVoiceChannelId(), undefined) ?? null,
        muted: safe(() => MediaEngineStore.isSelfMute(), false),
        deafened: safe(() => MediaEngineStore.isSelfDeaf(), false),
        streaming: safe(() => !!ApplicationStreamingStore.getCurrentUserActiveStream(), false)
    }),

    getVoiceParticipants(channelId) {
        const states = safe(() => VoiceStateStore.getVoiceStatesForChannel(channelId), {});
        return Object.values(states).flatMap(s => {
            const user = userById(s.userId);
            if (!user) return [];
            return [{ user, muted: s.selfMute || s.mute, deafened: s.selfDeaf || s.deaf, streaming: !!s.selfStream }];
        });
    },

    isSpeaking: userId => safe(() => !!SpeakingStore.isSpeaking(userId), false),
    joinVoice: channelId => safe(() => VoiceChannelActions.selectVoiceChannel(channelId), undefined),
    leaveVoice: () => safe(() => VoiceChannelActions.disconnect(), undefined),
    toggleMute: () => safe(() => VoiceActions.toggleSelfMute(), undefined),
    toggleDeafen: () => safe(() => VoiceActions.toggleSelfDeaf(), undefined),
    async startScreenShare() {
        const channelId = safe(() => SelectedChannelStore.getVoiceChannelId(), null);
        if (!channelId) return false;
        const guildId = safe(() => ChannelStore.getChannel(channelId)?.guild_id, null) ?? null;
        const quality = safe(() => StreamingSettingsStore.getState(), null);
        const sound = quality?.soundshareEnabled ?? true;

        // Like Discord's web Go Live: first a desktop source from the browser (getDisplayMedia, which lands in our
        // capture handler: on gamescope, the screen through the portal), then the stream using that source's id.
        let sourceId: string;
        try {
            // Vencord's typings describe the desktop client's signature; the web engine's is (constraints, audio) → id
            const mediaEngine: any = MediaEngineStore.getMediaEngine();
            sourceId = await mediaEngine.getDesktopSource({}, sound);
        } catch (e) {
            console.warn("[gamepad UI] screen share: no source", e);
            return false;
        }

        safe(
            () =>
                startStream(guildId, channelId, {
                    pid: null,
                    sourceId,
                    sourceName: null,
                    audioSourceId: null,
                    sound,
                    previewDisabled: false
                }),
            undefined
        );
        return true;
    },
    stopScreenShare() {
        const stream = safe(() => ApplicationStreamingStore.getCurrentUserActiveStream(), null);
        if (!stream) return;
        const key =
            stream.streamType === "guild"
                ? `guild:${stream.guildId}:${stream.channelId}:${stream.ownerId}`
                : `call:${stream.channelId}:${stream.ownerId}`;
        safe(() => stopStream(key), undefined);
    },

    // ── events ──
    onNotification(cb) {
        return subscribe("MESSAGE_CREATE", ({ message, channelId, optimistic }) => {
            if (optimistic) return;
            const channel = safe(() => ChannelStore.getChannel(channelId), undefined);
            if (!channel || !shouldNotify(message, channel)) return;

            const author = safe(() => UserStore.getUser(message.author.id), undefined) ?? message.author;
            const name = displayName(author, channel.guild_id);
            const deckChannel = toChannel(channel);
            const guild = channel.guild_id ? safe(() => GuildStore.getGuild(channel.guild_id), undefined) : undefined;
            const isDM = deckChannel.kind === "dm" || deckChannel.kind === "group";

            const notification: DeckNotification = {
                channelId,
                kind: isDM ? "dm" : "mention",
                title:
                    deckChannel.kind === "dm"
                        ? name
                        : `${name} · ${guild ? `${guild.name} › ` : ""}${isDM ? "" : "#"}${deckChannel.name}`,
                body: summarize(message),
                iconUrl: safe(() => toUser(author).avatarUrl(64), undefined)
            };
            cb(notification);
        });
    },

    onSessionChange(cb) {
        const offOpen = subscribe("CONNECTION_OPEN", () => cb(true));
        const offLogout = subscribe("LOGOUT", () => cb(false));
        return () => {
            offOpen();
            offLogout();
        };
    }
};

function sameTree(a: DeckGuildEntry[], b: DeckGuildEntry[]) {
    return (
        a.length === b.length &&
        a.every((x, i) => {
            const y = b[i];
            if (x.type === "guild") return y.type === "guild" && x.guild === y.guild;
            if (y.type !== "folder") return false;
            return x.id === y.id && x.name === y.name && x.color === y.color && sameArray(x.guilds, y.guilds);
        })
    );
}

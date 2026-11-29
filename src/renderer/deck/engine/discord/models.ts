/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Discord objects → gamepad UI models.
 *
 * Discord's records are immutable (an edit produces a new record), so converted models are cached per record in
 * WeakMaps: converting is free for unchanged data and identities stay stable for React.
 *
 * If Discord renames or reshapes a field, this is the file to fix.
 */

import type { Channel, Guild, Message, User } from "@vencord/discord-types";
import { ChannelStore, GuildMemberStore, IconUtils, UserStore } from "@vencord/types/webpack/common";

import type {
    ChannelKind,
    DeckAttachment,
    DeckChannel,
    DeckEmbed,
    DeckGuild,
    DeckMessage,
    DeckReaction,
    DeckSticker,
    DeckUser
} from "../types";

export function safe<T>(fn: () => T, fallback: T): T {
    try {
        return fn();
    } catch {
        return fallback;
    }
}

function cached<K extends object, V>(convert: (k: K) => V) {
    const cache = new WeakMap<K, V>();
    return (key: K): V => {
        let value = cache.get(key);
        if (value === undefined) {
            value = convert(key);
            cache.set(key, value);
        }
        return value;
    };
}

// ───────────────────────────── users ─────────────────────────────

export const toUser = cached((u: User): DeckUser => {
    const raw = u as any;
    return {
        id: u.id,
        name: raw.globalName || u.username,
        username: u.username,
        bot: !!u.bot,
        avatarUrl: (size = 80) => safe(() => IconUtils.getUserAvatarURL(u, false, size), "")
    };
});

export function userById(id: string): DeckUser | null {
    const u = safe(() => UserStore.getUser(id), undefined);
    return u ? toUser(u) : null;
}

export function displayName(user: User, guildId: string | null | undefined) {
    const nick = guildId ? safe(() => GuildMemberStore.getNick(guildId, user.id), null) : null;
    return nick || (user as any).globalName || user.username;
}

// ───────────────────────────── guilds ─────────────────────────────

export function acronym(name: string) {
    return name
        .replace(/'s /g, " ")
        .replace(/\w+/g, w => w[0])
        .replace(/\s/g, "")
        .slice(0, 4);
}

export const toGuild = cached((g: Guild): DeckGuild => ({
    id: g.id,
    name: g.name,
    acronym: acronym(g.name),
    iconUrl: (size = 96) =>
        g.icon
            ? safe(() => IconUtils.getGuildIconURL({ id: g.id, icon: g.icon ?? undefined, size }), undefined)
            : undefined
}));

// ───────────────────────────── channels ─────────────────────────────

const KIND_BY_TYPE: Record<number, ChannelKind> = {
    0: "text",
    1: "dm",
    2: "voice",
    3: "group",
    4: "category",
    5: "announcement",
    10: "thread",
    11: "thread",
    12: "thread",
    13: "stage",
    15: "forum",
    16: "media"
};

const CHAT_KINDS = new Set<ChannelKind>(["text", "announcement", "thread", "dm", "group", "voice", "stage"]);

export const toChannel = cached((c: Channel): DeckChannel => {
    const kind = KIND_BY_TYPE[c.type as number] ?? "other";
    const recipientIds: string[] = (c as any).recipients ?? [];
    const recipientRecord =
        kind === "dm" && recipientIds[0] ? safe(() => UserStore.getUser(recipientIds[0]), undefined) : undefined;
    const recipient = recipientRecord ? toUser(recipientRecord) : null;

    let { name } = c;
    if (!name && (kind === "dm" || kind === "group")) {
        name =
            recipientIds
                .map(id => safe(() => UserStore.getUser(id), undefined))
                .filter(Boolean)
                .map(u => (u as any).globalName || u!.username)
                .join(", ") || "?";
    }

    return {
        id: c.id,
        guildId: c.guild_id ?? null,
        kind,
        name: name ?? "?",
        topic: (c as any).topic || null,
        parentId: c.parent_id ?? null,
        position: c.position ?? 0,
        hasChat: CHAT_KINDS.has(kind),
        recipient,
        iconUrl: (size = 80) => {
            if (recipient) return recipient.avatarUrl(size);
            if (!c.icon) return undefined;
            return safe(() => IconUtils.getChannelIconURL({ id: c.id, icon: c.icon ?? undefined, size }), undefined);
        }
    };
});

export function channelById(id: string): DeckChannel | null {
    const c = safe(() => ChannelStore.getChannel(id), undefined);
    return c ? toChannel(c) : null;
}

// ───────────────────────────── messages ─────────────────────────────

// Discord message types rendered as a compact system line
const SYSTEM_ICONS: Record<number, string> = {
    1: "➕",
    2: "➖",
    3: "📞",
    4: "✏️",
    5: "🖼️",
    6: "📌",
    7: "👋",
    8: "🚀",
    9: "🚀",
    10: "🚀",
    11: "🚀"
};

const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif)(\?|$)/i;

function withSize(url: string, width: number, height: number) {
    return `${url}${url.includes("?") ? "&" : "?"}width=${Math.round(width)}&height=${Math.round(height)}`;
}

function toAttachment(a: any): DeckAttachment {
    const type: string = a.content_type ?? "";
    const kind =
        type.startsWith("image/") || IMAGE_RE.test(a.filename) ? "image" : type.startsWith("video/") ? "video" : "file";
    const proxy: string = a.proxy_url ?? a.url;
    return {
        id: a.id,
        name: a.filename,
        kind,
        url: a.url,
        width: a.width ?? undefined,
        height: a.height ?? undefined,
        spoiler: !!a.spoiler || a.filename?.startsWith("SPOILER_"),
        previewUrl: (w, h) => (kind === "image" ? withSize(proxy, w, h) : proxy)
    };
}

function cssColor(color: unknown) {
    if (typeof color === "string") return color;
    if (typeof color === "number") return `#${color.toString(16).padStart(6, "0")}`;
    return undefined;
}

function toEmbed(e: any): DeckEmbed | null {
    const image = e.image ?? e.thumbnail;
    const videoUrl = e.video?.proxyURL ?? e.video?.proxy_url;
    if (e.type === "gifv" || e.type === "image" || (e.type === "video" && !e.rawTitle)) {
        const src = image?.proxyURL ?? image?.proxy_url ?? image?.url;
        if (!src && !videoUrl) return null;
        return {
            kind: videoUrl ? "video" : "image",
            imageUrl: src,
            imageFullUrl: image?.url ?? src,
            videoUrl
        };
    }
    const title = e.rawTitle ?? e.title;
    const description = e.rawDescription ?? e.description;
    const imageUrl = image?.proxyURL ?? image?.proxy_url ?? image?.url;
    if (!title && !description && !imageUrl) return null;
    return {
        kind: "rich",
        title,
        description,
        authorName: e.author?.name,
        color: cssColor(e.color),
        imageUrl,
        imageFullUrl: image?.url ?? imageUrl
    };
}

function toReaction(r: any): DeckReaction {
    const { emoji } = r;
    return {
        key: emoji.id ? `${emoji.name}:${emoji.id}` : emoji.name,
        name: emoji.name,
        imageUrl: emoji.id
            ? `https://cdn.discordapp.com/emojis/${emoji.id}.${emoji.animated ? "gif" : "webp"}?size=48`
            : undefined,
        count: r.count ?? 0,
        me: !!r.me
    };
}

function toSticker(s: any): DeckSticker {
    return { id: s.id, name: s.name, url: `https://media.discordapp.net/stickers/${s.id}.webp?size=160` };
}

export function createMessageConverter(getMyId: () => string | undefined, getMyRoles: (guildId: string) => string[]) {
    return cached((m: Message): DeckMessage => {
        const raw = m as any;
        const channel = safe(() => ChannelStore.getChannel(m.channel_id), undefined);
        const guildId = channel?.guild_id ?? null;
        const me = getMyId();

        const mentionsMe =
            raw.mentioned ??
            (!!me &&
                ((raw.mentions ?? []).some((u: any) => (typeof u === "string" ? u : u.id) === me) ||
                    !!raw.mentionEveryone ||
                    (guildId != null &&
                        (raw.mentionRoles ?? []).some((r: string) => getMyRoles(guildId).includes(r)))));

        return {
            id: m.id,
            channelId: m.channel_id,
            author: toUser(m.author),
            authorName: displayName(m.author, guildId),
            content: m.content ?? "",
            timestamp: +new Date(raw.timestamp),
            edited: !!raw.editedTimestamp,
            systemIcon: SYSTEM_ICONS[m.type as number] ?? null,
            replyToId: raw.messageReference?.message_id ?? null,
            attachments: (raw.attachments ?? []).map(toAttachment),
            embeds: (raw.embeds ?? []).map(toEmbed).filter(Boolean) as DeckEmbed[],
            stickers: (raw.stickerItems ?? raw.sticker_items ?? []).map(toSticker),
            reactions: (raw.reactions ?? []).map(toReaction),
            state: raw.state === "SENDING" ? "sending" : raw.state === "SEND_FAILED" ? "failed" : "sent",
            mentionsMe: !!mentionsMe
        };
    });
}

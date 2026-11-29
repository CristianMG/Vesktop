/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * The gamepad UI's own data model.
 *
 * The UI only ever sees these shapes, never Discord's objects. When Discord renames a field, the engine's conversion
 * code changes and these stay the same. Keep them plain data (plus small URL builders), shaped for what the UI shows
 * rather than for how Discord stores it.
 */

export type UserStatus = "online" | "idle" | "dnd" | "offline" | "streaming";

export interface DeckUser {
    id: string;
    /** global display name, falling back to the username */
    name: string;
    username: string;
    bot: boolean;
    avatarUrl(size?: number): string;
}

export interface DeckGuild {
    id: string;
    name: string;
    /** short text shown when there is no icon */
    acronym: string;
    iconUrl(size?: number): string | undefined;
}

export type DeckGuildEntry =
    | { type: "guild"; guild: DeckGuild }
    | { type: "folder"; id: string; name: string | null; color: string | null; guilds: DeckGuild[] };

export type ChannelKind =
    | "text"
    | "announcement"
    | "voice"
    | "stage"
    | "forum"
    | "media"
    | "thread"
    | "dm"
    | "group"
    | "category"
    | "other";

export interface DeckChannel {
    id: string;
    guildId: string | null;
    kind: ChannelKind;
    /** resolved for DMs too (recipient names) */
    name: string;
    topic: string | null;
    parentId: string | null;
    position: number;
    /** has a message list the UI can show (text channels, DMs, threads, text-in-voice) */
    hasChat: boolean;
    /** the other person of a 1:1 DM */
    recipient: DeckUser | null;
    iconUrl(size?: number): string | undefined;
}

export interface ChannelSection {
    category: DeckChannel | null;
    channels: DeckChannel[];
}

export interface UnreadState {
    unread: boolean;
    mentions: number;
}

export interface DeckAttachment {
    id: string;
    name: string;
    kind: "image" | "video" | "file";
    /** full size, for the viewer */
    url: string;
    width?: number;
    height?: number;
    spoiler: boolean;
    /** a resized version suitable for the chat */
    previewUrl(width: number, height: number): string;
}

export interface DeckEmbed {
    kind: "rich" | "image" | "video";
    title?: string;
    description?: string;
    authorName?: string;
    /** css color */
    color?: string;
    imageUrl?: string;
    /** full size image for the viewer */
    imageFullUrl?: string;
    videoUrl?: string;
}

export interface DeckReaction {
    /** stable key, also what toggleReaction expects */
    key: string;
    /** unicode emoji or custom emoji name */
    name: string;
    imageUrl?: string;
    count: number;
    me: boolean;
}

export interface DeckSticker {
    id: string;
    name: string;
    url: string;
}

export interface DeckMessage {
    id: string;
    channelId: string;
    author: DeckUser;
    /** display name in the context of the channel (nickname in servers) */
    authorName: string;
    content: string;
    timestamp: number;
    edited: boolean;
    /** joins, pins, boosts… are rendered as a compact line with this icon */
    systemIcon: string | null;
    replyToId: string | null;
    attachments: DeckAttachment[];
    embeds: DeckEmbed[];
    stickers: DeckSticker[];
    reactions: DeckReaction[];
    state: "sent" | "sending" | "failed";
    mentionsMe: boolean;
}

export interface MessageListState {
    ready: boolean;
    hasMoreBefore: boolean;
    loadingMore: boolean;
}

export interface DeckVoiceParticipant {
    user: DeckUser;
    muted: boolean;
    deafened: boolean;
    streaming: boolean;
}

export interface SelfVoiceState {
    channelId: string | null;
    muted: boolean;
    deafened: boolean;
    /** sharing the screen to the voice channel */
    streaming: boolean;
}

/** An incoming message the engine decided is worth a notification (DM, mention…), following the service's rules */
export interface DeckNotification {
    channelId: string;
    title: string;
    body: string;
    iconUrl?: string;
    kind: "dm" | "mention";
}

/**
 * What the UI subscribes to. Engines map these to their own change events; hooks re-render when one of their topics
 * changes. Coarse on purpose: hooks compare their results, so extra notifications are cheap.
 */
export type Topic =
    | "session"
    | "guilds"
    | "channels"
    | "selection"
    | "messages"
    | "unread"
    | "typing"
    | "voice"
    | "speaking"
    | "media"
    | "presence";

// ───────────────────────────── sign in ─────────────────────────────

/** Where signing in stands, while there is no session */
export interface DeckAuthState {
    /** a session exists and is connecting: show a loading screen, not the sign-in */
    connecting: boolean;
    /** QR code to scan with the service's phone app, as SVG markup. null while it is generated */
    qrSvg: string | null;
    /** someone scanned the QR and has to confirm on their phone */
    qrScanned: { avatarUrl: string | null; detail: string } | null;
    /** "code": the account has two-factor authentication and asks for a code */
    step: "credentials" | "code";
    /** a sign-in request is running */
    busy: boolean;
    /** last error, in the service's words */
    error: string | null;
}

export interface DeckAuth {
    /** cheap; returns the same object while nothing changed */
    getState(): DeckAuthState;
    subscribe(cb: () => void): () => void;
    /** false if the service's sign-in can't be reached right now (an unexpected screen): offer the classic UI */
    submitPassword(login: string, password: string): boolean;
    submitCode(code: string): boolean;
    /** abandon the current attempt (e.g. leave the code step) */
    reset(): void;
}

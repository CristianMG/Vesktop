/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { ReactNode } from "react";

import type {
    ChannelSection,
    DeckAuth,
    DeckChannel,
    DeckGuild,
    DeckGuildEntry,
    DeckMessage,
    DeckNotification,
    DeckUser,
    DeckVoiceParticipant,
    MessageListState,
    SelfVoiceState,
    Topic,
    UnreadState,
    UserStatus
} from "./types";

/**
 * Everything the gamepad UI needs from a chat service.
 *
 * `engine/discord` implements it on top of Discord's web client, `scripts/deckPreview` with fake data. Getters must be
 * cheap and return the same object for unchanged data (hooks compare results by identity), so implementations cache.
 */
export interface DeckEngine {
    // ── reactivity ──
    /**
     * React hook: re-render when one of `topics` changes and `getter()` returns something not `isEqual` to before.
     * Implemented by the engine because only it knows how to listen to its data.
     */
    useTopics<T>(topics: Topic[], getter: () => T, deps: unknown[], isEqual?: (a: T, b: T) => boolean): T;

    // ── host: the service's own UI we run on top of ──
    host: DeckHost;

    // ── session ──
    isLoggedIn(): boolean;
    /** signing in, used while there is no session */
    auth: DeckAuth;
    /** ends the session; the UI then shows the sign-in screen */
    logout(): void;
    getCurrentUser(): DeckUser | null;
    getLocale(): string;

    // ── navigation (the service's own router, so it loads and acks what we show) ──
    getSelectedGuildId(): string | null;
    getSelectedChannelId(): string | null;
    openGuild(guildId: string): void;
    openHome(): void;
    openChannel(channelId: string): void;
    /** opens the service's settings in its own UI */
    openServiceSettings(): void;

    // ── servers & channels ──
    getGuildTree(): DeckGuildEntry[];
    /** guilds in rail order, for next/previous */
    getGuildOrder(): string[];
    getGuild(guildId: string): DeckGuild | null;
    getChannel(channelId: string): DeckChannel | null;
    getChannelSections(guildId: string): ChannelSection[];
    getPrivateChannels(): DeckChannel[];
    isChannelMuted(channelId: string): boolean;
    getChannelUnread(channelId: string): UnreadState;
    getGuildUnread(guildId: string): UnreadState;
    getDMMentionCount(): number;
    getUserStatus(userId: string): UserStatus | null;

    // ── messages ──
    getMessages(channelId: string): DeckMessage[];
    getMessage(channelId: string, messageId: string): DeckMessage | null;
    getMessageListState(channelId: string): MessageListState;
    /** fetch the latest messages if the channel was never loaded */
    ensureMessages(channelId: string): void;
    /** returns false when there is nothing older or a load is running */
    loadOlderMessages(channelId: string): boolean;
    sendMessage(channelId: string, content: string, replyToId?: string | null): Promise<void>;
    toggleReaction(channelId: string, messageId: string, emoji: string): Promise<boolean>;
    notifyTyping(channelId: string): void;
    getTypingUsers(channelId: string): DeckUser[];
    /** rich text rendering of the service's markup (mentions, emoji, spoilers, code…) */
    renderMarkdown(content: string, channelId: string, messageId?: string): ReactNode;

    // ── voice ──
    getSelfVoice(): SelfVoiceState;
    getVoiceParticipants(channelId: string): DeckVoiceParticipant[];
    isSpeaking(userId: string): boolean;
    joinVoice(channelId: string): void;
    leaveVoice(): void;
    toggleMute(): void;
    toggleDeafen(): void;
    /** share the screen to the voice channel you're in (the platform decides what is captured) */
    /** resolves false when nothing could be captured (no source, or the user cancelled) */
    startScreenShare(): Promise<boolean>;
    stopScreenShare(): void;

    // ── events ──
    onNotification(cb: (n: DeckNotification) => void): () => void;
    onSessionChange(cb: (loggedIn: boolean) => void): () => void;
}

/** The service's own interface, which we hide and fall back to */
export interface DeckHost {
    /** resolves once the engine is usable (stores loaded, React available) */
    ready: Promise<void>;
    /** root element of the service's UI. Hidden while ours is shown */
    classicRoot(): HTMLElement | null;
    /** a dialog/menu the service opened that must be shown (and driven) on top of our UI */
    findOverlayDialog(): HTMLElement | null;
}

let current: DeckEngine | null = null;

export function setEngine(engine: DeckEngine) {
    current = engine;
}

/** The active engine. A proxy so modules can import it before the engine is chosen */
export const engine: DeckEngine = new Proxy({} as DeckEngine, {
    get(_, key) {
        if (!current) throw new Error("Gamepad UI: no engine set");
        return current[key as keyof DeckEngine];
    }
});

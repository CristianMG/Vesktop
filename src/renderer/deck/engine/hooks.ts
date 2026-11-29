/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * The UI's only window into data. Each hook declares what it depends on and how to compare results, so components
 * re-render only when what they show changed.
 */

import { engine } from "./engine";
import type { UnreadState } from "./types";

export function shallowArray<T>(a: readonly T[], b: readonly T[]) {
    return a === b || (a.length === b.length && a.every((v, i) => v === b[i]));
}

export function shallowObject<T extends object>(a: T, b: T) {
    if (a === b) return true;
    const ka = Object.keys(a) as (keyof T)[];
    return ka.length === Object.keys(b).length && ka.every(k => a[k] === b[k]);
}

const sameUnread = (a: UnreadState, b: UnreadState) => a.unread === b.unread && a.mentions === b.mentions;

// ── session & selection ──

export const useCurrentUser = () => engine.useTopics(["session"], () => engine.getCurrentUser(), []);
export const useSelectedGuildId = () => engine.useTopics(["selection"], () => engine.getSelectedGuildId(), []);
export const useSelectedChannelId = () => engine.useTopics(["selection"], () => engine.getSelectedChannelId(), []);

// ── servers & channels ──

export const useGuildTree = () => engine.useTopics(["guilds"], () => engine.getGuildTree(), [], shallowArray);

export const useGuild = (guildId: string | null) =>
    engine.useTopics(["guilds"], () => (guildId ? engine.getGuild(guildId) : null), [guildId]);

export const useChannel = (channelId: string | null) =>
    engine.useTopics(["channels"], () => (channelId ? engine.getChannel(channelId) : null), [channelId]);

export const useChannelSections = (guildId: string) =>
    engine.useTopics(
        ["channels", "guilds"],
        () => engine.getChannelSections(guildId),
        [guildId],
        (a, b) =>
            a.length === b.length &&
            a.every((s, i) => s.category === b[i].category && shallowArray(s.channels, b[i].channels))
    );

export const usePrivateChannels = () =>
    engine.useTopics(["channels"], () => engine.getPrivateChannels(), [], shallowArray);

export const useChannelUnread = (channelId: string) =>
    engine.useTopics(["unread"], () => engine.getChannelUnread(channelId), [channelId], sameUnread);

export const useGuildUnread = (guildId: string) =>
    engine.useTopics(["unread"], () => engine.getGuildUnread(guildId), [guildId], sameUnread);

export const useDMMentionCount = () => engine.useTopics(["unread", "channels"], () => engine.getDMMentionCount(), []);

export const useChannelMuted = (channelId: string) =>
    engine.useTopics(["channels"], () => engine.isChannelMuted(channelId), [channelId]);

export const useUserStatus = (userId: string | null | undefined) =>
    engine.useTopics(["presence"], () => (userId ? engine.getUserStatus(userId) : null), [userId]);

// ── messages ──

export const useMessages = (channelId: string) =>
    engine.useTopics(["messages"], () => engine.getMessages(channelId), [channelId], shallowArray);

export const useMessage = (channelId: string, messageId: string | null) =>
    engine.useTopics(["messages"], () => (messageId ? engine.getMessage(channelId, messageId) : null), [
        channelId,
        messageId
    ]);

export const useMessageListState = (channelId: string) =>
    engine.useTopics(["messages"], () => engine.getMessageListState(channelId), [channelId], shallowObject);

export const useTypingUsers = (channelId: string) =>
    engine.useTopics(["typing"], () => engine.getTypingUsers(channelId), [channelId], shallowArray);

// ── voice ──

export const useSelfVoice = () => engine.useTopics(["voice", "media"], () => engine.getSelfVoice(), [], shallowObject);

export const useVoiceParticipants = (channelId: string | null) =>
    engine.useTopics(
        ["voice"],
        () => (channelId ? engine.getVoiceParticipants(channelId) : []),
        [channelId],
        (a, b) =>
            a.length === b.length &&
            a.every((p, i) => {
                const q = b[i];
                return (
                    p.user === q.user && p.muted === q.muted && p.deafened === q.deafened && p.streaming === q.streaming
                );
            })
    );

export const useSpeaking = (userId: string) =>
    engine.useTopics(["speaking"], () => engine.isSpeaking(userId), [userId]);

/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * In-app notifications.
 *
 * SteamOS Game Mode has no desktop notification server that shows libnotify / Electron notifications, so Discord's
 * own notifications are invisible there. We show our own toasts instead, deciding with the same signals Discord uses
 * (mentions, DMs, mute settings). They are only visible while Vesktop is the focused app: Steam offers no API for a
 * non-Steam app to post into its notification tray or overlay.
 */

import { t } from "../i18n";
import { Gamepad } from "../input/gamepad";
import { deckSettingsStore, pushToast, ui } from "../state";
import {
    avatarUrl,
    ChannelTypes,
    getChannelName,
    getCurrentUser,
    getDisplayName,
    isChannelMuted,
    isDM,
    isGuildMuted,
    Stores,
    subscribe
} from "./discord";

function shouldNotify(message: any, channelId: string) {
    const me = getCurrentUser();
    if (!me || message.author?.id === me.id) return false;
    if (message.state === "SENDING" || message.optimistic) return false;

    const channel = Stores.ChannelStore.getChannel(channelId);
    if (!channel) return false;

    // already looking at it
    if (ui.get().active && Stores.SelectedChannelStore.getChannelId() === channelId && document.hasFocus())
        return false;

    if (Stores.RelationshipStore.isBlocked?.(message.author.id)) return false;

    if (isDM(channel)) return !isChannelMuted(channel);

    const mentioned =
        message.mentions?.some((u: any) => u.id === me.id) ||
        (message.mention_everyone && !isGuildSuppressingEveryone(channel.guild_id)) ||
        mentionsMyRole(message, channel.guild_id, me.id);

    if (!mentioned) return false;
    // muted channels and servers still notify on direct mentions in Discord, unless @everyone
    if (
        (isChannelMuted(channel) || isGuildMuted(channel.guild_id)) &&
        !message.mentions?.some((u: any) => u.id === me.id)
    )
        return false;
    return true;
}

function isGuildSuppressingEveryone(guildId: string) {
    try {
        return !!Stores.UserGuildSettingsStore.isSuppressEveryoneEnabled(guildId);
    } catch {
        return false;
    }
}

function mentionsMyRole(message: any, guildId: string, myId: string) {
    if (!message.mention_roles?.length) return false;
    try {
        const member = Vencord.Webpack.Common.GuildMemberStore.getMember(guildId, myId);
        return member?.roles?.some((r: string) => message.mention_roles.includes(r)) ?? false;
    } catch {
        return false;
    }
}

function summarize(message: any) {
    const content: string = message.content ?? "";
    if (content) return content.length > 140 ? content.slice(0, 140) + "…" : content;
    if (message.attachments?.length) return "📎 " + message.attachments.map((a: any) => a.filename).join(", ");
    if (message.sticker_items?.length) return "🖼️ " + message.sticker_items[0].name;
    if (message.embeds?.length) return message.embeds[0].title ?? message.embeds[0].description ?? "";
    return "";
}

export function startNotifications() {
    return subscribe("MESSAGE_CREATE", ({ message, channelId, optimistic }) => {
        if (optimistic || !deckSettingsStore.get().toasts || !ui.get().active) return;
        if (!shouldNotify(message, channelId)) return;

        const channel = Stores.ChannelStore.getChannel(channelId);
        const author = Stores.UserStore.getUser(message.author.id) ?? message.author;
        const name = getDisplayName(author, channel.guild_id);
        const guild = channel.guild_id ? Stores.GuildStore.getGuild(channel.guild_id) : null;

        const dm = channel.type === ChannelTypes.DM;
        pushToast({
            title: dm ? name : `${name} · ${guild ? `${guild.name} › ` : ""}#${getChannelName(channel)}`,
            body: summarize(message) || t("newMessage"),
            icon: avatarUrl(author, 64),
            channelId,
            accent: isDM(channel) ? "dm" : "mention"
        });

        if (deckSettingsStore.get().haptics) Gamepad.rumble("notify");
    });
}

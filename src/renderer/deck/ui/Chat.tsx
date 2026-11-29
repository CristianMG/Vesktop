/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React, useEffect, useLayoutEffect, useRef, useState, useStateFromStores } from "@vencord/types/webpack/common";

import {
    Channel,
    ChannelTypes,
    ensureMessages,
    getChannelMessageState,
    getChannelName,
    getMessages,
    getTypingUsers,
    getDisplayName,
    hasChat,
    loadOlderMessages,
    Message,
    Stores,
    toggleReaction
} from "../engine/discord";
import { t } from "../i18n";
import { focusElement, forgetZone } from "../input/focus";
import { ui } from "../state";
import { Composer, ComposerHandle } from "./Composer";
import { Focusable, useDeckActions } from "./Focusable";
import { ChannelIcon } from "./icons";
import { Layer } from "./Layer";
import { DeckMessage } from "./Message";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🎉", "👀"];
const GROUP_WINDOW = 7 * 60 * 1000;

export interface ChatHandle {
    focusComposer: (openKeyboard: boolean) => void;
    scrollPage: (dir: 1 | -1) => void;
    scrollBy: (px: number) => void;
}

function shouldGroup(prev: Message | undefined, cur: Message) {
    if (!prev) return false;
    if (prev.author.id !== cur.author.id) return false;
    if ((cur.type as number) !== 0 && (cur.type as number) !== 19) return false;
    return new Date(cur.timestamp as any).getTime() - new Date(prev.timestamp as any).getTime() < GROUP_WINDOW;
}

function MessageMenu({
    message,
    onClose,
    onReply,
    onImage
}: {
    message: Message;
    onClose: () => void;
    onReply: () => void;
    onImage: (url: string) => void;
}) {
    const images = [
        ...((message.attachments ?? []) as any[]).filter(a => a.content_type?.startsWith("image/")).map(a => a.url),
        ...((message.embeds ?? []) as any[]).map(e => e.image?.url ?? e.thumbnail?.url).filter(Boolean)
    ];

    return (
        <Layer onClose={onClose} variant="center" className="vd-message-menu" label={t("actions")}>
            <h3>{t("quickReactions")}</h3>
            <div className="vd-reaction-picker">
                {QUICK_REACTIONS.map((emoji, i) => (
                    <Focusable
                        key={emoji}
                        className="vd-reaction-choice"
                        preferred={i === 0}
                        data-me={message.reactions?.some(r => r.emoji.name === emoji && r.me) ? "" : undefined}
                        onActivate={() => {
                            toggleReaction(message, emoji);
                            onClose();
                        }}
                        hints={{ A: t("react") }}
                    >
                        {emoji}
                    </Focusable>
                ))}
            </div>
            <div className="vd-menu-list">
                <Focusable className="vd-menu-item" onActivate={onReply}>
                    ↩ {t("reply")}
                </Focusable>
                {images.map((url, i) => (
                    <Focusable key={url} className="vd-menu-item" onActivate={() => onImage(url)}>
                        🖼 {t("viewImage")} {images.length > 1 ? i + 1 : ""}
                    </Focusable>
                ))}
                <Focusable className="vd-menu-item" onActivate={onClose}>
                    {t("close")}
                </Focusable>
            </div>
        </Layer>
    );
}

function ImageViewer({ url, onClose }: { url: string; onClose: () => void }) {
    const [zoom, setZoom] = useState(1);
    const ref = useRef<HTMLDivElement>(null);
    useDeckActions(ref, {
        RT: () => setZoom(z => Math.min(4, z + 0.5)),
        LT: () => setZoom(z => Math.max(1, z - 0.5)),
        A: () => onClose()
    });
    return (
        <Layer onClose={onClose} variant="full" className="vd-image-viewer" label={t("viewImage")}>
            <div ref={ref} className="vd-image-stage" data-vd-scroll="">
                <Focusable as="div" className="vd-image-focus" hints={{ B: t("close"), RT: "+", LT: "−" }} preferred>
                    <img src={url} alt="" style={{ transform: `scale(${zoom})` }} />
                </Focusable>
            </div>
        </Layer>
    );
}

function TypingIndicator({ channelId, guildId }: { channelId: string; guildId: string | null }) {
    const users = useStateFromStores(
        [Stores.TypingStore],
        () => getTypingUsers(channelId),
        [channelId],
        (a, b) => a.length === b.length && a.every((u, i) => u.id === b[i].id)
    );
    if (!users.length) return <div className="vd-typing" />;
    return (
        <div className="vd-typing" data-active="">
            <span className="vd-typing-dots">
                <i />
                <i />
                <i />
            </span>
            {users.length > 3 ? t("typingMany") : t("typing", users.map(u => getDisplayName(u, guildId)).join(", "))}
        </div>
    );
}

function Unsupported({ channel }: { channel: Channel }) {
    return (
        <div className="vd-chat-empty">
            <ChannelIcon channel={channel} />
            <h2>{getChannelName(channel)}</h2>
            <p>{t("unsupportedChannel")}</p>
            <Focusable className="vd-button" onActivate={() => ui.set({ active: false })} preferred>
                {t("openInClassic")}
            </Focusable>
        </div>
    );
}

export function Chat({ handle }: { handle: React.MutableRefObject<ChatHandle | null> }) {
    const channelId = useStateFromStores([Stores.SelectedChannelStore], () =>
        Stores.SelectedChannelStore.getChannelId()
    );
    const channel = useStateFromStores(
        [Stores.ChannelStore],
        () => (channelId ? Stores.ChannelStore.getChannel(channelId) : null),
        [channelId]
    );

    if (!channel) {
        return (
            <main className="vd-chat">
                <div className="vd-chat-empty">
                    <h2>{t("home")}</h2>
                </div>
            </main>
        );
    }

    if (!hasChat(channel)) {
        return (
            <main className="vd-chat" data-vd-zone="messages">
                <Unsupported channel={channel} />
            </main>
        );
    }

    return <ChannelChat key={channel.id} channel={channel} handle={handle} />;
}

function ChannelChat({ channel, handle }: { channel: Channel; handle: React.MutableRefObject<ChatHandle | null> }) {
    const messages = useStateFromStores([Stores.MessageStore], () => getMessages(channel.id), [channel.id]);
    const state = useStateFromStores(
        [Stores.MessageStore],
        () => getChannelMessageState(channel.id),
        [channel.id],
        (a, b) => a.ready === b.ready && a.hasMoreBefore === b.hasMoreBefore && a.loadingMore === b.loadingMore
    );
    const [replyTo, setReplyTo] = useState<Message | null>(null);
    const [menuFor, setMenuFor] = useState<Message | null>(null);
    const [image, setImage] = useState<string | null>(null);

    const scrollRef = useRef<HTMLDivElement>(null);
    const composer = useRef<ComposerHandle | null>(null);
    const stickToBottom = useRef(true);
    const prevFirstId = useRef<string | undefined>(undefined);
    const prevHeight = useRef(0);

    useEffect(() => {
        ensureMessages(channel.id);
        // entering the chat of a newly opened channel starts at the latest message
        forgetZone("messages");
    }, [channel.id]);

    // Keep the view anchored: stick to the bottom for new messages, keep position when older ones are prepended
    useLayoutEffect(() => {
        const el = scrollRef.current;
        if (!el) return;
        const firstId = messages[0]?.id;
        if (prevFirstId.current && firstId !== prevFirstId.current && prevHeight.current) {
            el.scrollTop += el.scrollHeight - prevHeight.current;
        } else if (stickToBottom.current) {
            el.scrollTop = el.scrollHeight;
        }
        prevFirstId.current = firstId;
        prevHeight.current = el.scrollHeight;
    }, [messages]);

    // images, embeds and fonts load after the first layout: stay glued to the bottom while they do
    const contentRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = scrollRef.current;
        const content = contentRef.current;
        if (!el || !content) return;
        const observer = new ResizeObserver(() => {
            if (stickToBottom.current) el.scrollTop = el.scrollHeight;
            prevHeight.current = el.scrollHeight;
        });
        observer.observe(content);
        return () => observer.disconnect();
    }, []);

    const onScroll = () => {
        const el = scrollRef.current!;
        stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        prevHeight.current = el.scrollHeight;
        if (el.scrollTop < 200 && state.hasMoreBefore) loadOlderMessages(channel.id);
    };

    useLayoutEffect(() => {
        handle.current = {
            focusComposer: open => composer.current?.focus(open),
            scrollPage: dir =>
                scrollRef.current?.scrollBy({ top: dir * scrollRef.current.clientHeight * 0.85, behavior: "smooth" }),
            scrollBy: px => scrollRef.current?.scrollBy({ top: px })
        };
    });

    const guildId = channel.guild_id ?? null;
    const reply = (m: Message) => {
        setReplyTo(m);
        setMenuFor(null);
        composer.current?.focus(true);
    };

    // When the focused message scrolled away with the stick, D-pad continues from what is on screen
    const zoneRef = useRef<HTMLDivElement>(null);
    useDeckActions(zoneRef, {
        UP: () => resyncFocus(),
        DOWN: () => resyncFocus()
    });

    function resyncFocus() {
        const el = scrollRef.current;
        const active = document.activeElement as HTMLElement | null;
        if (!el || !active || !el.contains(active)) return false;
        const box = el.getBoundingClientRect();
        const r = active.getBoundingClientRect();
        if (r.bottom > box.top && r.top < box.bottom) return false; // visible: normal navigation
        const items = [...el.querySelectorAll<HTMLElement>("[data-vd-focus]")];
        const visible = items.filter(i => {
            const ir = i.getBoundingClientRect();
            return ir.bottom > box.top + 20 && ir.top < box.bottom - 20;
        });
        const target = visible[Math.floor(visible.length / 2)] ?? visible[0];
        if (!target) return false;
        focusElement(target, { scroll: "none" });
        return true;
    }

    const lastIndex = messages.length - 1;

    return (
        <main className="vd-chat">
            <header className="vd-chat-header">
                <ChannelIcon channel={channel} />
                <h2 className="vd-ellipsis">{getChannelName(channel)}</h2>
                {channel.topic && <span className="vd-chat-topic vd-ellipsis">{channel.topic}</span>}
            </header>

            <div
                ref={zoneRef}
                className="vd-messages-zone"
                data-vd-zone="messages"
                data-vd-linear=""
                data-vd-left="channels"
            >
                <div ref={scrollRef} className="vd-messages" onScroll={onScroll} data-vd-scroll="">
                    <div ref={contentRef} className="vd-messages-content">
                        {state.hasMoreBefore ? (
                            <Focusable
                                className="vd-load-older"
                                onFocus={() => loadOlderMessages(channel.id)}
                                onActivate={() => loadOlderMessages(channel.id)}
                            >
                                {state.loadingMore ? t("loadingMessages") : t("loadOlder")}
                            </Focusable>
                        ) : state.ready ? (
                            <div className="vd-channel-start">
                                <ChannelIcon channel={channel} />
                                <h2>
                                    {channel.type === ChannelTypes.DM
                                        ? getChannelName(channel)
                                        : t("beginning", getChannelName(channel))}
                                </h2>
                            </div>
                        ) : null}

                        {!state.ready && messages.length === 0 && (
                            <div className="vd-loading">{t("loadingMessages")}</div>
                        )}

                        {messages.map((m, i) => (
                            <DeckMessage
                                key={m.id}
                                message={m}
                                guildId={guildId}
                                preferred={i === lastIndex}
                                grouped={shouldGroup(messages[i - 1], m)}
                                onMenu={setMenuFor}
                                onReply={reply}
                                onImage={setImage}
                            />
                        ))}
                    </div>
                </div>
                <TypingIndicator channelId={channel.id} guildId={guildId} />
            </div>

            <Composer channel={channel} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} handle={composer} />

            {menuFor && (
                <MessageMenu
                    message={menuFor}
                    onClose={() => setMenuFor(null)}
                    onReply={() => reply(menuFor)}
                    onImage={url => {
                        setMenuFor(null);
                        setImage(url);
                    }}
                />
            )}
            {image && <ImageViewer url={image} onClose={() => setImage(null)} />}
        </main>
    );
}

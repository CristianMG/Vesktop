/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { engine } from "../engine/engine";
import {
    useChannel,
    useMessageListState,
    useMessages,
    useSelectedChannelId,
    useSelfVoice,
    useTypingUsers
} from "../engine/hooks";
import type { DeckChannel, DeckMessage } from "../engine/types";
import { t } from "../i18n";
import { focusElement, forgetZone } from "../input/focus";
import { React, useEffect, useLayoutEffect, useRef, useState } from "../react";
import { ui } from "../state";
import { Composer, ComposerHandle } from "./Composer";
import { Focusable, useDeckActions } from "./Focusable";
import { ChannelIcon } from "./icons";
import { Layer } from "./Layer";
import { DeckMessageView, messageImages } from "./Message";
import { showVoiceRoom } from "./VoiceRoom";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🎉", "👀"];
const GROUP_WINDOW = 7 * 60 * 1000;

export interface ChatHandle {
    focusComposer: (openKeyboard: boolean) => void;
    scrollPage: (dir: 1 | -1) => void;
}

function shouldGroup(prev: DeckMessage | undefined, cur: DeckMessage) {
    if (!prev || prev.systemIcon || cur.systemIcon) return false;
    return prev.author.id === cur.author.id && cur.timestamp - prev.timestamp < GROUP_WINDOW;
}

function MessageMenu({
    message,
    onClose,
    onReply,
    onImage
}: {
    message: DeckMessage;
    onClose: () => void;
    onReply: () => void;
    onImage: (url: string) => void;
}) {
    const images = messageImages(message);

    return (
        <Layer onClose={onClose} variant="center" className="vd-message-menu" label={t("actions")}>
            <h3>{t("quickReactions")}</h3>
            <div className="vd-reaction-picker">
                {QUICK_REACTIONS.map((emoji, i) => (
                    <Focusable
                        key={emoji}
                        className="vd-reaction-choice"
                        preferred={i === 0}
                        data-me={message.reactions.some(r => r.key === emoji && r.me) ? "" : undefined}
                        onActivate={() => {
                            engine.toggleReaction(message.channelId, message.id, emoji);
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

function TypingIndicator({ channelId }: { channelId: string }) {
    const users = useTypingUsers(channelId);
    if (!users.length) return <div className="vd-typing" />;
    return (
        <div className="vd-typing" data-active="">
            <span className="vd-typing-dots">
                <i />
                <i />
                <i />
            </span>
            {users.length > 3 ? t("typingMany") : t("typing", users.map(u => u.name).join(", "))}
        </div>
    );
}

function Unsupported({ channel }: { channel: DeckChannel }) {
    return (
        <div className="vd-chat-empty">
            <ChannelIcon kind={channel.kind} />
            <h2>{channel.name}</h2>
            <p>{t("unsupportedChannel")}</p>
            <Focusable className="vd-button" onActivate={() => ui.set({ active: false })} preferred>
                {t("openInClassic")}
            </Focusable>
        </div>
    );
}

/** Nothing open yet: say what to do, and offer the call in progress if there is one */
function NoChannel() {
    const { channelId: voiceId } = useSelfVoice();
    const voiceChannel = useChannel(voiceId);
    return (
        <main className="vd-chat" data-vd-zone="messages" data-vd-left="channels">
            <div className="vd-chat-empty">
                <h2>{t("pickChannel")}</h2>
                <p>{t("pickChannelHint")}</p>
                {voiceChannel && (
                    <Focusable className="vd-button" onActivate={() => showVoiceRoom(voiceChannel.id)} preferred>
                        🔊 {t("backToCall", voiceChannel.name)}
                    </Focusable>
                )}
            </div>
        </main>
    );
}

export function Chat({ handle }: { handle: React.MutableRefObject<ChatHandle | null> }) {
    const channelId = useSelectedChannelId();
    const channel = useChannel(channelId);

    if (!channel) return <NoChannel />;

    if (!channel.hasChat) {
        return (
            <main className="vd-chat" data-vd-zone="messages">
                <Unsupported channel={channel} />
            </main>
        );
    }

    return <ChannelChat key={channel.id} channel={channel} handle={handle} />;
}

function ChannelChat({ channel, handle }: { channel: DeckChannel; handle: React.MutableRefObject<ChatHandle | null> }) {
    const messages = useMessages(channel.id);
    const state = useMessageListState(channel.id);
    const [replyTo, setReplyTo] = useState<DeckMessage | null>(null);
    const [menuFor, setMenuFor] = useState<DeckMessage | null>(null);
    const [image, setImage] = useState<string | null>(null);

    const scrollRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const zoneRef = useRef<HTMLDivElement>(null);
    const composer = useRef<ComposerHandle | null>(null);
    const stickToBottom = useRef(true);
    const prevFirstId = useRef<string | undefined>(undefined);
    const prevHeight = useRef(0);

    useEffect(() => {
        engine.ensureMessages(channel.id);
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
        if (el.scrollTop < 200 && state.hasMoreBefore) engine.loadOlderMessages(channel.id);
    };

    useLayoutEffect(() => {
        handle.current = {
            focusComposer: open => composer.current?.focus(open),
            scrollPage: dir =>
                scrollRef.current?.scrollBy({ top: dir * scrollRef.current.clientHeight * 0.85, behavior: "smooth" })
        };
    });

    const reply = (m: DeckMessage) => {
        setReplyTo(m);
        setMenuFor(null);
        composer.current?.focus(true);
    };

    // When the focused message scrolled away with the stick, the D-pad continues from what is on screen
    useDeckActions(zoneRef, { UP: resyncFocus, DOWN: resyncFocus });

    function resyncFocus() {
        const el = scrollRef.current;
        const active = document.activeElement as HTMLElement | null;
        if (!el || !active || !el.contains(active)) return false;
        const box = el.getBoundingClientRect();
        const r = active.getBoundingClientRect();
        if (r.bottom > box.top && r.top < box.bottom) return false; // visible: normal navigation
        const visible = [...el.querySelectorAll<HTMLElement>("[data-vd-focus]")].filter(i => {
            const ir = i.getBoundingClientRect();
            return ir.bottom > box.top + 20 && ir.top < box.bottom - 20;
        });
        const target = visible[Math.floor(visible.length / 2)];
        if (!target) return false;
        focusElement(target, { scroll: "none" });
        return true;
    }

    const lastIndex = messages.length - 1;
    const isDM = channel.kind === "dm" || channel.kind === "group";

    return (
        <main className="vd-chat">
            <header className="vd-chat-header">
                <ChannelIcon kind={channel.kind} />
                <h2 className="vd-ellipsis">{channel.name}</h2>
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
                                onFocus={() => engine.loadOlderMessages(channel.id)}
                                onActivate={() => engine.loadOlderMessages(channel.id)}
                            >
                                {state.loadingMore ? t("loadingMessages") : t("loadOlder")}
                            </Focusable>
                        ) : state.ready ? (
                            <div className="vd-channel-start">
                                <ChannelIcon kind={channel.kind} />
                                <h2>{isDM ? channel.name : t("beginning", channel.name)}</h2>
                            </div>
                        ) : null}

                        {!state.ready && messages.length === 0 && (
                            <div className="vd-loading">{t("loadingMessages")}</div>
                        )}

                        {messages.map((m, i) => (
                            <DeckMessageView
                                key={m.id}
                                message={m}
                                preferred={i === lastIndex}
                                grouped={shouldGroup(messages[i - 1], m)}
                                onMenu={setMenuFor}
                                onReply={reply}
                                onImage={setImage}
                            />
                        ))}
                    </div>
                </div>
                <TypingIndicator channelId={channel.id} />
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

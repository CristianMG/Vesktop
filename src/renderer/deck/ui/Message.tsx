/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { engine } from "../engine/engine";
import { useMessage } from "../engine/hooks";
import type { DeckMessage } from "../engine/types";
import { t } from "../i18n";
import { React } from "../react";
import { Focusable } from "./Focusable";

export interface MessageProps {
    message: DeckMessage;
    grouped: boolean;
    preferred?: boolean;
    onMenu: (m: DeckMessage) => void;
    onReply: (m: DeckMessage) => void;
    onImage: (url: string) => void;
}

const MAX_IMAGE_WIDTH = 420;

export function timeLabel(timestamp: number, withDate = true) {
    const ts = new Date(timestamp);
    const time = ts.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    if (!withDate || ts.toDateString() === new Date().toDateString()) return time;
    return `${ts.toLocaleDateString([], { day: "numeric", month: "short" })} ${time}`;
}

/** Every image a message shows, for "view image" in its menu */
export function messageImages(m: DeckMessage) {
    return [
        ...m.attachments.filter(a => a.kind === "image").map(a => a.url),
        ...m.embeds.map(e => e.imageFullUrl).filter((u): u is string => !!u)
    ];
}

function Attachments({ message, onImage }: { message: DeckMessage; onImage: (url: string) => void }) {
    if (!message.attachments.length) return null;
    return (
        <div className="vd-attachments">
            {message.attachments.map(a => {
                if (a.kind === "image") {
                    const w = Math.min(a.width ?? MAX_IMAGE_WIDTH, MAX_IMAGE_WIDTH);
                    const ratio = a.width && a.height ? a.height / a.width : 0.6;
                    return (
                        <img
                            key={a.id}
                            className="vd-attachment-image"
                            data-spoiler={a.spoiler ? "" : undefined}
                            // 2x for sharp images on high density screens
                            src={a.previewUrl(w * 2, w * ratio * 2)}
                            style={{ aspectRatio: a.width && a.height ? `${a.width} / ${a.height}` : undefined }}
                            alt={a.name}
                            loading="lazy"
                            onClick={() => onImage(a.url)}
                        />
                    );
                }
                if (a.kind === "video")
                    return (
                        <video
                            key={a.id}
                            className="vd-attachment-image"
                            src={a.previewUrl(0, 0)}
                            controls
                            preload="metadata"
                        />
                    );
                return (
                    <div key={a.id} className="vd-file">
                        📎 <span className="vd-ellipsis">{a.name}</span>
                    </div>
                );
            })}
        </div>
    );
}

function Embeds({ message, onImage }: { message: DeckMessage; onImage: (url: string) => void }) {
    return (
        <>
            {message.embeds.map((e, i) => {
                if (e.kind === "video")
                    return (
                        <video
                            key={i}
                            className="vd-attachment-image"
                            src={e.videoUrl}
                            autoPlay
                            loop
                            muted
                            playsInline
                        />
                    );
                if (e.kind === "image")
                    return (
                        <img
                            key={i}
                            className="vd-attachment-image"
                            src={e.imageUrl}
                            alt=""
                            onClick={() => onImage(e.imageFullUrl ?? e.imageUrl!)}
                        />
                    );
                return (
                    <div key={i} className="vd-embed" style={{ borderColor: e.color }}>
                        {e.authorName && <div className="vd-embed-author">{e.authorName}</div>}
                        {e.title && <div className="vd-embed-title">{e.title}</div>}
                        {e.description && (
                            <div className="vd-embed-desc">
                                {engine.renderMarkdown(e.description, message.channelId)}
                            </div>
                        )}
                        {e.imageUrl && <img className="vd-embed-image" src={e.imageUrl} alt="" />}
                    </div>
                );
            })}
        </>
    );
}

function Reactions({ message }: { message: DeckMessage }) {
    if (!message.reactions.length) return null;
    return (
        <div className="vd-reactions">
            {message.reactions.map(r => (
                <span key={r.key} className="vd-reaction" data-me={r.me ? "" : undefined}>
                    {r.imageUrl ? <img src={r.imageUrl} alt={r.name} /> : <span>{r.name}</span>}
                    <span>{r.count}</span>
                </span>
            ))}
        </div>
    );
}

function ReplyPreview({ message }: { message: DeckMessage }) {
    // resolved lazily: the replied message may load after this one
    const ref = useMessage(message.channelId, message.replyToId);
    if (!message.replyToId) return null;
    if (!ref) return <div className="vd-reply-preview">↪ …</div>;
    return (
        <div className="vd-reply-preview">
            ↪ <img src={ref.author.avatarUrl(32)} alt="" />
            <strong>{ref.authorName}</strong>
            <span className="vd-ellipsis">{ref.content || "📎"}</span>
        </div>
    );
}

function MessageViewImpl({ message, grouped, preferred, onMenu, onReply, onImage }: MessageProps) {
    const { author } = message;
    const compact = grouped && !message.replyToId;

    if (message.systemIcon) {
        return (
            <Focusable
                as="article"
                className="vd-message vd-message-system"
                preferred={preferred}
                onActivate={() => onMenu(message)}
                hints={{ A: t("actions") }}
            >
                <span>{message.systemIcon}</span>
                <span>
                    <strong>{message.authorName}</strong>{" "}
                    {message.content ? engine.renderMarkdown(message.content, message.channelId, message.id) : null}
                </span>
                <time>{timeLabel(message.timestamp)}</time>
            </Focusable>
        );
    }

    return (
        <Focusable
            as="article"
            className="vd-message"
            preferred={preferred}
            data-grouped={compact ? "" : undefined}
            data-sending={message.state === "sending" ? "" : undefined}
            data-failed={message.state === "failed" ? "" : undefined}
            data-mentioned={message.mentionsMe ? "" : undefined}
            onActivate={() => onMenu(message)}
            actions={{ Y: () => onReply(message) }}
            hints={{ A: t("actions"), Y: t("reply") }}
        >
            <ReplyPreview message={message} />
            <div className="vd-message-row">
                {compact ? (
                    <time className="vd-message-gutter">{timeLabel(message.timestamp, false)}</time>
                ) : (
                    <img className="vd-message-avatar" src={author.avatarUrl(80)} alt="" />
                )}
                <div className="vd-message-body">
                    {!compact && (
                        <header>
                            <strong className="vd-message-author">{message.authorName}</strong>
                            {author.bot && <span className="vd-bot-tag">BOT</span>}
                            <time>{timeLabel(message.timestamp)}</time>
                        </header>
                    )}
                    {message.content && (
                        <div className="vd-message-content">
                            {engine.renderMarkdown(message.content, message.channelId, message.id)}
                        </div>
                    )}
                    {message.edited && <span className="vd-edited">({t("edited")})</span>}
                    <Attachments message={message} onImage={onImage} />
                    <Embeds message={message} onImage={onImage} />
                    {message.stickers.map(s => (
                        <img key={s.id} className="vd-sticker" src={s.url} alt={s.name} />
                    ))}
                    <Reactions message={message} />
                </div>
            </div>
        </Focusable>
    );
}

// React is Discord's copy and does not exist yet when this module is evaluated, so memo() must run lazily
let MemoMessageView: React.ComponentType<MessageProps> | undefined;
export function DeckMessageView(props: MessageProps) {
    MemoMessageView ??= React.memo(MessageViewImpl);
    return <MemoMessageView {...props} />;
}

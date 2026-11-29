/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React } from "@vencord/types/webpack/common";

import { avatarUrl, getDisplayName, getReferencedMessage, Message, renderMarkdown } from "../engine/discord";
import { t } from "../i18n";
import { Focusable } from "./Focusable";

export interface MessageProps {
    message: Message;
    guildId: string | null;
    grouped: boolean;
    preferred?: boolean;
    onMenu: (m: Message) => void;
    onReply: (m: Message) => void;
    onImage: (url: string) => void;
}

const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif)(\?|$)/i;

function timeLabel(message: Message) {
    const ts = new Date(message.timestamp as any);
    const now = new Date();
    const sameDay = ts.toDateString() === now.toDateString();
    const time = ts.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return sameDay ? time : `${ts.toLocaleDateString([], { day: "numeric", month: "short" })} ${time}`;
}

function Attachments({ message, onImage }: { message: Message; onImage: (url: string) => void }) {
    const list = (message.attachments ?? []) as any[];
    if (!list.length) return null;
    return (
        <div className="vd-attachments">
            {list.map(a => {
                const isImage = a.content_type?.startsWith("image/") || IMAGE_RE.test(a.filename);
                const isVideo = a.content_type?.startsWith("video/");
                const spoiler = a.filename?.startsWith("SPOILER_");
                if (isImage) {
                    const w = Math.min(a.width ?? 400, 420);
                    const ratio = a.width && a.height ? a.height / a.width : 0.6;
                    return (
                        <img
                            key={a.id}
                            className="vd-attachment-image"
                            data-spoiler={spoiler ? "" : undefined}
                            src={`${a.proxy_url}${a.proxy_url.includes("?") ? "&" : "?"}width=${w * 2}&height=${Math.round(w * ratio * 2)}`}
                            style={{ aspectRatio: a.width && a.height ? `${a.width} / ${a.height}` : undefined }}
                            alt={a.filename}
                            loading="lazy"
                            onClick={() => onImage(a.url)}
                        />
                    );
                }
                if (isVideo)
                    return (
                        <video
                            key={a.id}
                            className="vd-attachment-image"
                            src={a.proxy_url}
                            controls
                            preload="metadata"
                        />
                    );
                return (
                    <div key={a.id} className="vd-file">
                        📎 <span className="vd-ellipsis">{a.filename}</span>
                    </div>
                );
            })}
        </div>
    );
}

function Embeds({ message, onImage }: { message: Message; onImage: (url: string) => void }) {
    const embeds = (message.embeds ?? []) as any[];
    if (!embeds.length) return null;
    return (
        <>
            {embeds.map((e, i) => {
                const image = e.image?.proxyURL ?? e.thumbnail?.proxyURL;
                const color = e.color
                    ? typeof e.color === "string"
                        ? e.color
                        : `#${e.color.toString(16).padStart(6, "0")}`
                    : undefined;
                if (e.type === "gifv" || (e.type === "image" && image)) {
                    const src = e.video?.proxyURL ?? image;
                    return e.video?.proxyURL ? (
                        <video key={i} className="vd-attachment-image" src={src} autoPlay loop muted playsInline />
                    ) : (
                        <img
                            key={i}
                            className="vd-attachment-image"
                            src={src}
                            alt=""
                            onClick={() => onImage(e.image?.url ?? e.thumbnail?.url ?? src)}
                        />
                    );
                }
                if (!e.rawTitle && !e.rawDescription && !image) return null;
                return (
                    <div key={i} className="vd-embed" style={{ borderColor: color }}>
                        {e.author?.name && <div className="vd-embed-author">{e.author.name}</div>}
                        {e.rawTitle && <div className="vd-embed-title">{e.rawTitle}</div>}
                        {e.rawDescription && (
                            <div className="vd-embed-desc">{renderMarkdown(e.rawDescription, message.channel_id)}</div>
                        )}
                        {image && <img className="vd-embed-image" src={image} alt="" />}
                    </div>
                );
            })}
        </>
    );
}

function Reactions({ message }: { message: Message }) {
    const reactions = (message.reactions ?? []) as any[];
    if (!reactions.length) return null;
    return (
        <div className="vd-reactions">
            {reactions.map(r => {
                const key = r.emoji.id ?? r.emoji.name;
                const src = r.emoji.id
                    ? `https://cdn.discordapp.com/emojis/${r.emoji.id}.${r.emoji.animated ? "gif" : "webp"}?size=48`
                    : null;
                return (
                    <span key={key} className="vd-reaction" data-me={r.me ? "" : undefined}>
                        {src ? <img src={src} alt={r.emoji.name} /> : <span>{r.emoji.name}</span>}
                        <span>{r.count}</span>
                    </span>
                );
            })}
        </div>
    );
}

function ReplyPreview({ message, guildId }: { message: Message; guildId: string | null }) {
    const ref = getReferencedMessage(message);
    if (!message.messageReference) return null;
    if (!ref) return <div className="vd-reply-preview">↪ …</div>;
    return (
        <div className="vd-reply-preview">
            ↪ <img src={avatarUrl(ref.author, 32)} alt="" />
            <strong>{getDisplayName(ref.author, guildId)}</strong>
            <span className="vd-ellipsis">{ref.content || "📎"}</span>
        </div>
    );
}

// system messages (joins, pins, boosts…) are shown as a compact line
const SYSTEM_TYPES: Record<number, string> = {
    7: "👋",
    8: "🚀",
    9: "🚀",
    10: "🚀",
    11: "🚀",
    6: "📌",
    1: "➕",
    2: "➖",
    3: "📞",
    4: "✏️",
    5: "🖼️"
};

export const DeckMessage = React.memo(function DeckMessage({
    message,
    guildId,
    grouped,
    preferred,
    onMenu,
    onReply,
    onImage
}: MessageProps) {
    const { author } = message;
    const name = getDisplayName(author, guildId);
    const failed = (message as any).state === "SEND_FAILED";
    const sending = (message as any).state === "SENDING";
    const system = SYSTEM_TYPES[message.type as number];

    if (system) {
        return (
            <Focusable
                as="article"
                className="vd-message vd-message-system"
                preferred={preferred}
                onActivate={() => onMenu(message)}
                hints={{ A: t("actions") }}
            >
                <span>{system}</span>
                <span>
                    <strong>{name}</strong>{" "}
                    {message.content ? renderMarkdown(message.content, message.channel_id, message.id) : null}
                </span>
                <time>{timeLabel(message)}</time>
            </Focusable>
        );
    }

    return (
        <Focusable
            as="article"
            className="vd-message"
            preferred={preferred}
            data-grouped={grouped && !message.messageReference ? "" : undefined}
            data-sending={sending ? "" : undefined}
            data-failed={failed ? "" : undefined}
            data-mentioned={(message as any).mentioned ? "" : undefined}
            data-message-id={message.id}
            onActivate={() => onMenu(message)}
            actions={{ Y: () => onReply(message) }}
            hints={{ A: t("actions"), Y: t("reply") }}
        >
            <ReplyPreview message={message} guildId={guildId} />
            <div className="vd-message-row">
                {grouped && !message.messageReference ? (
                    <time className="vd-message-gutter">
                        {new Date(message.timestamp as any).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit"
                        })}
                    </time>
                ) : (
                    <img className="vd-message-avatar" src={avatarUrl(author, 80)} alt="" />
                )}
                <div className="vd-message-body">
                    {!(grouped && !message.messageReference) && (
                        <header>
                            <strong className="vd-message-author">{name}</strong>
                            {author.bot && <span className="vd-bot-tag">BOT</span>}
                            <time>{timeLabel(message)}</time>
                        </header>
                    )}
                    {message.content && (
                        <div className="vd-message-content">
                            {renderMarkdown(message.content, message.channel_id, message.id)}
                        </div>
                    )}
                    {(message as any).editedTimestamp && <span className="vd-edited">(edited)</span>}
                    <Attachments message={message} onImage={onImage} />
                    <Embeds message={message} onImage={onImage} />
                    {(message as any).stickerItems?.map((s: any) => (
                        <img
                            key={s.id}
                            className="vd-sticker"
                            src={`https://media.discordapp.net/stickers/${s.id}.webp?size=160`}
                            alt={s.name}
                        />
                    ))}
                    <Reactions message={message} />
                </div>
            </div>
        </Focusable>
    );
});

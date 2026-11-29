/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React, useEffect, useLayoutEffect, useRef, useState } from "@vencord/types/webpack/common";

import { Channel, getChannelName, getDisplayName, isDM, Message, notifyTyping, sendMessage } from "../engine/discord";
import { t } from "../i18n";
import { focusElement } from "../input/focus";
import { deckSettingsStore, pushToast, ui } from "../state";
import { Focusable, useDeckActions } from "./Focusable";
import { Glyph } from "./Glyph";

const drafts = new Map<string, string>();

export interface ComposerHandle {
    focus: (openKeyboard: boolean) => void;
}

interface ComposerProps {
    channel: Channel;
    replyTo: Message | null;
    onCancelReply: () => void;
    handle: React.MutableRefObject<ComposerHandle | null>;
}

export function openSteamKeyboard() {
    if (!deckSettingsStore.get().autoKeyboard) return;
    const { env } = ui.get();
    if (env.isGameMode || env.isSteam || env.isGamescope) VesktopNative.deck.openKeyboard();
}

export function Composer({ channel, replyTo, onCancelReply, handle }: ComposerProps) {
    const [value, setValue] = useState(() => drafts.get(channel.id) ?? "");
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const valueRef = useRef(value);
    useLayoutEffect(() => {
        valueRef.current = value;
    }, [value]);

    useEffect(() => {
        setValue(drafts.get(channel.id) ?? "");
    }, [channel.id]);

    useEffect(() => {
        drafts.set(channel.id, value);
    }, [value, channel.id]);

    useLayoutEffect(() => {
        handle.current = {
            focus(openKeyboard) {
                if (!inputRef.current) return;
                focusElement(inputRef.current, { scroll: "none" });
                if (openKeyboard) openSteamKeyboard();
            }
        };
    });

    const send = () => {
        const content = valueRef.current.trim();
        if (!content) return;
        setValue("");
        drafts.delete(channel.id);
        onCancelReply();
        Promise.resolve(sendMessage(channel.id, content, replyTo)).catch(() => {
            pushToast({ title: t("sendFailed"), body: content, accent: "error" });
            setValue(content);
        });
    };

    useDeckActions(inputRef, {
        A: () => openSteamKeyboard(),
        Y: () => send(),
        START: () => send(),
        B: () => {
            if (replyTo) onCancelReply();
            else return false;
        },
        LEFT: () => moveCaret(-1),
        RIGHT: () => moveCaret(1)
    });

    function moveCaret(delta: number) {
        const el = inputRef.current!;
        const pos = el.selectionStart ?? 0;
        const next = pos + delta;
        if (next < 0 || next > el.value.length || el.selectionStart !== el.selectionEnd) return false;
        el.setSelectionRange(next, next);
    }

    const placeholder = t(
        "messagePlaceholder",
        isDM(channel) ? `@${getChannelName(channel)}` : `#${getChannelName(channel)}`
    );

    return (
        <div className="vd-composer" data-vd-zone="composer" data-vd-up="messages" data-vd-left="channels">
            {replyTo && (
                <div className="vd-composer-reply">
                    <span className="vd-ellipsis">
                        {t("replyingTo", getDisplayName(replyTo.author, channel.guild_id))}
                    </span>
                    <span className="vd-composer-reply-cancel">
                        <Glyph button="B" /> {t("cancel")}
                    </span>
                </div>
            )}
            <div className="vd-composer-row">
                <textarea
                    ref={inputRef}
                    className="vd-composer-input vd-focusable"
                    data-vd-focus=""
                    rows={1}
                    value={value}
                    placeholder={placeholder}
                    onFocus={() =>
                        ui.set({ focusHints: { A: t("keyboard"), Y: t("send"), B: replyTo ? t("cancel") : t("back") } })
                    }
                    onChange={e => {
                        setValue(e.currentTarget.value);
                        if (e.currentTarget.value) notifyTyping(channel.id);
                    }}
                    onKeyDown={e => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            send();
                        }
                    }}
                />
                <Focusable
                    className="vd-composer-send"
                    onActivate={send}
                    disabled={!value.trim()}
                    hints={{ A: t("send") }}
                    aria-label={t("send")}
                >
                    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
                        <path
                            fill="currentColor"
                            d="M6.6 10.02 14 11.4a.6.6 0 0 1 0 1.18L6.6 14l-2.94 5.87a1.48 1.48 0 0 0 1.99 1.98l17.03-8.52a1.48 1.48 0 0 0 0-2.64L5.65 2.16a1.48 1.48 0 0 0-1.99 1.98l2.94 5.88Z"
                        />
                    </svg>
                </Focusable>
            </div>
        </div>
    );
}

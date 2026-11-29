/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { ChannelKind } from "../engine/types";

const paths = {
    at: "M12 2a10 10 0 1 0 4.3 19.03 1 1 0 0 0-.86-1.8A8 8 0 1 1 20 12v1a2 2 0 0 1-4 0V8a1 1 0 0 0-1.92-.39A5 5 0 1 0 15.5 15.5 4 4 0 0 0 22 13v-1A10 10 0 0 0 12 2Zm0 13a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z",
    text: "M10.99 3.16A1 1 0 1 0 9 2.84L8.15 8H4a1 1 0 0 0 0 2h3.82l-.67 4H3a1 1 0 1 0 0 2h3.82l-.8 4.84a1 1 0 0 0 1.97.32L8.85 16h4.97l-.8 4.84a1 1 0 0 0 1.97.32l.86-5.16H20a1 1 0 1 0 0-2h-3.82l.67-4H21a1 1 0 1 0 0-2h-3.82l.8-4.84a1 1 0 1 0-1.97-.32L15.15 8h-4.97l.8-4.84ZM14.15 14l.67-4H9.85l-.67 4h4.97Z",
    voice: "M12 3a1 1 0 0 0-1-1h-.06a1 1 0 0 0-.74.32L5.92 7H3a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2.92l4.28 4.68a1 1 0 0 0 .74.32H11a1 1 0 0 0 1-1V3ZM15.1 20.75c-.58.14-1.1-.33-1.1-.92v-.03c0-.5.37-.92.85-1.05a7 7 0 0 0 0-13.5A1.11 1.11 0 0 1 14 4.2v-.03c0-.6.52-1.06 1.1-.92a9 9 0 0 1 0 17.5ZM15.16 16.51c-.57.28-1.16-.2-1.16-.83v-.14c0-.43.28-.8.63-1.02a3 3 0 0 0 0-5.04c-.35-.23-.63-.6-.63-1.02v-.14c0-.63.59-1.1 1.16-.83a5 5 0 0 1 0 9.02Z",
    announcement:
        "M19.56 2a3.1 3.1 0 0 0-1.74.53L10.52 7H5a3 3 0 0 0-3 3v2a3 3 0 0 0 3 3h.2l.97 5.82a1 1 0 0 0 1.98-.32L7.23 15h3.3l7.3 4.47c.52.33 1.12.53 1.73.53A2.44 2.44 0 0 0 22 17.56V4.44A2.44 2.44 0 0 0 19.56 2Z",
    forum: "M18.91 12.98a5.45 5.45 0 0 1 2.18 6.2c-.1.33-.09.68.1.96l.83 1.32a1 1 0 0 1-.84 1.54h-5.5A5.6 5.6 0 0 1 10 17.5a5.6 5.6 0 0 1 5.68-5.5c1.2 0 2.32.36 3.23.98ZM2.18 13.26A8.4 8.4 0 0 1 2 11.5C2 6.8 6.03 3 11 3c4.04 0 7.47 2.52 8.6 6a7.75 7.75 0 0 0-3.92-1A7.6 7.6 0 0 0 8 15.5c0 .97.18 1.9.52 2.75-.85-.08-1.66-.28-2.42-.58l-3.28 1.5a.5.5 0 0 1-.7-.55l.72-3.44a8.6 8.6 0 0 1-.66-1.92Z",
    thread: "M12 2.81a1 1 0 0 1 0-1.41l.36-.36a1 1 0 0 1 1.41 0l9.2 9.2a1 1 0 0 1 0 1.4l-.7.7a1 1 0 0 1-1.3.13l-9.54-6.72a1 1 0 0 1-.08-1.58l1-1L12 2.8ZM12 21.2a1 1 0 0 1 0 1.41l-.35.35a1 1 0 0 1-1.41 0l-9.2-9.19a1 1 0 0 1 0-1.41l.7-.7a1 1 0 0 1 1.3-.12l9.54 6.72a1 1 0 0 1 .07 1.58l-1 1 .35.36Z",
    stage: "M19.61 18.25a1.08 1.08 0 0 1-.07-1.33 9 9 0 1 0-15.07 0c.26.42.25.97-.08 1.33l-.02.02c-.41.44-1.12.43-1.46-.07a11 11 0 1 1 18.17 0c-.33.5-1.04.51-1.45.07l-.02-.02ZM16.83 15.23c.43.47 1.18.42 1.45-.14a7 7 0 1 0-12.57 0c.28.56 1.03.6 1.46.14l.05-.06c.3-.33.35-.81.17-1.23a5 5 0 1 1 9.21 0c-.18.42-.13.9.18 1.23l.05.06ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 22a4 4 0 0 1 8 0 1 1 0 0 1-1 1H9a1 1 0 0 1-1-1Z"
};

const KIND_PATH: Partial<Record<ChannelKind, keyof typeof paths>> = {
    voice: "voice",
    stage: "stage",
    announcement: "announcement",
    forum: "forum",
    media: "forum",
    thread: "thread",
    dm: "at",
    group: "at"
};

export function ChannelIcon({ kind }: { kind: ChannelKind }) {
    return (
        <svg className="vd-channel-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <path fill="currentColor" fillRule="evenodd" d={paths[KIND_PATH[kind] ?? "text"]} />
        </svg>
    );
}

export function DiscordLogo() {
    return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden>
            <path
                fill="currentColor"
                d="M19.73 4.87a18.2 18.2 0 0 0-4.6-1.44c-.21.4-.4.8-.58 1.21-1.69-.25-3.4-.25-5.1 0-.18-.41-.37-.82-.59-1.2-1.6.27-3.14.75-4.6 1.43A19.04 19.04 0 0 0 .96 17.7a18.43 18.43 0 0 0 5.63 2.87c.46-.62.86-1.28 1.2-1.98-.65-.25-1.29-.55-1.9-.92.17-.12.32-.24.47-.37 3.58 1.7 7.7 1.7 11.28 0l.46.37c-.6.36-1.25.67-1.9.92.35.7.75 1.35 1.2 1.98 2.03-.63 3.94-1.6 5.64-2.87.47-4.87-.78-9.09-3.3-12.83ZM8.3 15.12c-1.1 0-2-1.02-2-2.27 0-1.24.88-2.26 2-2.26s2.02 1.02 2 2.26c0 1.25-.89 2.27-2 2.27Zm7.4 0c-1.1 0-2-1.02-2-2.27 0-1.24.88-2.26 2-2.26s2.02 1.02 2 2.26c0 1.25-.88 2.27-2 2.27Z"
            />
        </svg>
    );
}

export function MicIcon({ off }: { off?: boolean }) {
    return (
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
            <path fill="currentColor" d="M12 2a4 4 0 0 0-4 4v4a4 4 0 0 0 8 0V6a4 4 0 0 0-4-4Z" />
            <path
                fill="currentColor"
                d="M6 10a1 1 0 0 0-2 0 8 8 0 0 0 7 7.94V20H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.06A8 8 0 0 0 20 10a1 1 0 1 0-2 0 6 6 0 0 1-12 0Z"
            />
            {off && <path stroke="var(--vd-danger)" strokeWidth="2.5" strokeLinecap="round" d="M3 3l18 18" />}
        </svg>
    );
}

export function HeadsetIcon({ off }: { off?: boolean }) {
    return (
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
            <path
                fill="currentColor"
                d="M12 3a9 9 0 0 0-8.95 10h1.87a5 5 0 0 1 4.1 2.13l1.37 1.97a3.1 3.1 0 0 1-.17 3.78 2.85 2.85 0 0 1-3.55.74 11 11 0 1 1 10.66 0c-1.27.71-2.73.23-3.55-.74a3.1 3.1 0 0 1-.17-3.78l1.38-1.97a5 5 0 0 1 4.1-2.13h1.86A9 9 0 0 0 12 3Z"
            />
            {off && <path stroke="var(--vd-danger)" strokeWidth="2.5" strokeLinecap="round" d="M3 3l18 18" />}
        </svg>
    );
}

export function HangUpIcon() {
    return (
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
            <path
                fill="currentColor"
                d="M21.76 15.7c.32-.3.32-.8 0-1.11l-1.27-1.27a12.73 12.73 0 0 0-16.98 0l-1.27 1.27c-.32.3-.32.8 0 1.1l1.6 1.6c.27.28.7.3 1.02.07l2.26-1.6a.8.8 0 0 0 .33-.65v-2.04a10.18 10.18 0 0 1 9.1 0v2.04c0 .26.13.5.33.65l2.26 1.6c.32.23.75.2 1.02-.07l1.6-1.6Z"
            />
        </svg>
    );
}

export function ScreenIcon() {
    return (
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
            <path
                fill="currentColor"
                d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-5v2h2a1 1 0 1 1 0 2H7a1 1 0 1 1 0-2h2v-2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm8 3.5-4 4h2.5V14h3v-2.5H16l-4-4Z"
            />
        </svg>
    );
}

/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * A fake chat service implementing DeckEngine, to develop the gamepad UI without Discord.
 * Being an engine of its own, it also keeps the engine interface honest: the UI must work with anything behind it.
 */

import { createElement, useEffect, useReducer, useRef } from "react";

import type { DeckEngine } from "../../src/renderer/deck/engine/engine";
import type {
    DeckAuth,
    DeckAuthState,
    ChannelKind,
    ChannelSection,
    DeckChannel,
    DeckGuild,
    DeckGuildEntry,
    DeckMessage,
    DeckNotification,
    DeckUser,
    Topic
} from "../../src/renderer/deck/engine/types";
import type { DeckPlatform } from "../../src/renderer/deck/platform/platform";
import type { DeckSettings } from "../../src/shared/deck";

// ───────────────────────────── change events ─────────────────────────────

const listeners = new Map<Topic, Set<() => void>>();
function emit(...topics: Topic[]) {
    for (const topic of topics) listeners.get(topic)?.forEach(l => l());
}
function listen(topics: Topic[], cb: () => void) {
    for (const t of topics) {
        if (!listeners.has(t)) listeners.set(t, new Set());
        listeners.get(t)!.add(cb);
    }
    return () => topics.forEach(t => listeners.get(t)!.delete(cb));
}

// ───────────────────────────── fake data ─────────────────────────────

const palette = ["#e67e22", "#9b59b6", "#1abc9c", "#e74c3c", "#3498db", "#f1c40f", "#2ecc71", "#ff6b81"];

const picture = (text: string, color: string, round = false) =>
    "data:image/svg+xml," +
    encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' rx='${round ? 48 : 0}' fill='${color}'/><text x='48' y='62' font-size='40' font-family='sans-serif' font-weight='700' fill='white' text-anchor='middle'>${text}</text></svg>`
    );

const users: Record<string, DeckUser> = {};
function user(id: string, name: string, i: number, bot = false) {
    const avatar = picture(name[0], palette[i % palette.length], true);
    return (users[id] = { id, name, username: name.toLowerCase(), bot, avatarUrl: () => avatar });
}
const me = user("1", "Cristian", 4);
user("2", "Laura", 0);
user("3", "Dani", 1);
user("4", "Marta", 2);
user("5", "Pablo", 3);
user("6", "Carl-bot", 5, true);

const guilds: Record<string, DeckGuild> = {};
["Steam Deck España", "Elden Ring Co-op", "Linux Gaming", "Amigos", "Indie Devs", "Retro"].forEach((name, i) => {
    const acronym = name
        .split(" ")
        .map(w => w[0])
        .join("")
        .slice(0, 3);
    const icon = picture(acronym, palette[(i + 2) % palette.length]);
    guilds[`g${i + 1}`] = { id: `g${i + 1}`, name, acronym, iconUrl: () => icon };
});

const channels: Record<string, DeckChannel> = {};
function channel(
    id: string,
    guildId: string | null,
    name: string,
    kind: ChannelKind,
    position: number,
    parentId: string | null = null,
    extra: Partial<DeckChannel> = {}
) {
    return (channels[id] = {
        id,
        guildId,
        name,
        kind,
        position,
        parentId,
        topic: null,
        hasChat: !["category", "forum", "media", "other"].includes(kind),
        recipient: null,
        iconUrl: () => extra.recipient?.avatarUrl(),
        ...extra
    });
}
channel("cat1", "g1", "General", "category", 0);
channel("cat2", "g1", "Voz", "category", 1);
channel("cat3", "g1", "Juegos", "category", 2);
channel("c1", "g1", "bienvenida", "announcement", 0, "cat1");
channel("c2", "g1", "general", "text", 1, "cat1", { topic: "Charla general sobre la Deck, juegos y lo que surja" });
channel("c3", "g1", "ayuda-steamos", "text", 2, "cat1");
channel("c4", "g1", "capturas", "text", 3, "cat1");
channel("c5", "g1", "Sala principal", "voice", 0, "cat2");
channel("c6", "g1", "Jugando", "voice", 1, "cat2");
channel("c7", "g1", "ofertas", "text", 0, "cat3");
channel("c8", "g1", "foro-builds", "forum", 1, "cat3");
channel("c9", "g2", "general", "text", 0);
channel("c10", "g2", "Partida", "voice", 1);
for (const g of ["g3", "g4", "g5", "g6"]) channel(`${g}-general`, g, "general", "text", 0);
channel("dm1", null, "Laura", "dm", 0, null, { recipient: users["2"] });
channel("dm2", null, "Dani", "dm", 0, null, { recipient: users["3"] });
channel("dm3", null, "Squad", "group", 0);

const start = Date.now() - 60 * 60 * 1000;
const messages: Record<string, DeckMessage[]> = {};
let nextId = 1000;
function message(
    channelId: string,
    authorId: string,
    content: string,
    minutes: number,
    extra: Partial<DeckMessage> = {}
) {
    const m: DeckMessage = {
        id: String(nextId++),
        channelId,
        author: users[authorId],
        authorName: users[authorId].name,
        content,
        timestamp: start + minutes * 60000,
        edited: false,
        systemIcon: null,
        replyToId: null,
        attachments: [],
        embeds: [],
        stickers: [],
        reactions: [],
        state: "sent",
        mentionsMe: false,
        ...extra
    };
    messages[channelId] = [...(messages[channelId] ?? []), m];
    return m;
}

message("c2", "5", "Pablo se ha unido al servidor", 0, { systemIcon: "👋", content: "" });
message("c2", "2", "¿Alguien ha probado el nuevo update de SteamOS?", 1);
message("c2", "3", "Sí, va mucho más fluido el modo juego 🔥", 3, {
    reactions: [{ key: "🔥", name: "🔥", count: 3, me: true }]
});
message("c2", "3", "Aunque el Bluetooth me sigue dando guerra con los cascos", 3.5);
const tip = message("c2", "4", "A mí me pasaba, se arregla desactivando el **modo de bajo consumo** de Bluetooth", 6);
message("c2", "5", "Pues yo ya tengo Discord en modo juego con mando 😎", 10, { replyToId: tip.id });
message("c2", "6", "Recordatorio: el torneo de **Rocket League** empieza el sábado a las 20:00", 15, {
    embeds: [
        { kind: "rich", title: "Torneo semanal", description: "Inscripciones abiertas en #torneos.", color: "#5865f2" }
    ]
});
message("c2", "2", "@Cristian ¿te apuntas esta noche a Elden Ring?", 20, { mentionsMe: true });
message("c2", "1", "¡Claro! Me conecto a las 22h", 21, { edited: true });
const boss = picture("🗡️", "#2c3e50");
message("c2", "4", "Os dejo la captura del jefe que me ha costado 3 horas", 25, {
    attachments: [
        {
            id: "a1",
            name: "boss.png",
            kind: "image",
            url: boss,
            width: 1280,
            height: 720,
            spoiler: false,
            previewUrl: () => boss
        }
    ],
    reactions: [
        { key: "😮", name: "😮", count: 2, me: false },
        { key: "👏", name: "👏", count: 4, me: true }
    ]
});
message("c2", "3", "Brutal. ¿Qué build llevas?", 27);
message("dm1", "2", "Te paso el link del grupo luego", 30);
message("dm1", "1", "Perfecto, gracias!", 31);
message("c9", "5", "¿Quién tiene el anillo de la luna oscura?", 2);

const state = {
    guildId: "g1" as string | null,
    channelId: "c2" as string | null,
    lastByGuild: { g1: "c2" } as Record<string, string>,
    voice: { channelId: "c5" as string | null, muted: false, deafened: false, streaming: false },
    speaking: new Set(["3"]),
    unread: new Set(["c3", "c7", "dm2", "c9"]),
    mentions: { c3: 1, dm2: 2 } as Record<string, number>
};
const voiceMembers: Record<string, string[]> = { c5: ["1", "3", "4"], c6: ["5"], c10: ["2"] };

// someone is always talking in the preview
setInterval(() => {
    state.speaking = new Set(Math.random() > 0.5 ? ["3"] : ["4", "1"]);
    emit("speaking");
}, 1200);

const notificationListeners = new Set<(n: DeckNotification) => void>();

// ───────────────────────────── stable derived data ─────────────────────────────

const tree: DeckGuildEntry[] = [
    { type: "guild", guild: guilds.g1 },
    { type: "guild", guild: guilds.g2 },
    { type: "folder", id: "f1", name: "Dev", color: "#23a55a", guilds: [guilds.g3, guilds.g5] },
    { type: "guild", guild: guilds.g4 },
    { type: "guild", guild: guilds.g6 }
];

const sectionCache = new Map<string, ChannelSection[]>();
function sections(guildId: string) {
    if (sectionCache.has(guildId)) return sectionCache.get(guildId)!;
    const list = Object.values(channels).filter(c => c.guildId === guildId);
    const byPos = (a: DeckChannel, b: DeckChannel) => a.position - b.position;
    const result: ChannelSection[] = [];
    const orphans = list.filter(c => !c.parentId && c.kind !== "category").sort(byPos);
    if (orphans.length) result.push({ category: null, channels: orphans });
    for (const category of list.filter(c => c.kind === "category").sort(byPos)) {
        result.push({ category, channels: list.filter(c => c.parentId === category.id).sort(byPos) });
    }
    sectionCache.set(guildId, result);
    return result;
}

const dms = [channels.dm1, channels.dm3, channels.dm2];
const typing = { c2: [users["3"]] } as Record<string, DeckUser[]>;
const noTyping: DeckUser[] = [];

function navigate(guildId: string | null, channelId: string | null) {
    state.guildId = guildId;
    state.channelId = channelId;
    if (guildId && channelId) state.lastByGuild[guildId] = channelId;
    if (channelId) {
        state.unread.delete(channelId);
        delete state.mentions[channelId];
    }
    emit("selection", "unread");
}

function renderInline(content: string) {
    return content
        .split(/(\*\*[^*]+\*\*|@\w+)/)
        .map((part, i) =>
            part.startsWith("**")
                ? createElement("strong", { key: i }, part.slice(2, -2))
                : part.startsWith("@")
                  ? createElement("span", { key: i, className: "vd-preview-mention" }, part)
                  : part
        );
}

// ───────────────────────────── sign in ─────────────────────────────
// ?login=1 starts signed out. Password "wrong" fails, "2fa" asks for a code (any code works).

let signedIn = !new URLSearchParams(location.search).has("login");

function fakeQr() {
    const n = 25;
    let rects = "";
    for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
            const finder = (x < 7 || x >= n - 7) && y < 7 ? true : x < 7 && y >= n - 7;
            const on = finder
                ? Math.max(Math.abs((x % (n - 7)) - 3), Math.abs((y % (n - 7)) - 3)) !== 2
                : Math.random() > 0.5;
            if (on) rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
        }
    return `<svg viewBox="0 0 ${n} ${n}" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`;
}

let authState: DeckAuthState = {
    connecting: false,
    qrSvg: fakeQr(),
    qrScanned: null,
    step: "credentials",
    busy: false,
    error: null
};
const authListeners = new Set<() => void>();
function setAuth(patch: Partial<DeckAuthState>) {
    authState = { ...authState, ...patch };
    authListeners.forEach(l => l());
}
function finishSignIn() {
    setAuth({ busy: false, connecting: true });
    setTimeout(() => {
        signedIn = true;
        emit("session");
    }, 1200);
}

const mockAuth: DeckAuth = {
    getState: () => authState,
    subscribe(cb) {
        authListeners.add(cb);
        return () => void authListeners.delete(cb);
    },
    submitPassword(_login, password) {
        setAuth({ busy: true, error: null });
        setTimeout(() => {
            if (password === "wrong") setAuth({ busy: false, error: "Login or password is invalid." });
            else if (password === "2fa") setAuth({ busy: false, step: "code" });
            else finishSignIn();
        }, 900);
        return true;
    },
    submitCode() {
        setAuth({ busy: true, error: null });
        setTimeout(finishSignIn, 700);
        return true;
    },
    reset: () => setAuth({ step: "credentials", error: null, busy: false })
};

// ───────────────────────────── engine ─────────────────────────────

export const mockEngine: DeckEngine = {
    useTopics(topics, getter, deps, isEqual = Object.is) {
        const [, force] = useReducer((x: number) => x + 1, 0);
        const value = getter();
        const last = useRef(value);
        last.current = value;
        useEffect(
            () =>
                listen(topics, () => {
                    if (!isEqual(last.current, getter())) force();
                }),
            deps
        );
        return value;
    },

    host: {
        ready: Promise.resolve(),
        classicRoot: () => document.getElementById("app-mount"),
        findOverlayDialog() {
            const dialogs = document.querySelectorAll<HTMLElement>("#app-mount [role='dialog']");
            return dialogs[dialogs.length - 1] ?? null;
        }
    },

    isLoggedIn: () => signedIn,
    auth: mockAuth,
    logout() {
        signedIn = false;
        setAuth({ connecting: false, step: "credentials", error: null, busy: false });
        emit("session");
    },
    getCurrentUser: () => (signedIn ? me : null),
    getLocale: () => new URLSearchParams(location.search).get("lang") ?? "es",

    getSelectedGuildId: () => state.guildId,
    getSelectedChannelId: () => state.channelId,
    openGuild: id => navigate(id, state.lastByGuild[id] ?? sections(id)[0]?.channels[0]?.id ?? null),
    openHome: () => navigate(null, "dm1"),
    openChannel: id => navigate(channels[id]?.guildId ?? null, id),
    openServiceSettings: () => alert("Discord settings would open here"),

    getGuildTree: () => tree,
    getGuildOrder: () => ["g1", "g2", "g3", "g5", "g4", "g6"],
    getGuild: id => guilds[id] ?? null,
    getChannel: id => channels[id] ?? null,
    getChannelSections: sections,
    getPrivateChannels: () => dms,
    isChannelMuted: id => id === "c1",
    getChannelUnread: id => ({ unread: state.unread.has(id), mentions: state.mentions[id] ?? 0 }),
    getGuildUnread: id => ({ unread: id === "g2" || id === "g3", mentions: id === "g1" ? 1 : id === "g4" ? 5 : 0 }),
    getDMMentionCount: () => dms.reduce((n, c) => n + (state.mentions[c.id] ?? 0), 0),
    getUserStatus: id => ({ 2: "online", 3: "idle", 4: "dnd" } as const)[id] ?? "offline",

    getMessages: id => messages[id] ?? [],
    getMessage: (c, id) => messages[c]?.find(m => m.id === id) ?? null,
    getMessageListState: id => ({ ready: true, hasMoreBefore: id === "c2", loadingMore: false }),
    ensureMessages() {},
    loadOlderMessages: () => false,

    async sendMessage(channelId, content, replyToId) {
        const sent = message(channelId, "1", content, (Date.now() - start) / 60000, {
            replyToId: replyToId ?? null,
            state: "sending"
        });
        emit("messages");
        await new Promise(r => setTimeout(r, 400));
        messages[channelId] = messages[channelId].map(m => (m === sent ? { ...m, state: "sent" } : m));
        emit("messages");
        // a reply, to try notifications
        setTimeout(() => {
            message(channelId, "3", "jaja 👍", (Date.now() - start) / 60000);
            emit("messages");
            notificationListeners.forEach(cb =>
                cb({
                    channelId,
                    kind: "mention",
                    title: "Dani · #general",
                    body: "jaja 👍",
                    iconUrl: users["3"].avatarUrl()
                })
            );
        }, 2500);
    },

    async toggleReaction(channelId, messageId, emoji) {
        messages[channelId] = messages[channelId].map(m => {
            if (m.id !== messageId) return m;
            const existing = m.reactions.find(r => r.key === emoji);
            const reactions = existing
                ? m.reactions
                      .map(r => (r.key === emoji ? { ...r, me: !r.me, count: r.count + (r.me ? -1 : 1) } : r))
                      .filter(r => r.count > 0)
                : [...m.reactions, { key: emoji, name: emoji, count: 1, me: true }];
            return { ...m, reactions };
        });
        emit("messages");
        return true;
    },

    notifyTyping() {},
    getTypingUsers: id => typing[id] ?? noTyping,
    renderMarkdown: content => renderInline(content),

    getSelfVoice: () => state.voice,
    getVoiceParticipants: id =>
        (voiceMembers[id] ?? []).map(uid => ({
            user: users[uid],
            muted: uid === "4" || (uid === "1" && state.voice.muted),
            deafened: uid === "1" && state.voice.deafened,
            streaming: uid === "3"
        })),
    isSpeaking: id => state.speaking.has(id),

    joinVoice(id) {
        for (const k in voiceMembers) voiceMembers[k] = voiceMembers[k].filter(u => u !== "1");
        voiceMembers[id] = [...(voiceMembers[id] ?? []), "1"];
        state.voice = { ...state.voice, channelId: id };
        emit("voice");
    },
    leaveVoice() {
        for (const k in voiceMembers) voiceMembers[k] = voiceMembers[k].filter(u => u !== "1");
        state.voice = { ...state.voice, channelId: null };
        emit("voice");
    },
    toggleMute() {
        state.voice = { ...state.voice, muted: !state.voice.muted };
        emit("voice", "media");
    },
    toggleDeafen() {
        state.voice = { ...state.voice, deafened: !state.voice.deafened };
        emit("voice", "media");
    },
    async startScreenShare() {
        state.voice = { ...state.voice, streaming: true };
        emit("voice");
        return true;
    },
    stopScreenShare() {
        state.voice = { ...state.voice, streaming: false };
        emit("voice");
    },

    onNotification(cb) {
        notificationListeners.add(cb);
        return () => void notificationListeners.delete(cb);
    },
    onSessionChange: () => () => {}
};

// ───────────────────────────── platform ─────────────────────────────

let settings: DeckSettings = { mode: "always" };
try {
    settings = { ...settings, ...JSON.parse(localStorage.getItem("vd-preview-settings") ?? "{}") };
} catch {}

export const mockPlatform: DeckPlatform = {
    env: { isGameMode: true, isGamescope: true, isSteam: true, forcedByCli: false },
    openKeyboard: async () => (console.log("[steam] open keyboard"), true),
    closeKeyboard: async () => {},
    pointer(kind, x, y) {
        if (kind === "click") (document.elementFromPoint(x, y) as HTMLElement | null)?.click();
    },
    loadSettings: () => settings,
    saveSettings(s) {
        settings = s;
        try {
            localStorage.setItem("vd-preview-settings", JSON.stringify(s));
        } catch {}
    },
    log: (...args) => console.log("[gamepad UI]", ...args),
    error: (...args) => console.error("[gamepad UI]", ...args)
};

(window as any).__deckPreview = { state, emit, messages, message };

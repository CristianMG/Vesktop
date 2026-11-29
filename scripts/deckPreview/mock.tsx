/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * A fake Discord engine for developing the gamepad UI without Discord: fake stores, users, servers and messages.
 * Only what src/renderer/deck/engine/discord.ts touches is implemented.
 */

// oxlint-disable

import * as React from "react";
import { createRoot } from "react-dom/client";

const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

const svgAvatar = (text: string, color: string, round = false) =>
    "data:image/svg+xml," +
    encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' rx='${round ? 48 : 0}' fill='${color}'/><text x='48' y='60' font-size='40' font-family='sans-serif' font-weight='700' fill='white' text-anchor='middle'>${text}</text></svg>`
    );

const palette = ["#e67e22", "#9b59b6", "#1abc9c", "#e74c3c", "#3498db", "#f1c40f", "#2ecc71", "#ff6b81"];
const users: Record<string, any> = {};
const mkUser = (id: string, username: string, globalName: string, i: number, bot = false) =>
    (users[id] = { id, username, globalName, bot, avatar: null, _color: palette[i % palette.length] });
const me = mkUser("1", "cristian", "Cristian", 4);
mkUser("2", "laura", "Laura", 0);
mkUser("3", "dani", "Dani", 1);
mkUser("4", "marta", "Marta", 2);
mkUser("5", "pablo", "Pablo", 3);
mkUser("6", "botty", "Carl-bot", 5, true);

const guilds: Record<string, any> = {
    g1: { id: "g1", name: "Steam Deck España", icon: null },
    g2: { id: "g2", name: "Elden Ring Co-op", icon: null },
    g3: { id: "g3", name: "Linux Gaming", icon: null },
    g4: { id: "g4", name: "Amigos", icon: null },
    g5: { id: "g5", name: "Indie Devs", icon: null },
    g6: { id: "g6", name: "Retro", icon: null }
};
const guildIcons: Record<string, string> = Object.fromEntries(
    Object.keys(guilds).map((id, i) => [
        id,
        svgAvatar(
            guilds[id].name
                .split(" ")
                .map((w: string) => w[0])
                .join("")
                .slice(0, 3),
            palette[(i + 2) % 8]
        )
    ])
);

const channels: Record<string, any> = {};
const ch = (
    id: string,
    guild_id: string | null,
    name: string,
    type: number,
    position: number,
    parent_id: string | null = null,
    extra: any = {}
) =>
    (channels[id] = {
        id,
        guild_id,
        name,
        type,
        position,
        parent_id,
        topic: extra.topic ?? null,
        recipients: extra.recipients,
        icon: null
    });

ch("c-cat1", "g1", "General", 4, 0);
ch("c-cat2", "g1", "Voz", 4, 1);
ch("c-cat3", "g1", "Juegos", 4, 2);
ch("c1", "g1", "bienvenida", 5, 0, "c-cat1");
ch("c2", "g1", "general", 0, 1, "c-cat1", { topic: "Charla general sobre la Deck, juegos y lo que surja" });
ch("c3", "g1", "ayuda-steamos", 0, 2, "c-cat1");
ch("c4", "g1", "capturas", 0, 3, "c-cat1");
ch("c5", "g1", "Sala principal", 2, 0, "c-cat2");
ch("c6", "g1", "Jugando", 2, 1, "c-cat2");
ch("c7", "g1", "ofertas", 0, 0, "c-cat3");
ch("c8", "g1", "foro-builds", 15, 1, "c-cat3");
ch("c9", "g2", "general", 0, 0);
ch("c10", "g2", "Partida", 2, 1);
for (const g of ["g3", "g4", "g5", "g6"]) ch(`${g}-gen`, g, "general", 0, 0);
ch("dm1", null, "", 1, 0, null, { recipients: ["2"] });
ch("dm2", null, "", 1, 0, null, { recipients: ["3"] });
ch("dm3", null, "Squad", 3, 0, null, { recipients: ["2", "4", "5"] });

const t0 = Date.now() - 1000 * 60 * 60;
const messages: Record<string, any[]> = {};
let mid = 1000;
const msg = (channel_id: string, author: string, content: string, minutes: number, extra: any = {}) => {
    const m = {
        id: String(mid++),
        channel_id,
        author: users[author],
        content,
        timestamp: new Date(t0 + minutes * 60000),
        type: 0,
        attachments: [],
        embeds: [],
        reactions: [],
        ...extra
    };
    (messages[channel_id] ??= []).push(m);
    return m;
};
msg("c2", "2", "¿Alguien ha probado el nuevo update de SteamOS?", 1);
msg("c2", "3", "Sí, va mucho más fluido el modo juego 🔥", 3, {
    reactions: [{ emoji: { name: "🔥" }, count: 3, me: true }]
});
msg("c2", "3", "Aunque el Bluetooth me sigue dando guerra con los cascos", 3.5);
const first = msg(
    "c2",
    "4",
    "A mí me pasaba, se arregla desactivando el **modo de bajo consumo** de Bluetooth en los ajustes de desarrollador",
    6
);
msg("c2", "5", "Pues yo ya tengo Discord en modo juego con mando 😎 sin tocar el ratón", 10, {
    messageReference: { channel_id: "c2", message_id: first.id }
});
msg("c2", "6", "Recordatorio: el torneo de **Rocket League** empieza el sábado a las 20:00", 15, {
    embeds: [
        {
            rawTitle: "Torneo semanal",
            rawDescription: "Inscripciones abiertas en #torneos. Premio: un juego de la tienda.",
            color: 0x5865f2
        }
    ]
});
msg("c2", "2", "@Cristian ¿te apuntas esta noche a Elden Ring?", 20, { mentioned: true });
msg("c2", "1", "¡Claro! Me conecto a las 22h", 21);
msg("c2", "4", "Os dejo la captura del jefe que me ha costado 3 horas", 25, {
    attachments: [
        {
            id: "a1",
            filename: "boss.png",
            content_type: "image/png",
            width: 1280,
            height: 720,
            url: svgAvatar("🗡️", "#2c3e50"),
            proxy_url: svgAvatar("🗡️", "#2c3e50")
        }
    ],
    reactions: [
        { emoji: { name: "😮" }, count: 2, me: false },
        { emoji: { name: "👏" }, count: 4, me: true }
    ]
});
msg("c2", "3", "Brutal. ¿Qué build llevas?", 27);
msg("dm1", "2", "Te paso el link del grupo luego", 30);
msg("dm1", "1", "Perfecto, gracias!", 31);
msg("c9", "5", "¿Quién tiene el anillo de la luna oscura?", 2);

const state = {
    guildId: "g1" as string | null,
    channelId: "c2" as string | null,
    lastByGuild: { g1: "c2" } as Record<string, string>,
    voiceChannelId: "c5" as string | null,
    mute: false,
    deaf: false,
    speaking: new Set(["3"])
};
setInterval(() => {
    state.speaking = new Set(Math.random() > 0.5 ? ["3"] : ["4", "1"]);
    emit();
}, 1200);

const voiceStates: Record<string, string[]> = { c5: ["1", "3", "4"], c6: ["5"], c10: ["2"] };
const unread: Record<string, number> = { c3: 0, c7: 0, dm2: 2, "g2-x": 0 };
const unreadSet = new Set(["c3", "c7", "dm2", "c9"]);

const Store = (o: any) => o;

const Common: any = {
    React,
    ...React,
    createRoot,
    useStateFromStores(_stores: any[], mapper: () => any) {
        const [, force] = React.useReducer((x: number) => x + 1, 0);
        React.useEffect(() => {
            listeners.add(force);
            return () => void listeners.delete(force);
        }, []);
        return mapper();
    },
    AuthenticationStore: Store({ getId: () => "1" }),
    UserStore: Store({ getCurrentUser: () => me, getUser: (id: string) => users[id] }),
    GuildStore: Store({ getGuild: (id: string) => guilds[id] }),
    SortedGuildStore: Store({
        getGuildFolders: () => [
            { guildIds: ["g1"], folderId: null },
            { guildIds: ["g2"], folderId: null },
            { guildIds: ["g3", "g5"], folderId: 7, folderName: "Dev", folderColor: 0x23a55a },
            { guildIds: ["g4"], folderId: null },
            { guildIds: ["g6"], folderId: null }
        ],
        getFlattenedGuildIds: () => ["g1", "g2", "g3", "g5", "g4", "g6"]
    }),
    ChannelStore: Store({ getChannel: (id: string) => channels[id], getBasicChannel: (id: string) => channels[id] }),
    GuildChannelStore: Store({
        getChannels(guildId: string) {
            const list = Object.values(channels).filter(c => c.guild_id === guildId);
            const wrap = (c: any) => ({ channel: c, comparator: c.position });
            return {
                4: list.filter(c => c.type === 4).map(wrap),
                SELECTABLE: list.filter(c => [0, 5, 15].includes(c.type)).map(wrap),
                VOCAL: list.filter(c => c.type === 2).map(wrap)
            };
        },
        getDefaultChannel: (guildId: string) =>
            Object.values(channels).find(c => c.guild_id === guildId && c.type === 0)
    }),
    SelectedGuildStore: Store({ getGuildId: () => state.guildId }),
    SelectedChannelStore: Store({
        getChannelId: (guildId?: string | null) =>
            guildId === undefined ? state.channelId : guildId === null ? "dm1" : state.lastByGuild[guildId],
        getVoiceChannelId: () => state.voiceChannelId
    }),
    NavigationRouter: {
        transitionTo(path: string) {
            const [, , g, c] = path.split("/");
            state.guildId = g === "@me" ? null : g;
            state.channelId = c ?? null;
            if (state.guildId && c) state.lastByGuild[state.guildId] = c;
            if (c) unreadSet.delete(c);
            emit();
        },
        transitionToGuild(g: string, c?: string) {
            this.transitionTo(`/channels/${g}/${c ?? Common.GuildChannelStore.getDefaultChannel(g)?.id}`);
        }
    },
    SettingsRouter: { openUserSettings: () => {} },
    MessageStore: Store({
        getMessages: (id: string) => ({
            _array: messages[id] ?? [],
            ready: true,
            hasMoreBefore: id === "c2",
            loadingMore: false
        }),
        getMessage: (c: string, m: string) => messages[c]?.find(x => x.id === m)
    }),
    MessageActions: { fetchMessages: () => {}, jumpToPresent: () => {} },
    Parser: {
        parse: (content: string) =>
            content.split(/(\*\*[^*]+\*\*|@\w+)/).map((part, i) =>
                part.startsWith("**")
                    ? React.createElement("strong", { key: i }, part.slice(2, -2))
                    : part.startsWith("@")
                      ? React.createElement(
                            "span",
                            {
                                key: i,
                                style: {
                                    background: "rgb(88 101 242 / 30%)",
                                    color: "#c9cdfb",
                                    borderRadius: 3,
                                    padding: "0 2px"
                                }
                            },
                            part
                        )
                      : part
            )
    },
    PresenceStore: Store({ getStatus: (id: string) => ({ 2: "online", 3: "idle", 4: "dnd" })[id] ?? "offline" }),
    PrivateChannelSortStore: Store({ getPrivateChannelIds: () => ["dm1", "dm3", "dm2"] }),
    ReadStateStore: Store({
        hasUnread: (id: string) => unreadSet.has(id),
        getMentionCount: (id: string) => (id === "dm2" ? 2 : id === "c3" ? 1 : (unread[id] ?? 0))
    }),
    RelationshipStore: Store({ isBlocked: () => false }),
    RestAPI: {
        put: async ({ url }: any) => react(url, true),
        del: async ({ url }: any) => react(url, false)
    },
    TypingStore: Store({ getTypingUsers: (id: string) => (id === "c2" ? { "3": Date.now() } : {}) }),
    UserGuildSettingsStore: Store({
        isChannelMuted: (_g: any, c: string) => c === "c1",
        isMuted: () => false,
        isSuppressEveryoneEnabled: () => false
    }),
    VoiceStateStore: Store({
        getVoiceStatesForChannel: (c: string) =>
            Object.fromEntries((voiceStates[c] ?? []).map(u => [u, { userId: u }])),
        getVoiceStateForChannel: (c: string, u: string) => ({
            userId: u,
            selfMute: u === "4" || (u === "1" && state.mute),
            selfDeaf: u === "1" && state.deaf,
            selfStream: u === "3"
        })
    }),
    MediaEngineStore: Store({ isSelfMute: () => state.mute, isSelfDeaf: () => state.deaf }),
    ChannelActionCreators: {
        selectVoiceChannel(id: string | null) {
            for (const k in voiceStates) voiceStates[k] = voiceStates[k].filter(u => u !== "1");
            state.voiceChannelId = id;
            if (id) (voiceStates[id] ??= []).push("1");
            emit();
        }
    },
    IconUtils: {
        getUserAvatarURL: (u: any) => svgAvatar(u.globalName[0], u._color, true),
        getGuildIconURL: ({ id }: any) => guildIcons[id],
        getChannelIconURL: () => undefined
    },
    FluxDispatcher: { subscribe: () => {}, unsubscribe: () => {} },
    GuildMemberStore: { getNick: () => null, getMember: () => null },
    LocaleStore: { locale: "es-ES" }
};

function react(url: string, add: boolean) {
    const [, , c, , m, , e] = url.split("/");
    const message = messages[c].find(x => x.id === m);
    const emoji = decodeURIComponent(e);
    const r = message.reactions.find((x: any) => x.emoji.name === emoji);
    if (add) {
        if (r) {
            r.count++;
            r.me = true;
        } else message.reactions.push({ emoji: { name: emoji }, count: 1, me: true });
    } else if (r) {
        r.count--;
        r.me = false;
        if (!r.count) message.reactions.splice(message.reactions.indexOf(r), 1);
    }
    messages[c] = [...messages[c]];
    emit();
}

const lazyProps: Record<string, any> = {
    toggleSelfMute: {
        toggleSelfMute: () => ((state.mute = !state.mute), emit()),
        toggleSelfDeaf: () => ((state.deaf = !state.deaf), emit())
    },
    startTyping: { startTyping: () => {}, stopTyping: () => {} }
};
const lazyStores: Record<string, any> = {
    GuildReadStateStore: {
        hasUnread: (g: string) => g === "g2" || g === "g3",
        getMentionCount: (g: string) => (g === "g1" ? 1 : g === "g4" ? 5 : 0)
    },
    SpeakingStore: { isSpeaking: (u: string) => state.speaking.has(u) }
};

class ErrorBoundary extends React.Component<any, { error: any }> {
    state: { error: any } = { error: null };
    static getDerivedStateFromError(error: any) {
        return { error };
    }
    render() {
        if (this.state.error) {
            console.error(this.state.error);
            return React.createElement("pre", { style: { color: "red" } }, String(this.state.error?.stack));
        }
        return this.props.children;
    }
}

(window as any).Vencord = {
    Webpack: {
        Common,
        findByPropsLazy: (p: string) => lazyProps[p],
        findStoreLazy: (n: string) => lazyStores[n],
        onceReady: Promise.resolve()
    },
    Util: {
        Logger: class {
            log = console.log;
            error = console.error;
            warn = console.warn;
        },
        sendMessage(channelId: string, { content }: any) {
            msg(channelId, "1", content, (Date.now() - t0) / 60000);
            messages[channelId] = [...messages[channelId]];
            emit();
        }
    },
    Components: { ErrorBoundary }
};

const settings: any = { gamepadUi: { mode: "always" } };
(window as any).VesktopNative = {
    app: { getVersion: () => "preview" },
    settings: { get: () => settings, set: () => {} },
    deck: {
        getEnvironment: () => ({ isGameMode: true, isGamescope: true, isSteam: true, forcedByCli: false }),
        openKeyboard: async () => (console.log("[steam] open keyboard"), true),
        closeKeyboard: async () => {},
        setFullscreen: async () => {}
    }
};

(window as any).__mock = { state, emit, messages, msg };

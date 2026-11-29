/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { engine } from "../engine/engine";
import { useSelectedGuildId } from "../engine/hooks";
import { useSelectedChannelId } from "../engine/hooks";
import { t } from "../i18n";
import { activeLayer, focusZone, recoverFocus, rememberFocus, zoneOf } from "../input/focus";
import { Gamepad } from "../input/gamepad";
import { useEffect, useRef, useState } from "../react";
import { deckSettingsStore, dismissToast, Hints, ui } from "../state";
import { Chat, ChatHandle } from "./Chat";
import { HintBar, Toasts, TopBar } from "./Chrome";
import { useDeckActions } from "./Focusable";
import { DeckSettingsScreen, MainMenu, ProfileScreen } from "./Menu";
import { Rail } from "./Rail";
import { Sidebar } from "./Sidebar";
import { showVoiceRoom, VoiceRoom } from "./VoiceRoom";

/** Zone to go back to with B, like walking back up a hierarchy */
const BACK: Record<string, string> = {
    room: "channels",
    composer: "messages",
    messages: "channels",
    voice: "channels",
    channels: "rail"
};

export function App({ rootEl }: { rootEl: HTMLElement }) {
    const selectedGuild = useSelectedGuildId();
    const [browsing, setBrowsing] = useState<string | null>(selectedGuild);
    const [menu, setMenu] = useState<null | "main" | "settings" | "profile">(null);
    const [zone, setZone] = useState<string | null>(null);
    const scale = deckSettingsStore.use(s => s.scale);
    const view = ui.use(s => s.view);
    const selectedChannel = useSelectedChannelId();
    const firstSelection = useRef(true);

    // a channel opened elsewhere (notification, link, the voice room's text button) takes over the right panel
    useEffect(() => {
        if (firstSelection.current) {
            firstSelection.current = false;
            return;
        }
        ui.set({ view: { kind: "chat" } });
    }, [selectedChannel]);
    const focusLayout = deckSettingsStore.use(s => s.focusLayout);
    const appRef = useRef<HTMLDivElement>(null);
    const chat = useRef<ChatHandle | null>(null);
    const root = () => appRef.current ?? rootEl;

    // the sidebar follows the real selection when it changes elsewhere (links, notifications…)
    useEffect(() => setBrowsing(selectedGuild), [selectedGuild]);

    // track the zone that has focus, for layout and hints
    useEffect(() => {
        const onFocus = (e: FocusEvent) => {
            const el = e.target as HTMLElement;
            if (!el.closest("[data-vd-layer]")) setZone(zoneOf(el));
            rememberFocus(el);
        };
        // the focused element can vanish (re-render, channel switch): don't leave focus on <body>
        let pending = 0;
        const onFocusOut = () => {
            cancelAnimationFrame(pending);
            pending = requestAnimationFrame(() => {
                const { active, foreignDialog } = ui.get();
                if (!active || foreignDialog) return;
                const current = document.activeElement;
                if (!current || current === document.body || !rootEl.contains(current)) recoverFocus(root());
            });
        };
        rootEl.addEventListener("focusin", onFocus);
        rootEl.addEventListener("focusout", onFocusOut);
        return () => {
            rootEl.removeEventListener("focusin", onFocus);
            rootEl.removeEventListener("focusout", onFocusOut);
        };
    }, []);

    // initial focus: the open chat if there is one, otherwise the server list
    useEffect(() => {
        const id = setTimeout(() => {
            if (!rootEl.contains(document.activeElement) || document.activeElement === rootEl) {
                const first = engine.getSelectedChannelId() ? "messages" : "rail";
                if (!focusZone(root(), first, { scroll: "none" })) focusZone(root(), "rail");
            }
        }, 50);
        return () => clearTimeout(id);
    }, []);

    // right stick: smooth scrolling of whatever is under focus
    useEffect(
        () =>
            Gamepad.onScroll((_dx, dy, dt) => {
                if (!ui.get().active) return;
                const layer = activeLayer(root());
                const active = document.activeElement as HTMLElement | null;
                const target =
                    (active && layer.contains(active)
                        ? active.closest<HTMLElement>("[data-vd-scroll], .vd-sidebar-scroll, .vd-rail")
                        : null) ?? layer.querySelector<HTMLElement>("[data-vd-scroll]");
                target?.scrollBy({ top: dy * dt * 1.6 });
            }),
        []
    );

    const cycleGuild = (dir: 1 | -1) => {
        const ids = [null, ...engine.getGuildOrder()];
        const idx = ids.indexOf(engine.getSelectedGuildId());
        const next = ids[(idx + dir + ids.length) % ids.length];
        if (next) engine.openGuild(next);
        else engine.openHome();
        setBrowsing(next);
        // keep focus where the user is reading; only refresh the sidebar zone
        if (zoneOf(document.activeElement) === "rail") requestAnimationFrame(() => focusZone(root(), "rail"));
    };

    useDeckActions(appRef, {
        B: () => {
            // walk up the hierarchy, skipping zones with nothing to focus (e.g. an empty chat)
            let back = BACK[zoneOf(document.activeElement) ?? ""];
            while (back) {
                if (focusZone(root(), back)) return;
                back = BACK[back];
            }
            return false;
        },
        X: () => chat.current?.focusComposer(true),
        LB: () => cycleGuild(-1),
        RB: () => cycleGuild(1),
        LT: () => chat.current?.scrollPage(-1),
        RT: () => chat.current?.scrollPage(1),
        START: e => {
            if (!e.long) setMenu("main");
        },
        SELECT: e => {
            if (!e.long) engine.toggleMute();
        },
        R3: () => {
            const latest = ui.get().toasts.at(-1);
            if (latest?.channelId) {
                engine.openChannel(latest.channelId);
                dismissToast(latest.id);
                setTimeout(() => focusZone(root(), "messages"), 80);
            }
        }
    });

    const globalHints: Hints = {
        B: zone && BACK[zone] ? t("back") : undefined,
        X: t("write"),
        LB: t("servers"),
        RB: t("servers"),
        START: t("menu"),
        SELECT: t("mute")
    };
    delete globalHints.RB; // one "servers" hint is enough, LB/RB share it visually

    const reading = focusLayout && (zone === "messages" || zone === "composer");

    return (
        <div
            ref={appRef}
            className="vd-app"
            data-zone={zone ?? undefined}
            data-reading={reading ? "" : undefined}
            style={{ "--vd-scale": scale } as any}
        >
            <TopBar browsing={browsing} />
            <div className="vd-main">
                <Rail browsing={browsing} onBrowse={setBrowsing} root={root} />
                <Sidebar guildId={browsing} root={root} />
                {view.kind === "voice" ? (
                    <VoiceRoom
                        channelId={view.channelId}
                        onOpenText={id => {
                            ui.set({ view: { kind: "chat" } });
                            engine.openChannel(id);
                            setTimeout(() => {
                                if (!focusZone(root(), "messages")) focusZone(root(), "composer");
                            }, 80);
                        }}
                    />
                ) : (
                    <Chat handle={chat} />
                )}
            </div>
            <HintBar global={globalHints} />
            <Toasts
                onOpen={id => {
                    engine.openChannel(id);
                    setTimeout(() => focusZone(root(), "messages"), 80);
                }}
            />
            {menu === "main" && (
                <MainMenu
                    onClose={() => setMenu(null)}
                    onSettings={() => setMenu("settings")}
                    onProfile={() => setMenu("profile")}
                    onVoiceRoom={id => {
                        setMenu(null);
                        showVoiceRoom(id);
                    }}
                />
            )}
            {menu === "profile" && <ProfileScreen onClose={() => setMenu("main")} />}

            {menu === "settings" && <DeckSettingsScreen onClose={() => setMenu("main")} />}
        </div>
    );
}

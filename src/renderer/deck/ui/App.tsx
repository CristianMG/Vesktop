/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useEffect, useRef, useState, useStateFromStores } from "@vencord/types/webpack/common";

import { getFlatGuildIds, openChannel, openGuild, openHome, Stores, toggleMute } from "../engine/discord";
import { t } from "../i18n";
import { activeLayer, focusZone, recoverFocus, rememberFocus, zoneOf } from "../input/focus";
import { Gamepad } from "../input/gamepad";
import { deckSettingsStore, dismissToast, Hints, ui } from "../state";
import { Chat, ChatHandle } from "./Chat";
import { HintBar, Toasts, TopBar } from "./Chrome";
import { useDeckActions } from "./Focusable";
import { DeckSettingsScreen, MainMenu } from "./Menu";
import { Rail } from "./Rail";
import { Sidebar } from "./Sidebar";

/** Zone to go back to with B, like walking back up a hierarchy */
const BACK: Record<string, string> = {
    composer: "messages",
    messages: "channels",
    voice: "channels",
    channels: "rail"
};

export function App({ rootEl }: { rootEl: HTMLElement }) {
    const selectedGuild = useStateFromStores(
        [Stores.SelectedGuildStore],
        () => Stores.SelectedGuildStore.getGuildId() ?? null
    );
    const [browsing, setBrowsing] = useState<string | null>(selectedGuild);
    const [menu, setMenu] = useState<null | "main" | "settings">(null);
    const [zone, setZone] = useState<string | null>(null);
    const scale = deckSettingsStore.use(s => s.scale);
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
                const first = Stores.SelectedChannelStore.getChannelId() ? "messages" : "rail";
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
        const ids = [null, ...getFlatGuildIds()];
        const idx = ids.indexOf(Stores.SelectedGuildStore.getGuildId() ?? null);
        const next = ids[(idx + dir + ids.length) % ids.length];
        if (next) openGuild(next);
        else openHome();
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
            if (!e.long) toggleMute();
        },
        R3: () => {
            const latest = ui.get().toasts.at(-1);
            if (latest?.channelId) {
                openChannel(latest.channelId);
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
            <TopBar />
            <div className="vd-main">
                <Rail browsing={browsing} onBrowse={setBrowsing} root={root} />
                <Sidebar guildId={browsing} root={root} />
                <Chat handle={chat} />
            </div>
            <HintBar global={globalHints} />
            <Toasts
                onOpen={id => {
                    openChannel(id);
                    setTimeout(() => focusZone(root(), "messages"), 80);
                }}
            />
            {menu === "main" && <MainMenu onClose={() => setMenu(null)} onSettings={() => setMenu("settings")} />}
            {menu === "settings" && <DeckSettingsScreen onClose={() => setMenu("main")} />}
        </div>
    );
}

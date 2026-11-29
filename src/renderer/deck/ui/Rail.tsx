/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { engine } from "../engine/engine";
import { useDMMentionCount, useGuildTree, useGuildUnread, useSelectedGuildId } from "../engine/hooks";
import type { DeckGuild, DeckGuildEntry } from "../engine/types";
import { t } from "../i18n";
import { focusZone } from "../input/focus";
import { useState } from "../react";
import { Focusable } from "./Focusable";
import { DiscordLogo } from "./icons";

export interface RailProps {
    /** guild whose channels the sidebar shows; null = home */
    browsing: string | null;
    onBrowse: (guildId: string | null) => void;
    root: () => HTMLElement;
}

export function Badge({ mentions, unread }: { mentions: number; unread: boolean }) {
    if (mentions > 0) return <span className="vd-badge">{mentions > 99 ? "99+" : mentions}</span>;
    if (unread) return <span className="vd-pip" />;
    return null;
}

function GuildIcon({ guild, size }: { guild: DeckGuild; size?: number }) {
    const icon = guild.iconUrl(size);
    return icon ? <img src={icon} alt="" /> : <span className="vd-rail-acronym">{guild.acronym}</span>;
}

function GuildButton({
    guild,
    browsing,
    selected,
    onBrowse,
    root
}: {
    guild: DeckGuild;
    browsing: boolean;
    selected: boolean;
    onBrowse: (id: string) => void;
    root: () => HTMLElement;
}) {
    const { mentions, unread } = useGuildUnread(guild.id);

    return (
        <Focusable
            className="vd-rail-item"
            selected={selected}
            data-browsing={browsing ? "" : undefined}
            aria-label={guild.name}
            preferred={selected}
            onFocus={() => onBrowse(guild.id)}
            onActivate={() => {
                engine.openGuild(guild.id);
                requestAnimationFrame(() => focusZone(root(), "channels"));
            }}
            hints={{ A: t("open") }}
        >
            <GuildIcon guild={guild} />
            <Badge mentions={mentions} unread={unread && !selected} />
        </Focusable>
    );
}

function folderOf(tree: DeckGuildEntry[], guildId: string | null) {
    const folder = tree.find(e => e.type === "folder" && e.guilds.some(g => g.id === guildId));
    return folder?.type === "folder" ? folder.id : null;
}

export function Rail({ browsing, onBrowse, root }: RailProps) {
    const tree = useGuildTree();
    const selectedGuild = useSelectedGuildId();
    const dmMentions = useDMMentionCount();
    // the folder holding the open server starts expanded
    const [openFolders, setOpenFolders] = useState<Set<string>>(
        () => new Set([folderOf(tree, selectedGuild)].filter(Boolean) as string[])
    );

    const toggleFolder = (id: string) =>
        setOpenFolders(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const guildButton = (guild: DeckGuild) => (
        <GuildButton
            key={guild.id}
            guild={guild}
            browsing={browsing === guild.id}
            selected={selectedGuild === guild.id}
            onBrowse={onBrowse}
            root={root}
        />
    );

    return (
        <nav
            className="vd-rail"
            data-vd-zone="rail"
            data-vd-linear=""
            data-vd-right="channels"
            aria-label={t("servers")}
        >
            <Focusable
                className="vd-rail-item vd-rail-home"
                selected={!selectedGuild}
                preferred={!selectedGuild}
                data-browsing={browsing === null ? "" : undefined}
                aria-label={t("home")}
                onFocus={() => onBrowse(null)}
                onActivate={() => {
                    engine.openHome();
                    requestAnimationFrame(() => focusZone(root(), "channels"));
                }}
                hints={{ A: t("open") }}
            >
                <DiscordLogo />
                <Badge mentions={dmMentions} unread={false} />
            </Focusable>

            <div className="vd-rail-separator" />

            {tree.map(entry => {
                if (entry.type === "guild") return guildButton(entry.guild);
                const open = openFolders.has(entry.id);
                return (
                    <div
                        key={entry.id}
                        className="vd-rail-folder"
                        data-open={open ? "" : undefined}
                        style={{ "--vd-folder-color": entry.color ?? undefined } as any}
                    >
                        <Focusable
                            className="vd-rail-item vd-rail-folder-button"
                            aria-label={entry.name ?? entry.guilds.map(g => g.name).join(", ")}
                            onActivate={() => toggleFolder(entry.id)}
                            hints={{ A: open ? t("close") : t("open") }}
                        >
                            <span className="vd-folder-grid">
                                {entry.guilds.slice(0, 4).map(g => {
                                    const icon = g.iconUrl(32);
                                    return icon ? (
                                        <img key={g.id} src={icon} alt="" />
                                    ) : (
                                        <span key={g.id}>{g.acronym[0]}</span>
                                    );
                                })}
                            </span>
                        </Focusable>
                        {open && entry.guilds.map(guildButton)}
                    </div>
                );
            })}
        </nav>
    );
}

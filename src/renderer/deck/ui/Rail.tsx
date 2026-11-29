/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useState, useStateFromStores } from "@vencord/types/webpack/common";

import {
    getGuildTree,
    Guild,
    guildAcronym,
    guildIconUrl,
    GuildReadStateStore,
    guildUnread,
    getPrivateChannels,
    channelUnread,
    openGuild,
    openHome,
    Stores
} from "../engine/discord";
import { t } from "../i18n";
import { focusZone } from "../input/focus";
import { Focusable } from "./Focusable";

export interface RailProps {
    /** guild whose channels the sidebar shows; null = home */
    browsing: string | null;
    onBrowse: (guildId: string | null) => void;
    root: () => HTMLElement;
}

function Badge({ mentions, unread }: { mentions: number; unread: boolean }) {
    if (mentions > 0) return <span className="vd-badge">{mentions > 99 ? "99+" : mentions}</span>;
    if (unread) return <span className="vd-pip" />;
    return null;
}

function GuildButton({
    guild,
    browsing,
    selected,
    onBrowse,
    root
}: {
    guild: Guild;
    browsing: boolean;
    selected: boolean;
    onBrowse: (id: string) => void;
    root: () => HTMLElement;
}) {
    const { mentions, unread } = useStateFromStores(
        [GuildReadStateStore],
        () => guildUnread(guild.id),
        [guild.id],
        (a, b) => a.mentions === b.mentions && a.unread === b.unread
    );
    const icon = guildIconUrl(guild);

    return (
        <Focusable
            className="vd-rail-item"
            selected={selected}
            data-browsing={browsing ? "" : undefined}
            aria-label={guild.name}
            preferred={selected}
            onFocus={() => onBrowse(guild.id)}
            onActivate={() => {
                openGuild(guild.id);
                requestAnimationFrame(() => focusZone(root(), "channels"));
            }}
            hints={{ A: t("open") }}
        >
            {icon ? <img src={icon} alt="" /> : <span className="vd-rail-acronym">{guildAcronym(guild.name)}</span>}
            <Badge mentions={mentions} unread={unread && !selected} />
            <span className="vd-rail-tooltip">{guild.name}</span>
        </Focusable>
    );
}

export function Rail({ browsing, onBrowse, root }: RailProps) {
    const tree = useStateFromStores([Stores.SortedGuildStore, Stores.GuildStore], getGuildTree);
    const selectedGuild = useStateFromStores([Stores.SelectedGuildStore], () => Stores.SelectedGuildStore.getGuildId());
    const dmMentions = useStateFromStores([Stores.ReadStateStore, Stores.PrivateChannelSortStore], () =>
        getPrivateChannels().reduce((n, c) => n + channelUnread(c.id).mentions, 0)
    );
    const [openFolders, setOpenFolders] = useState<Set<string>>(new Set());

    const toggleFolder = (id: string) =>
        setOpenFolders(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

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
                    openHome();
                    requestAnimationFrame(() => focusZone(root(), "channels"));
                }}
                hints={{ A: t("open") }}
            >
                <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden>
                    <path
                        fill="currentColor"
                        d="M19.73 4.87a18.2 18.2 0 0 0-4.6-1.44c-.21.4-.4.8-.58 1.21-1.69-.25-3.4-.25-5.1 0-.18-.41-.37-.82-.59-1.2-1.6.27-3.14.75-4.6 1.43A19.04 19.04 0 0 0 .96 17.7a18.43 18.43 0 0 0 5.63 2.87c.46-.62.86-1.28 1.2-1.98-.65-.25-1.29-.55-1.9-.92.17-.12.32-.24.47-.37 3.58 1.7 7.7 1.7 11.28 0l.46.37c-.6.36-1.25.67-1.9.92.35.7.75 1.35 1.2 1.98 2.03-.63 3.94-1.6 5.64-2.87.47-4.87-.78-9.09-3.3-12.83ZM8.3 15.12c-1.1 0-2-1.02-2-2.27 0-1.24.88-2.26 2-2.26s2.02 1.02 2 2.26c0 1.25-.89 2.27-2 2.27Zm7.4 0c-1.1 0-2-1.02-2-2.27 0-1.24.88-2.26 2-2.26s2.02 1.02 2 2.26c0 1.25-.88 2.27-2 2.27Z"
                    />
                </svg>
                <Badge mentions={dmMentions} unread={false} />
                <span className="vd-rail-tooltip">{t("home")}</span>
            </Focusable>

            <div className="vd-rail-separator" />

            {tree.map(entry =>
                entry.type === "guild" ? (
                    <GuildButton
                        key={entry.guild.id}
                        guild={entry.guild}
                        browsing={browsing === entry.guild.id}
                        selected={selectedGuild === entry.guild.id}
                        onBrowse={onBrowse}
                        root={root}
                    />
                ) : (
                    <div
                        key={entry.id}
                        className="vd-rail-folder"
                        data-open={openFolders.has(entry.id) ? "" : undefined}
                        style={
                            {
                                "--vd-folder-color": entry.color
                                    ? `#${entry.color.toString(16).padStart(6, "0")}`
                                    : undefined
                            } as any
                        }
                    >
                        <Focusable
                            className="vd-rail-item vd-rail-folder-button"
                            aria-label={entry.name ?? t("folder")}
                            onActivate={() => toggleFolder(entry.id)}
                            hints={{ A: openFolders.has(entry.id) ? t("close") : t("open") }}
                        >
                            <span className="vd-folder-grid">
                                {entry.guilds.slice(0, 4).map(g => {
                                    const icon = guildIconUrl(g, 32);
                                    return icon ? (
                                        <img key={g.id} src={icon} alt="" />
                                    ) : (
                                        <span key={g.id}>{guildAcronym(g.name)[0]}</span>
                                    );
                                })}
                            </span>
                            <span className="vd-rail-tooltip">
                                {entry.name ?? entry.guilds.map(g => g.name).join(", ")}
                            </span>
                        </Focusable>
                        {openFolders.has(entry.id) &&
                            entry.guilds.map(guild => (
                                <GuildButton
                                    key={guild.id}
                                    guild={guild}
                                    browsing={browsing === guild.id}
                                    selected={selectedGuild === guild.id}
                                    onBrowse={onBrowse}
                                    root={root}
                                />
                            ))}
                    </div>
                )
            )}
        </nav>
    );
}

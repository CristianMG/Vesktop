/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * In-app notifications.
 *
 * SteamOS Game Mode has no desktop notification server, so the service's own system notifications are never seen
 * there. The engine decides which messages deserve one (DMs, mentions, mute settings…); we show them as toasts.
 * They are only visible while Vesktop is the focused app: Steam has no API for a non-Steam app to post into its
 * notification tray.
 */

import { engine } from "./engine/engine";
import { t } from "./i18n";
import { Gamepad } from "./input/gamepad";
import { deckSettingsStore, pushToast, ui } from "./state";

export function startNotifications() {
    return engine.onNotification(n => {
        const { active } = ui.get();
        if (!active || !deckSettingsStore.get().toasts) return;
        // already reading it
        if (engine.getSelectedChannelId() === n.channelId && document.hasFocus()) return;

        pushToast({
            title: n.title,
            body: n.body || t("newMessage"),
            icon: n.iconUrl,
            channelId: n.channelId,
            accent: n.kind
        });
        if (deckSettingsStore.get().haptics) Gamepad.rumble("notify");
    });
}

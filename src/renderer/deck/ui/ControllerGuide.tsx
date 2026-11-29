/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useEffect, useState } from "@vencord/types/webpack/common";

import { t } from "../i18n";
import { Gamepad } from "../input/gamepad";
import { ui } from "../state";

/**
 * In Game Mode Steam decides what the app receives. With a mouse/keyboard template (Steam's default for many non-Steam
 * shortcuts) no controller ever reaches us, only emulated keys and mouse. We can't change that from inside the app, so
 * when we see input but no controller we explain how to fix it.
 */
export function ControllerGuide() {
    const controller = ui.use(s => s.controller);
    const env = ui.use(s => s.env);
    const [show, setShow] = useState(false);

    useEffect(() => {
        if (controller || !env.isGameMode) {
            setShow(false);
            return;
        }
        const onInput = () => {
            if (!Gamepad.family) setShow(true);
        };
        const timer = setTimeout(() => window.addEventListener("mousemove", onInput, { once: true }), 4000);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("mousemove", onInput);
        };
    }, [controller, env.isGameMode]);

    if (!show) return null;

    return (
        <div className="vd-controller-guide" role="alert">
            <h2>🎮 {t("noController")}</h2>
            <p>{t("controllerHelp")}</p>
            <ol>
                <li>Steam ▸ {t("controllerSettings")}</li>
                <li>{t("controllerStep2")}</li>
                <li>{t("controllerStep3")}</li>
            </ol>
            <button type="button" className="vd-button" onClick={() => setShow(false)}>
                {t("close")}
            </button>
        </div>
    );
}

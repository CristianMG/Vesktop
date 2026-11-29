/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React, useEffect, useLayoutEffect, useRef } from "@vencord/types/webpack/common";

import { focusElement, focusFirst, recoverFocus } from "../input/focus";
import { Actions, useDeckActions } from "./Focusable";

export interface LayerProps {
    onClose: () => void;
    className?: string;
    /** extra actions for the whole layer, e.g. LB/RB to switch tabs */
    actions?: Actions;
    children: React.ReactNode;
    label?: string;
    /** "sheet" slides from the right, "center" is a dialog, "full" covers everything */
    variant?: "sheet" | "center" | "full";
}

/** A modal surface. Traps focus, closes with B, and gives focus back to where it was when closed */
export function Layer({ onClose, className, actions, children, label, variant = "center" }: LayerProps) {
    const ref = useRef<HTMLDivElement>(null);
    const previous = useRef<HTMLElement | null>(null);

    useDeckActions(ref, { B: () => onClose(), ...actions });

    useLayoutEffect(() => {
        previous.current = document.activeElement as HTMLElement | null;
        if (ref.current && !ref.current.contains(document.activeElement)) focusFirst(ref.current);
        return () => {
            const prev = previous.current;
            const root = ref.current?.closest<HTMLElement>("#vd-root");
            requestAnimationFrame(() => {
                if (prev?.isConnected && prev !== document.body) focusElement(prev, { scroll: "none" });
                else if (root) recoverFocus(root);
            });
        };
    }, []);

    // children may render their focusables a frame later (async data)
    useEffect(() => {
        const id = requestAnimationFrame(() => {
            if (ref.current && !ref.current.contains(document.activeElement)) focusFirst(ref.current);
        });
        return () => cancelAnimationFrame(id);
    }, []);

    return (
        <div
            className={`vd-layer-backdrop vd-layer-${variant}`}
            onClick={e => e.target === e.currentTarget && onClose()}
        >
            <div ref={ref} className={`vd-layer ${className ?? ""}`} data-vd-layer="" role="dialog" aria-label={label}>
                {children}
            </div>
        </div>
    );
}

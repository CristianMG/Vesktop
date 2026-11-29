/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React, useEffect, useRef } from "@vencord/types/webpack/common";

import { t } from "../i18n";
import { focusElement } from "../input/focus";
import type { DeckButton } from "../input/gamepad";
import { DeckButtonEvent } from "../input/router";
import { Hints, ui } from "../state";

/** Return false to let the button bubble up to the parent layer / global handler */
export type ActionHandler = (e: DeckButtonEvent["detail"]) => boolean | void;
export type Actions = Partial<Record<DeckButton, ActionHandler>>;

/** Attach gamepad actions to any element. They run when the element (or a child) has focus */
export function useDeckActions(ref: React.RefObject<HTMLElement | null>, actions: Actions | undefined) {
    const latest = useRef(actions);
    latest.current = actions;

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const listener = (e: Event) => {
            const ev = e as DeckButtonEvent;
            const handler = latest.current?.[ev.detail.button];
            if (!handler) return;
            if (handler(ev.detail) !== false) {
                e.preventDefault();
                e.stopPropagation();
            }
        };
        el.addEventListener("vd-button", listener);
        return () => el.removeEventListener("vd-button", listener);
    }, []);
}

export interface FocusableProps extends Omit<React.HTMLAttributes<HTMLElement>, "onFocus"> {
    as?: "button" | "div" | "li" | "article";
    onActivate?: () => void;
    actions?: Actions;
    hints?: Hints;
    /** focused first when entering its zone */
    preferred?: boolean;
    /** take focus on mount */
    autoFocus?: boolean;
    disabled?: boolean;
    selected?: boolean;
    onFocus?: () => void;
    focusRef?: React.Ref<HTMLElement>;
}

export function Focusable({
    as = "button",
    onActivate,
    actions,
    hints,
    preferred,
    autoFocus,
    disabled,
    selected,
    onFocus,
    focusRef,
    className,
    children,
    ...rest
}: FocusableProps) {
    const ref = useRef<HTMLElement | null>(null);

    useDeckActions(ref, {
        ...actions,
        A:
            actions?.A ??
            (onActivate
                ? () => {
                      onActivate();
                  }
                : undefined)
    });

    useEffect(() => {
        if (autoFocus && ref.current) focusElement(ref.current, { scroll: "none" });
    }, []);

    const allHints: Hints = { ...(onActivate ? { A: t("select") } : {}), ...hints };

    const setRef = (el: HTMLElement | null) => {
        ref.current = el;
        if (typeof focusRef === "function") focusRef(el);
        else if (focusRef) (focusRef as React.MutableRefObject<HTMLElement | null>).current = el;
    };

    const Tag = as as any;
    return (
        <Tag
            {...rest}
            ref={setRef}
            className={`vd-focusable ${className ?? ""}`}
            data-vd-focus=""
            data-vd-preferred={preferred ? "" : undefined}
            data-selected={selected ? "" : undefined}
            tabIndex={as === "button" ? undefined : -1}
            type={as === "button" ? "button" : undefined}
            disabled={as === "button" ? disabled : undefined}
            aria-disabled={disabled || undefined}
            onFocus={(e: React.FocusEvent) => {
                if (e.target !== e.currentTarget) return;
                ui.set({ focusHints: allHints });
                onFocus?.();
            }}
            onClick={(e: React.MouseEvent) => {
                // touch screen / mouse support
                if (disabled) return;
                rest.onClick?.(e as any);
                if (!e.defaultPrevented) onActivate?.();
            }}
        >
            {children}
        </Tag>
    );
}

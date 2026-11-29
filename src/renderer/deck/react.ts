/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// The only place the gamepad UI gets React from. In Vesktop it is Discord's own copy, exposed by Vencord
// (JSX is compiled to it as well, see scripts/build/injectReact.mjs).
export {
    createRoot,
    React,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useReducer,
    useRef,
    useState
} from "@vencord/types/webpack/common";

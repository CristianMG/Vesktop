/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React } from "../react";

interface Props {
    onError: (error: unknown) => void;
    children: React.ReactNode;
}

type BoundaryClass = new (props: Props) => React.Component<Props, { failed: boolean }>;
let Boundary: BoundaryClass | undefined;

// React is Discord's copy and does not exist yet when this module is evaluated, so the class is created lazily
function getBoundary(): BoundaryClass {
    return (Boundary ??= class extends React.Component<Props, { failed: boolean }> {
        state = { failed: false };

        static getDerivedStateFromError() {
            return { failed: true };
        }

        componentDidCatch(error: unknown) {
            this.props.onError(error);
        }

        render() {
            return this.state.failed ? null : this.props.children;
        }
    });
}

/** Renders nothing on error and reports it, so the caller can fall back to the classic UI */
export function ErrorBoundary(props: Props) {
    const Impl = getBoundary();
    return <Impl {...props} />;
}

/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// In Vesktop, React comes from Discord through Vencord (src/renderer/deck/react.ts and the JSX factory).
// The preview provides the same globals from a regular React install. Must be imported first.

import * as React from "react";
import { createRoot } from "react-dom/client";

(window as any).Vencord = { Webpack: { Common: { React, createRoot, ...React } } };

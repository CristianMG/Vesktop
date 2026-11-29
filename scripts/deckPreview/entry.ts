/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./shim";
import { startDeck } from "../../src/renderer/deck/boot";
import { mockEngine, mockPlatform } from "./mockEngine";

startDeck(mockEngine, mockPlatform);

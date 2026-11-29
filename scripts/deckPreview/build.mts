/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Builds the gamepad UI against a fake Discord (mock.tsx) into dist/deck-preview/index.html.
 * Open it in Chromium, plug in a controller (or use the keyboard: arrows, Enter, Esc, [ ], PgUp/PgDn, F10, F8, F9).
 *
 * React normally comes from Discord at runtime, so it is installed into a git-ignored cache here instead of being a
 * project dependency: no lockfile changes, nothing extra to merge from upstream.
 */

import { execFileSync } from "child_process";
import { copyFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

import { build, BuildOptions, context } from "esbuild";

import vencordDep from "../build/vencordDep.mjs";

const here = import.meta.dirname;
const cache = join(here, ".cache");
const out = join(here, "../../dist/deck-preview");

if (!existsSync(join(cache, "node_modules/react-dom"))) {
    console.log("Installing React for the preview into scripts/deckPreview/.cache …");
    mkdirSync(cache, { recursive: true });
    execFileSync(
        "npm",
        ["install", "--prefix", cache, "--no-save", "--no-package-lock", "react@19.2.0", "react-dom@19.2.0"],
        {
            stdio: "inherit"
        }
    );
}

mkdirSync(out, { recursive: true });
copyFileSync(join(here, "index.html"), join(out, "index.html"));

const options: BuildOptions = {
    entryPoints: [join(here, "entry.ts")],
    bundle: true,
    outfile: join(out, "preview.js"),
    format: "iife",
    sourcemap: "inline",
    tsconfig: join(here, "../../tsconfig.json"),
    inject: [join(here, "../build/injectReact.mjs")],
    jsxFactory: "VencordCreateElement",
    jsxFragment: "VencordFragment",
    plugins: [vencordDep],
    nodePaths: [join(cache, "node_modules")],
    logLevel: "info"
};

if (process.argv.includes("--watch")) {
    await (await context(options)).watch();
    console.log(`Watching. Open ${join(out, "index.html")}`);
} else {
    await build(options);
    console.log(`Open ${join(out, "index.html")}`);
}

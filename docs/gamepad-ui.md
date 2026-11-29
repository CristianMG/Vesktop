# Gamepad UI (SteamOS Game Mode)

A second interface for Vesktop, designed for a controller and a TV or handheld screen first: SteamOS Game Mode on the
Steam Deck, Steam Big Picture, a living-room PC. It is not a skin. It is its own UI with its own navigation model,
running on top of Discord's unmodified client.

- [Principles](#principles)
- [How it works](#how-it-works)
- [Controls](#controls)
- [SteamOS integration: what is possible and what is not](#steamos-integration-what-is-possible-and-what-is-not)
- [Developing](#developing)
- [Keeping up with upstream](#keeping-up-with-upstream)
- [Roadmap](#roadmap)

## Principles

1. **Discord is the engine, untouched.** The web client keeps running underneath with its networking, voice, read
   states, settings and notification logic. We never reimplement any of it; we read its stores and call its actions.
   When Discord ships a change, Vencord's update is usually all that is needed.
2. **The UI never sees Discord.** It talks to a `DeckEngine` interface with its own data model (`DeckMessage`,
   `DeckChannel`…). Discord is one implementation of it, in
   [`src/renderer/deck/engine/discord/`](../src/renderer/deck/engine/discord/): Vencord-maintained APIs first, lazy
   finds by property name second, **no regex patches** against Discord's code, and every call guarded so a missing
   function disables one feature instead of the UI. If a Discord update breaks something, those two files are the only
   place to look. A lint rule enforces the boundary (see [Layers](#layers)).
3. **Never a dead end.** Anything the gamepad UI doesn't cover is one button combo away: **View + Menu** (or **F9**)
   switches to the classic UI and back, and the controller keeps working there (see below). A crash in the gamepad UI
   falls back to the classic UI on its own.
4. **Minimal footprint in upstream files.** Everything lives in new files (`deck.ts`, `deck/`). Upstream files only get
   a handful of one-line hooks, listed in [Keeping up with upstream](#keeping-up-with-upstream).

## How it works

```
 Steam Input ──► virtual XInput pad ──► Gamepad API ─┐
 keyboard / Steam keyboard ──────────────────────────┤
                                                     ▼
                                    input/gamepad.ts  (polling, repeat, stick → d-pad, long press, rumble)
                                                     ▼
                                    input/router.ts   ("vd-button" DOM event on the focused element, bubbling)
                       ┌─────────────────────────────┴───────────────────────────┐
                our UI is up                                        Discord dialog / classic UI
                       ▼                                                          ▼
       Focusable / Layer / App handlers                         input/focus.ts in "foreign" mode:
       input/focus.ts spatial navigation                        spatial nav over any focusable element,
       (zones, layers, per-zone memory)                         A = click, B = Escape
                       ▼
               ui/*.tsx  ──►  engine/hooks.ts  ──►  DeckEngine  ◄── engine/discord/  ──►  Discord stores / router (hidden client)
                                                                ◄── scripts/deckPreview/mockEngine.ts  (fake data)
```

- `#app-mount` (Discord) stays laid out but `visibility: hidden`; our UI is rendered in `#vd-root` above it.
  Navigating uses Discord's own router, so the hidden client opens the channel, fetches messages and acks read states
  exactly as if the user had clicked.
- When Discord opens a dialog (a confirmation, a captcha, an "are you sure"), only that dialog becomes visible on top
  of our dimmed UI, and the controller drives it. When it closes, focus returns to where it was.
- Signed out, our own sign-in screen (`ui/SignIn.tsx`) is shown: the QR code first (no typing), then email and
  password and the two-factor code with the Steam keyboard. Discord's login page keeps running hidden underneath and
  does the real work (`engine/discord/auth.ts`). A captcha shows as a Discord dialog driven by a controller pointer
  (`input/pointer.ts`, trusted clicks from the main process).
- UI state lives in `data-vd-*` attributes on `<html>`, never in its classes: Discord rewrites `class` at will.
- The right panel shows what is picked in the channel column: a text channel's chat, or a voice channel's room
  (`ui/VoiceRoom.tsx`, ours alone: Discord has no such page). `ui.view` holds that choice; a channel opened elsewhere
  (notification, link) takes the panel back to its chat.
- Screen sharing in Game Mode: the engine starts Discord's web Go Live (desktop source from `getDisplayMedia`, then
  `STREAM_START`). Under gamescope, `src/main/deck.ts` makes Chromium capture through the ScreenCast portal and skips
  the desktop picker; `packaging/steamos/gamescope-screencast/` answers with gamescope's output through a GStreamer
  bridge (gamescope 3.17 + NVIDIA crashes when a client renegotiates its stream's buffers).
- First launch and startup errors (before the gamepad UI exists) are controller-driven too: `static/views/gamepad-nav.js`.

### Layers

| Layer          | Files                                                                                 | May depend on                               |
| -------------- | ------------------------------------------------------------------------------------- | ------------------------------------------- |
| UI             | `ui/*`                                                                                | hooks, engine interface, core, `react.ts`   |
| Core           | `input/*`, `state.ts`, `i18n.ts`, `notifications.ts`, `boot.tsx`                      | engine & platform interfaces, `react.ts`    |
| Interfaces     | `engine/types.ts`, `engine/engine.ts`, `engine/hooks.ts`, `platform/platform.ts`      | nothing                                     |
| Implementation | `engine/discord/*`                                                                    | Discord through Vencord                     |
| Implementation | `platform/vesktop.ts`                                                                 | Vesktop (`VesktopNative`, settings, logger) |
| Wiring         | `index.ts` (plugs Discord + Vesktop into `boot.tsx`), `react.ts` (React from Discord) | everything                                  |

`src/renderer/deck/.oxlintrc.json` makes `pnpm lint` fail when anything outside the implementation and wiring files
imports `@vencord/*`, Vesktop's renderer settings or logger, or uses the `Vencord` / `VesktopNative` globals.

**The model is the trade-off.** It is shaped for what the UI shows (an author's display name already resolved, an
attachment that knows how to build a preview URL, `hasChat` instead of channel type numbers), so components stay
simple and expressive. The only rich rendering delegated to the engine is `renderMarkdown`, because reimplementing
Discord's markdown (mentions, custom emoji, spoilers, code blocks) would be a maintenance burden of its own.

Performance: Discord records are immutable, so the Discord engine converts each record once and caches the result in
a `WeakMap`; unchanged data keeps the same identity and React skips it. Hooks re-render only when their result
changes.

### When Discord changes something

| Symptom                                | Look at                                                                 |
| -------------------------------------- | ----------------------------------------------------------------------- |
| a field is empty or wrong in the UI    | `engine/discord/models.ts` (conversion of that object)                  |
| an action does nothing (mute, typing…) | `engine/discord/index.ts`, the `findByPropsLazy` / `findStoreLazy` used |
| the UI doesn't update                  | `TOPIC_STORES` in `engine/discord/index.ts`                             |
| Discord dialogs don't show on top      | `host.findOverlayDialog` in `engine/discord/index.ts`                   |
| everything is broken                   | Vencord itself; update it first                                         |

### Files

| Path                                    | What                                                               |
| --------------------------------------- | ------------------------------------------------------------------ |
| `src/shared/deck.ts`                    | IPC channel names, settings and environment types                  |
| `src/main/deck.ts`                      | Main process: environment detection, Steam keyboard, fullscreen    |
| `src/preload/deck.ts`                   | `VesktopNative.deck`                                               |
| `src/renderer/deck/index.ts`            | Vesktop entry: Discord engine + Vesktop platform → `boot.tsx`      |
| `src/renderer/deck/boot.tsx`            | Generic bootstrap: mounting, switching UIs, overlay dialogs, login |
| `src/renderer/deck/engine/types.ts`     | The UI's data model                                                |
| `src/renderer/deck/engine/engine.ts`    | `DeckEngine` and `DeckHost` interfaces                             |
| `src/renderer/deck/engine/hooks.ts`     | The hooks components use to read data                              |
| `src/renderer/deck/engine/discord/`     | Discord implementation (`index.ts`) and conversions (`models.ts`)  |
| `src/renderer/deck/platform/`           | `DeckPlatform` interface and the Vesktop implementation            |
| `src/renderer/deck/input/*`             | Controller input, spatial focus, routing                           |
| `src/renderer/deck/ui/*`                | The interface                                                      |
| `src/renderer/deck/notifications.ts`    | In-app toasts                                                      |
| `src/renderer/deck/state.ts`, `i18n.ts` | Small stores, settings, strings (en, es)                           |
| `scripts/deckPreview/*`                 | A fake engine and platform to develop the UI without Discord       |

## Controls

| Button             | Action                                                                      |
| ------------------ | --------------------------------------------------------------------------- |
| D-pad / left stick | Move focus (holding repeats and accelerates)                                |
| A                  | Select / open. On a message: reactions & actions. On a voice channel: join  |
| B                  | Back: composer → messages → channels → servers. Closes menus                |
| X                  | Write a message (opens the Steam keyboard)                                  |
| Y                  | Contextual: reply to a message, open the text chat of a voice channel, send |
| L1 / R1 (LB / RB)  | Previous / next server                                                      |
| L2 / R2 (LT / RT)  | Page up / down in the chat                                                  |
| Right stick        | Smooth scroll                                                               |
| R3                 | Open the latest notification                                                |
| View               | Mute / unmute                                                               |
| Menu               | Menu: voice controls, gamepad UI settings, Discord settings, classic UI     |
| View + Menu        | Switch between the gamepad UI and the classic Discord UI                    |

The bottom bar always shows what each button does for the focused element, with glyphs matching the controller
(Xbox, PlayStation, Nintendo, Steam Deck; auto-detected or chosen in settings).

Keyboard equivalents (for desktop development, or Steam layouts that map to keys): arrows, Enter, Esc/Backspace,
`[` `]`, PgUp/PgDn, F8 (View), F10 (Menu), F9 (switch UI).

### Starting it

- Automatically in SteamOS Game Mode (setting "Start in gamepad UI": only in Game Mode / always / never).
- `vesktop --gamepad-ui` forces it anywhere, e.g. as a Big Picture shortcut on a desktop.
- F9 at any time.

## SteamOS integration: what is possible and what is not

Status legend: ✅ done · 🧪 done, needs checking on a real Deck · 🛠️ possible, not done yet · ❌ not possible (and why)

| Topic                                           | Status | Notes                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------- | :----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Detect Game Mode                                |   ✅   | `SteamOS=1`, `SteamGamepadUI=1`, `XDG_CURRENT_DESKTOP=gamescope` (existing upstream helper)                                                                                                                                                                                                                                           |
| Full screen in Game Mode                        |   ✅   | Upstream already does it                                                                                                                                                                                                                                                                                                              |
| Controller input                                |   🧪   | Gamepad API reads the virtual pad Steam Input creates. **Requires a Gamepad controller template for the shortcut**; with a mouse/keyboard template no controller reaches the app. We detect that case and show how to switch. Upstream's mouse-emulation layout prompt is skipped while the gamepad UI can be used.                   |
| Apply the right controller layout automatically |   🛠️   | `steam://controllerconfig/<appid>/<layoutId>` works (upstream uses it for its mouse layout). Needs an official "Vesktop gamepad UI" community layout to be published once, then its id goes in `src/main/utils/steamOS.ts`.                                                                                                           |
| Steam on-screen keyboard                        |   🧪   | Opened with `steam://open/keyboard` on X / when entering the message box. Automatic popup on focus stays disabled (upstream sets `GTK_IM_MODULE=None` because it spams Steam until it crashes).                                                                                                                                       |
| Touch screen                                    |   ✅   | Every element is a real button; touch and mouse work alongside the controller                                                                                                                                                                                                                                                         |
| Rumble                                          |   🧪   | `vibrationActuator` "dual-rumble" for navigation ticks, edges, notifications. Depends on Steam forwarding force feedback to the physical controller. Can be turned off.                                                                                                                                                               |
| Battery & clock in the UI                       |   🧪   | Steam hides its status bar while an app is focused, so we show them. Battery uses `navigator.getBattery()` (UPower).                                                                                                                                                                                                                  |
| Links                                           |   ✅   | Upstream opens them in Steam's overlay browser in Game Mode                                                                                                                                                                                                                                                                           |
| Notifications while Vesktop is focused          |   ✅   | In-app toasts for DMs and mentions, respecting mutes and Discord's rules; R3 opens them; rumble                                                                                                                                                                                                                                       |
| System notifications in Game Mode               |   ❌   | Game Mode has no desktop notification daemon; Steam only shows its own notifications. There is no public API for a non-Steam app to post to Steam's notification tray. A Decky Loader plugin could (see roadmap).                                                                                                                     |
| Notifications while a game is in front          |   ❌   | Same reason. Sound still plays if Vesktop keeps running.                                                                                                                                                                                                                                                                              |
| Voice chat while playing a game                 | ❌/🛠️  | Game Mode runs **one** "game" at a time: launching a game from Steam asks to quit Vesktop when Vesktop itself was launched as a non-Steam game. Workarounds: start Vesktop outside Steam's game tracking (e.g. a systemd user service started from Desktop Mode) so it keeps running in the background with voice; or a Decky plugin. |
| Voice controls while a game is in front         |   🛠️   | Vesktop already accepts `--run-shortcut toggleMute`, `toggleDeafen`, `pushToTalk:down/up`, `disconnectFromVoiceChannel` over its IPC socket. A Decky plugin in the Quick Access Menu could call those.                                                                                                                                |
| Steam / QAM buttons                             |   ❌   | Reserved by Steam, never reach apps                                                                                                                                                                                                                                                                                                   |
| Rich presence of the running game               |   ✅   | Upstream arRPC; Steam games that use Discord RPC show up                                                                                                                                                                                                                                                                              |
| Screen sharing in Game Mode                     |   🛠️   | Gamescope exposes a PipeWire stream; upstream's picker isn't controller friendly yet                                                                                                                                                                                                                                                  |
| Flatpak                                         |   🧪   | The Gamepad API needs access to `/dev/input`; the Vesktop Flatpak has to keep `--device=all` (or `input`)                                                                                                                                                                                                                             |

## Developing

```bash
pnpm deck:preview            # builds dist/deck-preview/index.html with a fake Discord
pnpm deck:preview --watch
```

Open the file in Chromium. A connected controller works, and so does the keyboard (`?lang=en` for English). The
preview runs the real UI with `scripts/deckPreview/mockEngine.ts`, a second `DeckEngine` with fake servers, folders,
channels, voice, DMs, messages with replies, embeds, reactions, typing and notifications. Having two engines also keeps
the interface honest: a UI feature that needs a new engine method must add it to both. React is installed into a git-ignored cache by the
script, so the project gets no new dependencies.

Against real Discord:

```bash
pnpm start -- --gamepad-ui
```

## Keeping up with upstream

Upstream files touched, all one-liners or close:

| File                           | Change                                                                    |
| ------------------------------ | ------------------------------------------------------------------------- |
| `src/main/main.ts`             | `import "./deck";`                                                        |
| `src/main/cli.ts`              | `--gamepad-ui` option                                                     |
| `src/main/mainWindow.ts`       | skip the mouse-emulation Steam layout prompt unless the gamepad UI is off |
| `src/preload/VesktopNative.ts` | `deck: DeckNative`                                                        |
| `src/renderer/index.ts`        | `import "./deck";`                                                        |
| `src/shared/settings.d.ts`     | `gamepadUi?: DeckSettings`                                                |
| `package.json`, `.gitignore`   | `deck:preview` script and its cache                                       |

Plus `src/renderer/deck/.oxlintrc.json`, a nested lint config that only applies to the gamepad UI.

After merging upstream: `pnpm test` (lint, format, types) and `pnpm deck:preview` for a quick look, then a session
against real Discord. If something in the UI stops working, see [When Discord changes something](#when-discord-changes-something).

## Roadmap

**Done in this first iteration:** servers & folders, DMs, channel list with unread/mention state and voice occupants,
reading chat with Discord's own markdown renderer (mentions, emoji, spoilers, code), images/embeds/stickers,
replies, quick reactions, image viewer with zoom, sending messages with the Steam keyboard, typing indicators, voice
join/leave/mute/deafen with speaking indicators, in-app notifications, main menu, settings (size, rumble, glyphs,
toasts, keyboard, reading layout, start mode), Discord dialogs and the login screen driven by the controller, crash
fallback, English and Spanish.

Next, in rough order:

1. **Validate on a Steam Deck** in Game Mode: controller template, Steam keyboard, rumble, battery, performance.
2. **Publish the official Steam Input layout** and apply it automatically like upstream does.
3. **Emoji & GIF picker** built for the controller (recent / favourites first), and full emoji reactions.
4. **Friends & presence** screen, user profiles, start a DM or call from a profile.
5. **Threads and forums** (today they fall back to the classic UI).
6. **Voice screen:** participant grid with video and streams, per-user volume, device selection, push-to-talk on a
   trigger.
7. **Background voice in Game Mode:** documented service setup, and a **Decky Loader companion plugin** for voice
   controls and notifications in the Quick Access Menu.
8. Screen sharing picker for the controller (gamescope PipeWire stream).
9. Search, pins, mentions inbox.
10. More languages.

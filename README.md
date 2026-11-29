# Vesktop for SteamOS (gamepad UI)

A fork of [Vesktop](https://github.com/Vencord/Vesktop) that adds a **controller-first interface for Discord**, built
for SteamOS / Bazzite **Game Mode**, Steam Big Picture and living-room PCs: everything works with a gamepad, on a TV,
without a mouse or keyboard.

It is not a skin. It is a separate interface with its own navigation and look, running on top of Discord's
unmodified web client: Discord stays loaded underneath as the engine (connection, voice, messages, notifications) and
the gamepad UI reads its data and calls its actions. Anything the gamepad UI doesn't cover is one button combo away:
**View + Menu** (or **F9**) switches to the classic Discord UI and back.

## What works

| Area           | In the gamepad UI                                                                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign in        | Own screen: QR code to scan with your phone (no typing), or email/password and 2FA with the Steam keyboard. Captchas are solved with a controller-driven pointer |
| Servers & chat | Server rail, channels, DMs, unread markers, messages with replies, embeds, reactions, writing with the Steam keyboard                                            |
| Voice          | The right panel shows the voice room (who is there and talking), join, mute, deafen, hang up                                                                     |
| Screen sharing | In Game Mode it shares what is on screen (your game) through gamescope, with no window picker                                                                    |
| Account        | Profile card, log out, Discord's own settings opened on top and driven with the controller                                                                       |
| First launch   | Setup and error screens driven with the controller, full screen                                                                                                  |
| TV             | Sized from the screen height; on 4K screens Discord's own screens are zoomed to look like 1080p                                                                  |

Spanish and English. In Game Mode (or with `--gamepad-ui`) the gamepad UI starts on its own; it can be set to
always/never in its settings.

## Installing on SteamOS / Bazzite

1. Build a Linux package (see [Building from Source](#building-from-source)), e.g. `pnpm package:dir`, and copy
   `dist/linux-unpacked` to the machine.
2. In Desktop Mode, add the `vesktop` binary to Steam as a non-Steam game (launch options: `--gamepad-ui` if you want
   it forced on). Start it from Game Mode.
3. For screen sharing in Game Mode, install the gamescope portal backend once, as your user (nothing goes to `/usr`,
   desktop sessions are not affected):

    ```sh
    ./packaging/steamos/gamescope-screencast/install.sh          # install
    ./packaging/steamos/gamescope-screencast/install.sh --remove # uninstall
    ```

## How it works

```
 Discord web client (hidden, untouched)  ◄──  engine/discord  ◄──  gamepad UI (React)  ◄──  controller / Steam Input
        voice · messages · notifications       stores & actions       src/renderer/deck/ui      Gamepad API, keyboard
```

- **`src/renderer/deck/`**: the gamepad UI. It only talks to a `DeckEngine` interface; Discord is one implementation
  (`engine/discord/`), a fake engine (`scripts/deckPreview/`) is another, used to develop the UI in a browser.
- **`src/main/deck.ts`**: Game Mode detection, Steam keyboard, TV zoom, Chromium switches for gamescope.
- **`packaging/steamos/gamescope-screencast/`**: a small xdg-desktop-portal ScreenCast backend. gamescope publishes its
  output as a PipeWire stream (the one Steam uses for recording); the backend hands it to Discord through a GStreamer
  bridge that protects gamescope from format renegotiations, which crash it with NVIDIA drivers.

Full design notes, controls and how to keep up with upstream Vesktop: **[docs/gamepad-ui.md](docs/gamepad-ui.md)**.

```sh
pnpm deck:preview          # the gamepad UI with fake data, in a browser (?login=1 for the sign-in screen)
pnpm start -- --gamepad-ui # against real Discord
```

## Known limitations

- Screen sharing sends no game audio yet (needs `venmic`, built on Linux).
- With NVIDIA, frames reach Chromium through shared memory instead of DMA-BUF, and video is encoded on the CPU.
- Steam overlays (menu, keyboard) shown during a game are part of the shared screen: gamescope shares the whole output.
- If gamescope's own capture stream ever fails, it stays off until Game Mode restarts; the UI says so.
- No "Stream <game>" suggestion yet (game detection).

---

# Vesktop

Vesktop is a custom Discord desktop app

**Main features**:

- Vencord preinstalled
- Much more lightweight and faster than the official Discord app
- Linux Screenshare with sound & wayland
- Much better privacy, since Discord has no access to your system
- Global keybinds, including push to talk (see [Global Keybinds](#global-keybinds))

![](https://github.com/Vencord/Vesktop/assets/45497981/8608a899-96a9-4027-9725-2cb02ba189fd)
![](https://github.com/Vencord/Vesktop/assets/45497981/8701e5de-52c4-4346-a990-719cb971642e)

## Installing

Visit https://vesktop.dev/install

## Global Keybinds

Configure them in the Vesktop settings, or from Discord's Keybinds and Voice & Video settings.

- **Windows, Linux (X11)**: Bind any keys or mouse buttons in the Vesktop keybind settings
- **macOS**: Same as above, but Vesktop needs the Accessibility permission
- **Linux (Wayland)**: Wayland doesn't let apps listen to global input. Enable global shortcuts in the Vesktop keybind settings and assign them in your system settings. This requires a desktop that supports the GlobalShortcuts portal, like GNOME or KDE

You can also trigger actions from other programs, for example your compositor's keybinds:

```sh
vesktop --run-shortcut toggleMute
# Append :down or :up to only press or release, e.g. for push to talk
vesktop --run-shortcut pushToTalk:down
vesktop --run-shortcut pushToTalk:up
```

For lower latency, send the same commands as lines to the socket at `$XDG_RUNTIME_DIR/vesktop.sock`:

```sh
echo "run-shortcut pushToTalk:down" | socat - UNIX-CONNECT:$XDG_RUNTIME_DIR/vesktop.sock
```

Run `vesktop --help` to see all actions.

## Building from Source

You need to have the following dependencies installed:

- [Git](https://git-scm.com/downloads)
- [Node.js](https://nodejs.org/en/download)
- pnpm: `npm install --global pnpm`

Packaging will create builds in the dist/ folder

```sh
git clone https://github.com/Vencord/Vesktop
cd Vesktop

# Install Dependencies
pnpm i

# Either run it without packaging
pnpm start

# Or package (will build packages for your OS)
pnpm package

# Or only build the Linux Pacman package
pnpm package --linux pacman

# Or package to a directory only
pnpm package:dir
```

## Building LibVesktop from Source

This is a small C++ helper library Vesktop uses on Linux to emit D-Bus events. By default, prebuilt binaries for x64 and arm64 are used.

If you want to build it from source:

1. Install build dependencies:
    - Debian/Ubuntu: `apt install build-essential python3 curl pkg-config libglib2.0-dev`
    - Fedora: `dnf install @c-development @development-tools python3 curl pkgconf-pkg-config glib2-devel`
2. Run `pnpm buildLibVesktop`
3. From now on, building Vesktop will use your own build

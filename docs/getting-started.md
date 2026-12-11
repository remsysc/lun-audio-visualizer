# Getting started

This tutorial guides you through installing `lun-audio-visualizer`, choosing a background image, starting the overlay, and toggling visual modules live. By the end, the visualizer runs beneath your windows and responds to audio playback.

## 1. Check required dependencies

Verify that Quickshell, CAVA, and Python 3 are on your `PATH`:

```bash
command -v qs cava python3
```

All three commands should print an executable path. If any command is missing, install it with your distribution package manager before continuing.

## 2. Run the installer

From the repository root, run the installer without modifying your compositor config:

```bash
./scripts/install.sh --no-hypr
```

You should see `installed lun-visualizer to ~/.local/bin/lun-visualizer`. If you use Hyprland and want default keybinds added to `~/.config/hypr/hyprland.conf`, run `./scripts/install.sh --hypr-conf` and reload Hyprland with `hyprctl reload`.

Check that the CLI resolves and prints the installed version:

```bash
lun-visualizer --version
```

The command prints `lun-visualizer 1.0.0` (or the current value in `VERSION`).

## 3. Validate your configuration

The installer creates `~/.config/lun-visualizer/config.json` if it does not exist. Validate the generated file:

```bash
lun-visualizer config validate
```

The command prints `valid (configVersion=2)`.

## 4. Set a background image

Pick a local image for the visualizer background and palette extraction:

```bash
lun-visualizer set-image /path/to/wallpaper.png
```

The command prints the resolved image path and updates `wallpaper.image` in `config.json`.

## 5. Start the visualizer

Launch the Quickshell overlay in the background:

```bash
lun-visualizer start
```

The command prints `started lun-visualizer`. On your primary monitor (`screen: "auto"`), the background image appears beneath your normal windows with the audio bars, flare, orb, particles, and music card active. Play any audio track to watch the bars and effects react.

Confirm the running state:

```bash
lun-visualizer status
```

The output prints `running` along with the Quickshell instance ID and PID.

## 6. Toggle optional modules live

Disable the orb and flare while the visualizer is running:

```bash
lun-visualizer module orb off
lun-visualizer module flare off
```

Both elements disappear immediately when `config.json` saves. Re-enable either module at any time with `on` or `toggle`.

## 7. Stop the visualizer

When you want to shut the overlay down, run:

```bash
lun-visualizer stop
```

Next, read the [Configuration reference](configuration.md) to inspect all settings or the [Customization guide](customization.md) for common layouts.

# lun-audio-visualizer

A toggleable, image-driven audio visualizer for Hyprland + Quickshell that runs on your second monitor (`HDMI-A-1`), always renders beneath application windows, and derives its entire color palette from the active anime image.

## Install

```bash
./scripts/install.sh
hyprctl reload
```

This symlinks `~/.local/bin/lun-visualizer`, initializes `~/.config/lun-visualizer/config.json`, adds keybinds to `~/.config/hypr/custom/keybinds.lua`, and adds the layer ordering rule to `~/.config/hypr/custom/rules.lua`.

## Keybinds

- `SUPER + F9`: toggle the visualizer on or off
- `SUPER + SHIFT + F9`: open a file picker to swap the anime image
- `SUPER + CTRL + F9`: cycle to the next image in `imageDir`

## CLI

```bash
lun-visualizer start
lun-visualizer stop
lun-visualizer toggle
lun-visualizer status
lun-visualizer init-config
lun-visualizer set-image /path/to/image.png
lun-visualizer next
lun-visualizer pick
lun-visualizer geometry full
lun-visualizer geometry 1280x720+100+100
```

## Configuration

Stored at `~/.config/lun-visualizer/config.json` and hot-reloaded on save:

- `image`: absolute path to the current background image
- `imageDir`: directory scanned by `next` and `pick` (default `~/Pictures/Wallpapers`)
- `screen`: target monitor name (default `HDMI-A-1`)
- `geometry`: `"full"` or `{ "x": int, "y": int, "width": int, "height": int }` (minimum 200x200)
- `panels`: vertical panel count (`1..6`, default `4`)
- `flare`: `[x, y]` normalized flare origin (`0..1`, default `[0.32, 0.42]`)
- `orb`: `[x, y]` normalized floating spiky orb center (`0..1`, default `[0.125, 0.42]`)
- `topOffset`: pixels below screen top to anchor the hanging top visualizer (`0..200`, default `40`)
- `intensity`: effect multiplier (`0..1.5`, default `1.0`)

## Why no mouse-drag resize

The visualizer renders on a wlr-layer-shell `bottom` surface so Hyprland guarantees it always stays underneath normal tiled and floating windows. Layer-shell surfaces cannot be mouse-dragged or resized by the window manager; use `lun-visualizer geometry WxH+X+Y` or edit `config.json` to resize it live.

## Deferred (v1)

- One image per panel
- Pausing while a fullscreen app covers the monitor
- Particles
- Drag-and-drop image swapping

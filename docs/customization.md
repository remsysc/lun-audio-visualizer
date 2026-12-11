# Customization guide

This guide provides task-focused recipes for adapting `lun-audio-visualizer` to your desktop setup.

## Run a minimal spectrum-only layout

Disable the flare, orb, particles, top bars, music card, and chibi so only the wallpaper and bottom spectrum bars render:

```bash
lun-visualizer module flare off
lun-visualizer module orb off
lun-visualizer module particles off
lun-visualizer module top-bars off
lun-visualizer module music-card off
lun-visualizer module chibi off
```

If you also want a single continuous image without vertical panel gutters, set `"panels": 1` under `layout` in `~/.config/lun-visualizer/config.json`.

## Target a specific monitor or all monitors

List your active Wayland output names (on Hyprland, run `hyprctl monitors`), then set `screen`:

```bash
# First detected monitor (default)
lun-visualizer screen auto

# Every connected monitor
lun-visualizer screen all

# One specific monitor
lun-visualizer screen DP-1
```

## Configure Hyprland keybinds

### Standard `hyprland.conf`

Run the installer with `--hypr-conf` to add a managed `# >>> lun-visualizer` block to `~/.config/hypr/hyprland.conf`:

```bash
./scripts/install.sh --hypr-conf
hyprctl reload
```

### Lua-based Hyprland configs (`hypr/custom/*.lua`)

If you use a Lua config layout with `~/.config/hypr/custom/keybinds.lua` and `rules.lua`, run:

```bash
./scripts/install.sh --hypr-lua
hyprctl reload
```

### Remove installed symlinks and Hyprland blocks

To remove `~/.local/bin/lun-visualizer` and any managed Hyprland blocks while keeping your `config.json`, run:

```bash
./scripts/install.sh --uninstall
```

## Use a custom chibi sprite

1. Enable the chibi module:

```bash
lun-visualizer module chibi on
```

2. Point it to a `.png`, `.webp`, `.jpg`, or `.bmp` image:

```bash
lun-visualizer maka-sprite ~/Pictures/custom-pet.webp
```

3. Adjust size or speed if needed:

```bash
lun-visualizer maka-size 128
lun-visualizer maka-speed 500
```

To restore the built-in animated clips, run `lun-visualizer maka-sprite default`.

## Rebuild shaders after editing GLSL

Quickshell loads precompiled `.qsb` shader binaries from `shaders/`. If you modify `shaders/visualizer.frag`, `shaders/card-foil.frag`, or `shaders/card-back.frag`, recompile them with Qt 6 `qsb`:

```bash
./scripts/build-shaders.sh
```

Restart the visualizer (`lun-visualizer stop && lun-visualizer start`) to load the updated `.qsb` files.

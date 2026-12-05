# Lun Audio Visualizer — Plan

**Goal.** A toggleable, image-driven audio visualizer that fills the second monitor (`HDMI-A-1`), always sits under app windows, swaps its anime image with one command, and derives every color from that image.

**Smallest change that meets it.** One standalone Quickshell config in `/home/rem/project/lun-audio-visualizer`, run as its own instance (`qs -p`). It uses a wlr-layer-shell surface on the `bottom` layer, `cava` for the spectrum, Quickshell's built-in `ColorQuantizer` for the palette, and one fragment shader for the look. No new dependencies, and nothing inside `~/.config/quickshell/ii` changes.

## Design choices

| Fork | Picked | Rejected | Why |
|---|---|---|---|
| Surface | Layer-shell `bottom` layer | Normal window | Only a layer surface is guaranteed to stay under every app. Hyprland has no "keep below" rule for windows, and a normal window would tile next to apps. |
| Resize | Config `geometry`: `"full"` or `{x,y,width,height}`, hot-reloaded, plus `lun-visualizer geometry full\|WxH+X+Y` | Mouse-drag resize | Layer surfaces cannot be dragged. The command covers "resizable" without losing the under-apps guarantee. |
| Host | Standalone `qs -p` instance | Patch into ii | Survives `./setup install`. Toggling it off kills the process, freeing cava and the GPU. |
| Rendering | One fragment shader reading a tiny data texture | QML Rectangles / Canvas | Per-pixel segmented bars, gutters, grading and flare in one pass. Canvas rasterizes 1080p on the CPU. |
| Palette | `ColorQuantizer` (8 swatches) → pure `derivePalette` | matugen | Material You desaturates; the reference needs neon accents. |
| Image swap | CLI edits `config.json`, the instance watches the file | A separate IPC API | One source of truth. Works whether or not the visualizer is running. |

## Data shapes

```text
Config   (lib/config.mjs normalizeConfig(raw, prev) → Config, the only validator)
  image: string            absolute path; missing/unreadable → keep previous
  imageDir: string         default ~/Pictures/Wallpapers, used by `next`
  screen: string           default "HDMI-A-1"
  geometry: "full" | {x,y,width,height}   ints, clamped to ≥ 0 and ≥ 200 px
  panels: int              1..6, default 4
  flare: [x,y]             0..1, default [0.32, 0.42]
  intensity: real          0..1.5, default 1.0

Swatch   {r,g,b} in 0..1 (from ColorQuantizer.colors)
Palette  (lib/palette.mjs derivePalette(swatches, panels) → Palette)
  gutter, edge, peak, barLow, barHigh, flare: {r,g,b}
  tints: {r,g,b}[panels]

SpectrumState (lib/spectrum.mjs)
  parseCavaLine(line, bars=96) → number[96] in 0..1 | null
  stepSpectrum(prev, frame, dtSec) → {values, peaks, bass, energy}
```

## Visual mapping to the reference

| Reference element | Implementation |
|---|---|
| 4 vertical panels with dark seams | `panels` columns, 6 px `gutter`-colored seams |
| Per-panel color grade (teal, warm, neutral, cyan) | Each panel graded by `tints[p]`, ~55% strength |
| Bright burst | Additive radial glow plus 12 soft rays at `flare`, scaled by `bass` |
| Blocky white bars with a faint grid | Bottom 38%: 96 bars quantized into 10 px cells with 3 px gaps, `barLow→barHigh` gradient, falling peak caps, faint grid |
| Pink dotted strips on top and bottom edges | 6% bottom strip and 4% top strip, dotted, in `edge` |
| Pulse | Exposure ×(1 + 0.35·bass), 2% zoom on bass |
| Image swap | 600 ms crossfade, palette colors animate over the same duration |

## File layout

```text
shell.qml                 ShellRoot: config load/watch, Variants over screens filtered by config.screen → PanelWindow
Visualizer.qml            crossfading Image pair → ShaderEffectSource; data strip → ShaderEffectSource; ShaderEffect
lib/config.mjs            export normalizeConfig(raw, prev)
lib/palette.mjs           export derivePalette(swatches, panels)
lib/spectrum.mjs          export parseCavaLine(line, bars), stepSpectrum(prev, frame, dt)
shaders/visualizer.frag   + shaders/visualizer.frag.qsb (generated, committed)
cava.conf
bin/lun-visualizer        Python 3 stdlib CLI, executable
scripts/build-shaders.sh
scripts/install.sh        idempotent
scripts/verify.py         live checks (Pillow available)
tests/config.test.mjs, tests/palette.test.mjs, tests/spectrum.test.mjs
config.example.json, README.md, .gitignore
```

## Build order

1. Pure libs (`lib/config.mjs`, `lib/palette.mjs`, `lib/spectrum.mjs`) and `node --test tests/`.
2. `shaders/visualizer.frag` and `scripts/build-shaders.sh` (`qsb` compile check).
3. `shell.qml` and `Visualizer.qml` with `LV_DEMO=1`, screenshot with `grim -o HDMI-A-1`, tune constants.
4. Wire `cava.conf` and `Process` in QML; verify PipeWire audio reaction.
5. `bin/lun-visualizer` CLI and in-place config hot reload.
6. `scripts/install.sh` (symlink, `init-config`, Hyprland keybinds & layer rule) and `hyprctl reload`.
7. `scripts/verify.py`, kitty overlay check, ii restart layer-order check, toggle check, `README.md`.

## Risks

- Hyprland 0.57 Lua `order` layer rule syntax.
- Quickshell 0.3.2 QML `.mjs` import compatibility: QJSEngine rejects object/array spread (`...`) in `.mjs`, so `lib/*.mjs` use `Object.assign` and `.slice()` instead.
- Hyprland 0.57 `hyprctl dispatch` uses Lua `hl.dsp.*` syntax rather than raw dispatcher strings.
- `ShaderEffectSource` nearest-neighbor sampling (`smooth: false`) for the 96×3 data texture.
- Avoiding `quickshell:.*` blur rules via namespace `lun-visualizer`.

## Deferred (v1)

- One image per panel
- Pausing while a fullscreen app covers the monitor
- Particles
- Drag-and-drop image swapping

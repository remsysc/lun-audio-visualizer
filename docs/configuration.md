# Configuration reference

`lun-audio-visualizer` reads JSON from `$XDG_CONFIG_HOME/lun-visualizer/config.json` (default `~/.config/lun-visualizer/config.json`). Saving the file reloads changes automatically in the running overlay.

## Editor validation with JSON Schema

The repository includes `config.schema.json`. When `lun-visualizer init-config` or `lun-visualizer config migrate` writes `config.json`, it sets `"$schema"` to the absolute path of `config.schema.json`. Editors that support JSON Schema (VS Code, Neovim with `jsonls`, Zed) provide autocomplete, hover descriptions, and range checks automatically.

## Top-level fields

| Field | Type | Default | Valid values | Description |
| --- | --- | --- | --- | --- |
| `$schema` | string | `""` | File path | Optional path to `config.schema.json`. |
| `configVersion` | integer | `2` | `2` | Configuration schema version. |
| `screen` | string | `"auto"` | `"auto"`, `"all"`, or output name | `"auto"` selects the first monitor. `"all"` renders on every monitor. A Wayland output name such as `"HDMI-A-1"` targets one monitor. |
| `geometry` | string or object | `"full"` | `"full"` or `{ x, y, width, height }` | `"full"` fills the screen. A rectangle object requires integers `x >= 0`, `y >= 0`, `width >= 200`, `height >= 200`. |
| `wallpaper` | object | See below | Object | Background image source settings. |
| `layout` | object | See below | Object | Panel layout and intensity settings. |
| `modules` | object | See below | Object | Per-module toggles and options. |

## Wallpaper fields (`wallpaper`)

| Field | Type | Default | Valid values | Description |
| --- | --- | --- | --- | --- |
| `wallpaper.source` | string | `"custom"` | `"custom"`, `"system"` | `"custom"` uses `wallpaper.image`. `"system"` reads `background.wallpaperPath` from `~/.config/illogical-impulse/config.json` and falls back to `wallpaper.image` if absent. |
| `wallpaper.image` | string | `""` | File path | Path to the custom background image (`.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`). |
| `wallpaper.imageDir` | string | `"~/Pictures/Wallpapers"` | Directory path | Directory scanned by `lun-visualizer next` and `lun-visualizer pick`. |

## Layout fields (`layout`)

| Field | Type | Default | Range | Description |
| --- | --- | --- | --- | --- |
| `layout.panels` | integer | `4` | `1` to `6` | Number of vertical color-graded panels. Set `1` for no vertical seam gutters. |
| `layout.topOffset` | integer | `40` | `0` to `200` | Pixels below the top edge where `topBars` and `musicCard` begin. |
| `layout.intensity` | number | `1.0` | `0.0` to `1.5` | Global multiplier for audio-reactive motion and glow. |

## Module fields (`modules`)

### `modules.flare`

| Field | Type | Default | Valid values | Description |
| --- | --- | --- | --- | --- |
| `enabled` | boolean | `true` | `true`, `false` | Turns the sky flare effect on or off. |
| `style` | string | `"sun"` | `"sun"`, `"oshi-no-ko"`, `"your-name"`, `"both"`, `"tiamat"` | Active flare shader mode. |
| `position` | `[number, number]` | `[0.32, 0.42]` | `[0..1, 0..1]` | Normalized `[x, y]` anchor coordinates. |

### `modules.orb`

| Field | Type | Default | Valid values | Description |
| --- | --- | --- | --- | --- |
| `enabled` | boolean | `true` | `true`, `false` | Turns the floating 3D orb on or off. |
| `style` | string | `"wireframe"` | `"wireframe"`, `"soul-evans"`, `"witch-soul"`, `"kishin-egg"` | Active orb shader mode. |
| `position` | `[number, number]` | `[0.125, 0.42]` | `[0..1, 0..1]` | Normalized `[x, y]` center coordinates. |

### `modules.particles`

| Field | Type | Default | Valid values | Description |
| --- | --- | --- | --- | --- |
| `enabled` | boolean | `true` | `true`, `false` | Turns drifting particles on or off. |
| `style` | string | `"shards"` | `"shards"`, `"mini-souls"`, `"ofuda"`, `"petals"` | Active particle shader mode. |

### `modules.bottomBars`

| Field | Type | Default | Valid values | Description |
| --- | --- | --- | --- | --- |
| `enabled` | boolean | `true` | `true`, `false` | Turns bottom spectrum bars, grid, LEDs, and wireframe waves on or off. |

### `modules.topBars`

| Field | Type | Default | Valid values | Description |
| --- | --- | --- | --- | --- |
| `enabled` | boolean | `true` | `true`, `false` | Turns top hanging spectrum bars, LEDs, and wireframe waves on or off. |

### `modules.musicCard`

| Field | Type | Default | Valid values | Description |
| --- | --- | --- | --- | --- |
| `enabled` | boolean | `true` | `true`, `false` | Mounts or unloads `YugiohMusicCard`. Disabling stops MPRIS polling and LRCLIB requests. |

### `modules.chibi`

| Field | Type | Default | Valid values | Description |
| --- | --- | --- | --- | --- |
| `enabled` | boolean | `false` | `true`, `false` | Turns the Hyprland cursor-following chibi overlay on or off. |
| `character` | string | `"cc"` | `"cc"`, `"maka"` | Built-in character sprite set. |
| `size` | integer | `112` | `48` to `256` | Sprite height in pixels. |
| `speed` | integer | `420` | `100` to `1200` | Follow speed in pixels per second. |
| `sprite` | string | `""` | File path or `""` | Custom static or animated sprite path. Empty string uses built-in clips. |

## Complete v2 example

```json
{
	"$schema": "./config.schema.json",
	"configVersion": 2,
	"screen": "auto",
	"geometry": "full",
	"wallpaper": {
		"source": "custom",
		"image": "/home/user/Pictures/Wallpapers/sample.png",
		"imageDir": "~/Pictures/Wallpapers"
	},
	"layout": {
		"panels": 4,
		"topOffset": 40,
		"intensity": 1.0
	},
	"modules": {
		"flare": {
			"enabled": true,
			"style": "sun",
			"position": [0.32, 0.42]
		},
		"orb": {
			"enabled": true,
			"style": "wireframe",
			"position": [0.125, 0.42]
		},
		"particles": {
			"enabled": true,
			"style": "shards"
		},
		"bottomBars": {
			"enabled": true
		},
		"topBars": {
			"enabled": true
		},
		"musicCard": {
			"enabled": true
		},
		"chibi": {
			"enabled": false,
			"character": "cc",
			"size": 112,
			"speed": 420,
			"sprite": ""
		}
	}
}
```

## Legacy v1 migration

`lib/config.mjs` normalizes flat v1 configs at runtime without breaking existing setups. To rewrite an existing v1 file on disk into v2 format, run:

```bash
lun-visualizer config migrate
```

When a file contains both legacy flat keys and nested v2 keys, nested v2 keys take precedence. Out-of-range numeric values are clamped to their valid bounds. Invalid enum values fall back to their defaults.

# lun-audio-visualizer

`lun-audio-visualizer` is a Wayland desktop audio visualizer built with Quickshell, QtQuick shaders, and CAVA. It renders on the wlr-layer-shell `bottom` layer beneath application windows and derives its color palette from the active background image. Every visual module is optional and hot-reloads from `~/.config/lun-visualizer/config.json`.

## Requirements

Required tools:
- Quickshell (`qs`)
- CAVA (`cava`)
- Python 3 (`python3`)

Optional tools:
- `zenity` for the GUI image picker (`lun-visualizer pick`)
- `hyprctl` for Hyprland layer rules and the cursor-following chibi module
- Qt 6 `qsb` (`/usr/lib/qt6/bin/qsb`) if you edit and rebuild shaders

## Quick install

Run the installer script from the repository root:

```bash
./scripts/install.sh
```

The installer checks required commands, links `~/.local/bin/lun-visualizer`, and creates `~/.config/lun-visualizer/config.json` with schema version 2. Pass `--hypr-conf` to write keybinds and layer rules into `~/.config/hypr/hyprland.conf`, `--hypr-lua` for `hypr/custom/*.lua`, or `--no-hypr` to skip compositor edits.

Start the visualizer:

```bash
lun-visualizer start
```

## Optional modules

Every visual element can be enabled or disabled in `config.json` or through `lun-visualizer module`:

| Module | Config key | CLI name | Default | Description |
| --- | --- | --- | --- | --- |
| Flare | `modules.flare` | `flare` | On | Audio-reactive sky flare (`sun`, `oshi-no-ko`, `your-name`, `both`, `tiamat`) |
| Orb | `modules.orb` | `orb` | On | Floating 3D orb (`wireframe`, `soul-evans`, `witch-soul`, `kishin-egg`) |
| Particles | `modules.particles` | `particles` | On | Drifting foreground or sky particles (`shards`, `mini-souls`, `ofuda`, `petals`) |
| Bottom bars | `modules.bottomBars` | `bottom-bars` | On | Bottom frequency bars, LED segments, and wireframe waves |
| Top bars | `modules.topBars` | `top-bars` | On | Mirrored top frequency bars anchored at `layout.topOffset` |
| Music card | `modules.musicCard` | `music-card` | On | Interactive MPRIS track card with synced LRCLIB lyrics |
| Chibi follower | `modules.chibi` | `chibi` | Off | Cursor-following desktop overlay across monitors (Hyprland only) |

Toggle any module live without restarting:

```bash
lun-visualizer module orb off
lun-visualizer module flare off
lun-visualizer module chibi on
```

## Documentation

- [Getting started](docs/getting-started.md) walks through first-time setup and verification.
- [Configuration reference](docs/configuration.md) lists every `config.json` field, range, default, and v1 migration rule.
- [CLI reference](docs/cli-reference.md) documents every `lun-visualizer` subcommand and argument.
- [Customization guide](docs/customization.md) gives recipes for minimal layouts, multi-monitor setups, Hyprland keybinds, and shader rebuilds.
- [Versioning and releases](docs/versioning.md) explains SemVer, `configVersion`, and `scripts/bump-version.py`.
- [Changelog](CHANGELOG.md) records released changes.

## License

MIT. See [LICENSE](LICENSE).

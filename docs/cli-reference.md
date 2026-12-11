# CLI reference

The `lun-visualizer` binary controls the Quickshell overlay and updates `~/.config/lun-visualizer/config.json` in place. Every successful command exits with status `0`. Validation or runtime failures print an `error:` message to `stderr` and exit with status `1`.

## Version

| Command | Description |
| --- | --- |
| `lun-visualizer --version` | Print `lun-visualizer <version>` from `VERSION` and exit. |
| `lun-visualizer -V` | Short alias for `--version`. |
| `lun-visualizer version` | Subcommand equivalent to `--version`. |

## Lifecycle

| Command | Description |
| --- | --- |
| `lun-visualizer start` | Create `config.json` if missing and start the Quickshell overlay in the background. |
| `lun-visualizer stop` | Stop the running Quickshell instance for this repository. |
| `lun-visualizer toggle` | Stop the overlay if running, or start it if stopped. |
| `lun-visualizer status` | Print `stopped` or `running (id=..., pid=...)`. |

## Configuration management

| Command | Description |
| --- | --- |
| `lun-visualizer init-config` | Write the default v2 `config.json` if no config file exists. |
| `lun-visualizer config path` | Print the resolved path to `config.json`. |
| `lun-visualizer config show` | Print the normalized v2 configuration as formatted JSON. |
| `lun-visualizer config validate` | Validate the on-disk `config.json` against v2 rules. Exits `1` on errors. |
| `lun-visualizer config migrate` | Upgrade a legacy v1 flat config on disk to v2 format. |
| `lun-visualizer config reset` | Overwrite `config.json` with v2 defaults. |

## Monitor and geometry

| Command | Arguments | Description |
| --- | --- | --- |
| `lun-visualizer screen` | `auto`, `all`, or monitor name | Set `screen` in `config.json`. |
| `lun-visualizer geometry` | `full` or `WxH+X+Y` | Set fullscreen or a fixed rectangle (minimum `200x200`). |

Example:

```bash
lun-visualizer screen DP-1
lun-visualizer geometry 1280x720+100+100
```

## Optional modules

| Command | Arguments | Description |
| --- | --- | --- |
| `lun-visualizer module` | `<name> [on\|off\|toggle]` | Enable, disable, or toggle an optional module. Default mode is `toggle`. |

Valid `<name>` values:
- `flare`
- `orb`
- `particles`
- `bottom-bars`
- `top-bars`
- `music-card`
- `chibi`

Example:

```bash
lun-visualizer module orb off
lun-visualizer module music-card toggle
```

## Wallpaper

| Command | Arguments | Description |
| --- | --- | --- |
| `lun-visualizer set-image` | `<path>` | Set `wallpaper.image` to `<path>` and switch `wallpaper.source` to `custom`. |
| `lun-visualizer next` | None | Cycle to the next image in `wallpaper.imageDir`. |
| `lun-visualizer pick` | None | Open a `zenity` file dialog in `wallpaper.imageDir`. |
| `lun-visualizer wallpaper` | `system`, `custom`, or `toggle` | Switch `wallpaper.source`. |

## Visual styles

Setting a style also enables its parent module automatically.

| Command | Arguments | Description |
| --- | --- | --- |
| `lun-visualizer flare` | `sun`, `oshi-no-ko`, `your-name`, `both`, `tiamat` | Set `modules.flare.style` and enable `flare`. |
| `lun-visualizer flare-next` | None | Cycle to the next flare style. |
| `lun-visualizer orb` | `wireframe`, `soul-evans`, `witch-soul`, `kishin-egg` | Set `modules.orb.style` and enable `orb`. |
| `lun-visualizer orb-next` | None | Cycle to the next orb style. |
| `lun-visualizer particles` | `shards`, `mini-souls`, `ofuda`, `petals` | Set `modules.particles.style` and enable `particles`. |
| `lun-visualizer particles-next` | None | Cycle to the next particle style. |

## Chibi follower

| Command | Arguments | Description |
| --- | --- | --- |
| `lun-visualizer chibi` | `[on\|off\|toggle]` | Alias for `lun-visualizer module chibi`. Also accepts `maka`. |
| `lun-visualizer maka-character` | `cc`, `maka`, `next` | Set or cycle `modules.chibi.character`. |
| `lun-visualizer maka-size` | `<48..256>` | Set sprite height in pixels. |
| `lun-visualizer maka-speed` | `<100..1200>` | Set follow speed in pixels per second. |
| `lun-visualizer maka-sprite` | `<path>` or `default` | Set a custom sprite file or restore built-in clips. |

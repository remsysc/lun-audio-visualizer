from __future__ import annotations

import argparse
import copy
import json
import os
import re
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Mapping, Sequence, TextIO

from lib.lun_visualizer.config import (
    CONFIG_VERSION,
    DEFAULT_CONFIG,
    FLARE_STYLES,
    ORB_STYLES,
    PARTICLE_STYLES,
    ROOT,
    STYLE_TABLES,
    WALLPAPER_SOURCES,
    config_path,
    ii_config_path,
    normalize_v2_config,
    validate_v2_config,
    write_config_in_place,
)

ALLOWED_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
MODULE_CLI_TO_KEY = {
    "flare": "flare",
    "orb": "orb",
    "particles": "particles",
    "bottom-bars": "bottomBars",
    "top-bars": "topBars",
    "music-card": "musicCard",
}
GEOM_RE = re.compile(r"^(\d+)x(\d+)\+(\d+)\+(\d+)$")


@dataclass(frozen=True)
class RunResult:
    returncode: int
    stdout: str = ""
    stderr: str = ""


ProcessRunner = Callable[[Sequence[str]], RunResult]


def default_runner(cmd: Sequence[str]) -> RunResult:
    res = subprocess.run(list(cmd), capture_output=True, text=True)
    return RunResult(returncode=res.returncode, stdout=res.stdout, stderr=res.stderr)


class CliError(Exception):
    pass


@dataclass
class CliContext:
    root: Path = ROOT
    env: Mapping[str, str] | None = None
    runner: ProcessRunner = default_runner
    stdout: TextIO = field(default_factory=lambda: sys.stdout)
    stderr: TextIO = field(default_factory=lambda: sys.stderr)

    def emit(self, msg: str) -> None:
        print(msg, file=self.stdout)

    def emit_err(self, msg: str) -> None:
        print(msg, file=self.stderr)

    def config_file(self) -> Path:
        return config_path(self.env)

    def ii_config_file(self) -> Path:
        return ii_config_path(self.env)


def read_version(root: Path = ROOT) -> str:
    try:
        v = (root / "VERSION").read_text(encoding="utf-8").strip()
        return v if v else "0.0.0-dev"
    except OSError:
        return "0.0.0-dev"


def list_images(image_dir: Path) -> list[Path]:
    if not image_dir.is_dir():
        return []
    files = [
        p for p in image_dir.iterdir()
        if p.is_file() and p.suffix.lower() in ALLOWED_EXTS
    ]
    return sorted(files, key=lambda p: p.name.lower())


def detect_default_image(ctx: CliContext, image_dir: Path) -> str:
    ii_cfg = ctx.ii_config_file()
    if ii_cfg.is_file():
        try:
            parsed = json.loads(ii_cfg.read_text(encoding="utf-8"))
            wp = parsed.get("background", {}).get("wallpaperPath", "")
            if isinstance(wp, str) and wp:
                wp_path = Path(wp).expanduser()
                if wp_path.is_file() and wp_path.suffix.lower() in ALLOWED_EXTS:
                    return str(wp_path.resolve())
        except (OSError, json.JSONDecodeError):
            pass
    images = list_images(image_dir)
    if images:
        return str(images[0].resolve())
    return ""


def build_default_config(ctx: CliContext) -> dict[str, Any]:
    example_file = ctx.root / "config.example.json"
    if example_file.is_file():
        cfg = normalize_v2_config(json.loads(example_file.read_text(encoding="utf-8")))
    else:
        cfg = copy.deepcopy(DEFAULT_CONFIG)
    cfg["$schema"] = str((ctx.root / "config.schema.json").resolve())
    img_dir = Path(cfg["wallpaper"]["imageDir"]).expanduser()
    cfg["wallpaper"]["imageDir"] = str(img_dir)
    cfg["wallpaper"]["image"] = detect_default_image(ctx, img_dir)
    return cfg


def init_config(ctx: CliContext, force: bool = False) -> None:
    path = ctx.config_file()
    if path.exists() and not force:
        return
    write_config_in_place(build_default_config(ctx), path)


def read_raw_config(ctx: CliContext) -> dict[str, Any]:
    path = ctx.config_file()
    if not path.exists():
        init_config(ctx)
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise CliError(f"failed to read config at {path}: {exc}") from exc


def read_config(ctx: CliContext) -> dict[str, Any]:
    return normalize_v2_config(read_raw_config(ctx))


def running_instances(ctx: CliContext) -> list[dict[str, Any]]:
    res = ctx.runner(["qs", "list", "-p", str(ctx.root), "-j"])
    if res.returncode != 0:
        return []
    try:
        data = json.loads(res.stdout)
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def cmd_start(ctx: CliContext) -> None:
    if not ctx.config_file().exists():
        init_config(ctx)
    if running_instances(ctx):
        ctx.emit("lun-visualizer is already running")
        return
    res = ctx.runner(["qs", "-p", str(ctx.root), "-n", "-d"])
    if res.returncode != 0:
        raise CliError(res.stderr.strip() or "failed to start quickshell instance")
    ctx.emit("started lun-visualizer")


def cmd_stop(ctx: CliContext) -> None:
    if not running_instances(ctx):
        ctx.emit("lun-visualizer is not running")
        return
    res = ctx.runner(["qs", "kill", "-p", str(ctx.root)])
    if res.returncode != 0:
        raise CliError(res.stderr.strip() or "failed to stop quickshell instance")
    ctx.emit("stopped lun-visualizer")


def cmd_status(ctx: CliContext) -> None:
    instances = running_instances(ctx)
    if not instances:
        ctx.emit("stopped")
        return
    inst = instances[0]
    ctx.emit(f"running (id={inst.get('id', '?')}, pid={inst.get('pid', '?')})")


def cmd_toggle(ctx: CliContext) -> None:
    if running_instances(ctx):
        cmd_stop(ctx)
    else:
        cmd_start(ctx)


def cmd_config(ctx: CliContext, action: str) -> int:
    path = ctx.config_file()
    if action == "path":
        ctx.emit(str(path))
        return 0
    if action == "reset":
        init_config(ctx, force=True)
        ctx.emit(f"reset config at {path}")
        return 0
    if action == "show":
        cfg = read_config(ctx)
        ctx.emit(json.dumps(cfg, indent=2))
        return 0
    if action == "migrate":
        raw = read_raw_config(ctx)
        migrated = normalize_v2_config(raw)
        migrated["$schema"] = str((ctx.root / "config.schema.json").resolve())
        write_config_in_place(migrated, path)
        ctx.emit(f"migrated config at {path} to configVersion={CONFIG_VERSION}")
        return 0
    if action == "validate":
        raw = read_raw_config(ctx)
        errors = validate_v2_config(raw)
        if errors:
            for err in errors:
                ctx.emit_err(f"invalid: {err}")
            return 1
        ctx.emit(f"valid (configVersion={CONFIG_VERSION})")
        return 0
    raise CliError(f"unknown config action '{action}'")


def cmd_screen(ctx: CliContext, target: str) -> None:
    clean = target.strip()
    if not clean:
        raise CliError("screen must be 'auto', 'all', or a non-empty monitor name")
    cfg = read_config(ctx)
    cfg["screen"] = clean
    write_config_in_place(cfg, ctx.config_file())
    ctx.emit(f"screen={clean}")


def cmd_module(ctx: CliContext, name: str, mode: str) -> None:
    key = MODULE_CLI_TO_KEY.get(name)
    if not key:
        raise CliError(f"unknown module '{name}'; expected one of {', '.join(MODULE_CLI_TO_KEY)}")
    cfg = read_config(ctx)
    cur = bool(cfg["modules"][key]["enabled"])
    if mode == "toggle":
        enabled = not cur
    elif mode == "on":
        enabled = True
    elif mode == "off":
        enabled = False
    else:
        raise CliError(f"invalid mode '{mode}'; expected 'on', 'off', or 'toggle'")
    cfg["modules"][key]["enabled"] = enabled
    write_config_in_place(cfg, ctx.config_file())
    ctx.emit(f"modules.{key}.enabled={'true' if enabled else 'false'}")


def cmd_set_image(ctx: CliContext, raw_path: str) -> None:
    p = Path(raw_path).expanduser()
    if not p.exists() or not p.is_file():
        raise CliError(f"image file does not exist: {raw_path}")
    if p.suffix.lower() not in ALLOWED_EXTS:
        raise CliError(f"unsupported image extension '{p.suffix}'; expected one of {sorted(ALLOWED_EXTS)}")
    resolved = str(p.resolve())
    cfg = read_config(ctx)
    cfg["wallpaper"]["image"] = resolved
    cfg["wallpaper"]["source"] = "custom"
    write_config_in_place(cfg, ctx.config_file())
    ctx.emit(resolved)


def cmd_next(ctx: CliContext) -> None:
    cfg = read_config(ctx)
    img_dir = Path(cfg["wallpaper"]["imageDir"] or "~/Pictures/Wallpapers").expanduser()
    images = list_images(img_dir)
    if not images:
        raise CliError(f"no images found in {img_dir}")
    current = cfg["wallpaper"]["image"]
    resolved_list = [str(p.resolve()) for p in images]
    idx = (resolved_list.index(current) + 1) % len(resolved_list) if current in resolved_list else 0
    cfg["wallpaper"]["image"] = resolved_list[idx]
    cfg["wallpaper"]["source"] = "custom"
    write_config_in_place(cfg, ctx.config_file())
    ctx.emit(cfg["wallpaper"]["image"])


def cmd_pick(ctx: CliContext) -> None:
    cfg = read_config(ctx)
    start_dir = Path(cfg["wallpaper"]["imageDir"] or "~/Pictures/Wallpapers").expanduser()
    cmd = [
        "zenity",
        "--file-selection",
        "--title=Select Visualizer Image",
        "--file-filter=Images | *.png *.jpg *.jpeg *.webp *.bmp",
    ]
    if start_dir.is_dir():
        cmd.append(f"--filename={start_dir}/")
    res = ctx.runner(cmd)
    if res.returncode != 0:
        return
    chosen = res.stdout.strip()
    if not chosen:
        return
    cmd_set_image(ctx, chosen)


def cmd_geometry(ctx: CliContext, spec: str) -> None:
    cfg = read_config(ctx)
    if spec == "full":
        cfg["geometry"] = "full"
        write_config_in_place(cfg, ctx.config_file())
        ctx.emit("geometry=full")
        return
    m = GEOM_RE.match(spec)
    if not m:
        raise CliError(f"invalid geometry '{spec}'; expected 'full' or WxH+X+Y (e.g. 1280x720+100+100)")
    w, h, x, y = (int(v) for v in m.groups())
    if w < 200 or h < 200:
        raise CliError(f"width and height must be at least 200 (got {w}x{h})")
    cfg["geometry"] = {"x": x, "y": y, "width": w, "height": h}
    write_config_in_place(cfg, ctx.config_file())
    ctx.emit(f"geometry={w}x{h}+{x}+{y}")


def cmd_set_style(ctx: CliContext, module_key: str, style: str) -> None:
    allowed = STYLE_TABLES[module_key]
    if style not in allowed:
        raise CliError(f"invalid {module_key} style '{style}'; expected one of {', '.join(allowed)}")
    cfg = read_config(ctx)
    cfg["modules"][module_key]["style"] = style
    cfg["modules"][module_key]["enabled"] = True
    write_config_in_place(cfg, ctx.config_file())
    ctx.emit(f"modules.{module_key}.style={style}")


def cmd_cycle_style(ctx: CliContext, module_key: str) -> None:
    allowed = STYLE_TABLES[module_key]
    cfg = read_config(ctx)
    current = cfg["modules"][module_key]["style"]
    idx = (allowed.index(current) + 1) % len(allowed) if current in allowed else 0
    nxt = allowed[idx]
    cfg["modules"][module_key]["style"] = nxt
    cfg["modules"][module_key]["enabled"] = True
    write_config_in_place(cfg, ctx.config_file())
    ctx.emit(f"modules.{module_key}.style={nxt}")


def cmd_wallpaper(ctx: CliContext, mode: str) -> None:
    cfg = read_config(ctx)
    if mode == "toggle":
        cur = cfg["wallpaper"]["source"]
        mode = "custom" if cur == "system" else "system"
    if mode not in WALLPAPER_SOURCES:
        raise CliError(f"invalid wallpaper mode '{mode}'; expected 'system', 'custom', or 'toggle'")
    cfg["wallpaper"]["source"] = mode
    write_config_in_place(cfg, ctx.config_file())
    ctx.emit(f"wallpaper.source={mode}")


def build_parser(version: str) -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="lun-visualizer",
        description="Control the lun-audio-visualizer Quickshell overlay.",
    )
    parser.add_argument("--version", "-V", action="version", version=f"lun-visualizer {version}")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("version", help="Print the installed lun-visualizer version")
    sub.add_parser("start", help="Start the visualizer on the configured monitor")
    sub.add_parser("stop", help="Stop the running visualizer")
    sub.add_parser("toggle", help="Toggle the visualizer on or off")
    sub.add_parser("status", help="Show whether the visualizer is running")
    sub.add_parser("init-config", help="Create default config.json if missing")
    p_cfg = sub.add_parser("config", help="Inspect, validate, migrate, or reset config.json")
    p_cfg.add_argument("action", choices=("path", "show", "validate", "migrate", "reset"))
    p_screen = sub.add_parser("screen", help="Set target monitor: 'auto', 'all', or monitor name")
    p_screen.add_argument("target", help="'auto', 'all', or a Wayland output name such as HDMI-A-1")
    p_mod = sub.add_parser("module", help="Enable, disable, or toggle an optional visual module")
    p_mod.add_argument("name", choices=tuple(MODULE_CLI_TO_KEY.keys()))
    p_mod.add_argument("mode", nargs="?", default="toggle", choices=("on", "off", "toggle"))
    p_set = sub.add_parser("set-image", help="Set a custom background image for the visualizer")
    p_set.add_argument("path", help="Path to an image (.png, .jpg, .jpeg, .webp, .bmp)")
    sub.add_parser("next", help="Cycle to the next custom image in imageDir")
    sub.add_parser("pick", help="Open a file picker dialog to choose a custom image")
    p_geom = sub.add_parser("geometry", help="Set window geometry to 'full' or WxH+X+Y")
    p_geom.add_argument("spec", help="'full' or WxH+X+Y")
    p_flare = sub.add_parser("flare", help="Set flare style: sun, oshi-no-ko, your-name, both, or tiamat")
    p_flare.add_argument("style", choices=FLARE_STYLES)
    sub.add_parser("flare-next", help="Cycle to the next flare style")
    p_orb = sub.add_parser("orb", help="Set orb style: wireframe, soul-evans, witch-soul, or kishin-egg")
    p_orb.add_argument("style", choices=ORB_STYLES)
    sub.add_parser("orb-next", help="Cycle to the next orb style")
    p_part = sub.add_parser("particles", help="Set particle style: shards, mini-souls, ofuda, or petals")
    p_part.add_argument("style", choices=PARTICLE_STYLES)
    sub.add_parser("particles-next", help="Cycle to the next particle style")
    p_wp = sub.add_parser("wallpaper", help="Switch between system desktop wallpaper or custom visualizer image")
    p_wp.add_argument("mode", choices=("system", "custom", "toggle"))
    return parser


def dispatch(argv: Sequence[str] | None = None, ctx: CliContext | None = None) -> int:
    active = CliContext() if ctx is None else ctx
    version = read_version(active.root)
    parser = build_parser(version)
    args = parser.parse_args(list(argv) if argv is not None else None)
    try:
        if args.command == "version":
            active.emit(f"lun-visualizer {version}")
        elif args.command == "start":
            cmd_start(active)
        elif args.command == "stop":
            cmd_stop(active)
        elif args.command == "toggle":
            cmd_toggle(active)
        elif args.command == "status":
            cmd_status(active)
        elif args.command == "init-config":
            init_config(active)
        elif args.command == "config":
            return cmd_config(active, args.action)
        elif args.command == "screen":
            cmd_screen(active, args.target)
        elif args.command == "module":
            cmd_module(active, args.name, args.mode)
        elif args.command == "set-image":
            cmd_set_image(active, args.path)
        elif args.command == "next":
            cmd_next(active)
        elif args.command == "pick":
            cmd_pick(active)
        elif args.command == "geometry":
            cmd_geometry(active, args.spec)
        elif args.command in STYLE_TABLES:
            cmd_set_style(active, args.command, args.style)
        elif args.command.endswith("-next") and args.command[:-5] in STYLE_TABLES:
            cmd_cycle_style(active, args.command[:-5])
        elif args.command == "wallpaper":
            cmd_wallpaper(active, args.mode)
    except CliError as exc:
        active.emit_err(f"error: {exc}")
        return 1
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    return dispatch(argv)

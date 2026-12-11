from __future__ import annotations

import copy
import json
import os
from pathlib import Path
from typing import Any, Mapping

ROOT = Path(__file__).resolve().parent.parent.parent
SCHEMA_FILE = ROOT / "config.schema.json"
SCHEMA: dict[str, Any] = json.loads(SCHEMA_FILE.read_text(encoding="utf-8"))


def _schema_prop(schema: dict[str, Any], *keys: str) -> dict[str, Any]:
    node = schema
    for key in keys:
        node = node["properties"][key]
    return node


def _build_default(node: dict[str, Any]) -> Any:
    if "default" in node:
        return copy.deepcopy(node["default"])
    if node.get("type") == "object" and "properties" in node:
        return {
            key: _build_default(child)
            for key, child in node["properties"].items()
            if key != "$schema"
        }
    return None


CONFIG_VERSION: int = int(_schema_prop(SCHEMA, "configVersion")["const"])
WALLPAPER_SOURCES: tuple[str, ...] = tuple(_schema_prop(SCHEMA, "wallpaper", "source")["enum"])
FLARE_STYLES: tuple[str, ...] = tuple(_schema_prop(SCHEMA, "modules", "flare", "style")["enum"])
ORB_STYLES: tuple[str, ...] = tuple(_schema_prop(SCHEMA, "modules", "orb", "style")["enum"])
PARTICLE_STYLES: tuple[str, ...] = tuple(_schema_prop(SCHEMA, "modules", "particles", "style")["enum"])
MODULE_KEYS: tuple[str, ...] = tuple(_schema_prop(SCHEMA, "modules")["properties"].keys())

STYLE_TABLES: dict[str, tuple[str, ...]] = {
    "flare": FLARE_STYLES,
    "orb": ORB_STYLES,
    "particles": PARTICLE_STYLES,
}

DEFAULT_CONFIG: dict[str, Any] = _build_default(SCHEMA)

_GEOM_OBJ_SCHEMA = next(
    branch for branch in _schema_prop(SCHEMA, "geometry")["oneOf"] if branch.get("type") == "object"
)
_PANELS_SCHEMA = _schema_prop(SCHEMA, "layout", "panels")
_TOP_OFFSET_SCHEMA = _schema_prop(SCHEMA, "layout", "topOffset")
_INTENSITY_SCHEMA = _schema_prop(SCHEMA, "layout", "intensity")


def _xdg_config_base(env: Mapping[str, str] | None = None) -> Path:
    source = os.environ if env is None else env
    xdg = source.get("XDG_CONFIG_HOME")
    if xdg:
        return Path(xdg)
    home = source.get("HOME")
    return (Path(home) if home else Path.home()) / ".config"


def config_path(env: Mapping[str, str] | None = None) -> Path:
    return _xdg_config_base(env) / "lun-visualizer" / "config.json"


def ii_config_path(env: Mapping[str, str] | None = None) -> Path:
    return _xdg_config_base(env) / "illogical-impulse" / "config.json"


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def _is_num(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _norm_pair(raw: object, fallback: list[float]) -> list[float]:
    if isinstance(raw, list) and len(raw) >= 2 and _is_num(raw[0]) and _is_num(raw[1]):
        return [_clamp(float(raw[0]), 0.0, 1.0), _clamp(float(raw[1]), 0.0, 1.0)]
    return list(fallback)


def _norm_geometry(raw: object) -> Any:
    if raw == "full" or raw is None:
        return "full"
    if isinstance(raw, dict):
        props = _GEOM_OBJ_SCHEMA["properties"]
        keys = tuple(_GEOM_OBJ_SCHEMA["required"])
        if all(k in raw and _is_num(raw[k]) for k in keys):
            return {
                k: max(int(props[k]["minimum"]), round(float(raw[k])))
                for k in keys
            }
    return "full"


def normalize_v2_config(raw: object) -> dict[str, Any]:
    if not isinstance(raw, dict):
        return copy.deepcopy(DEFAULT_CONFIG)

    wp_in = raw.get("wallpaper") if isinstance(raw.get("wallpaper"), dict) else {}
    layout_in = raw.get("layout") if isinstance(raw.get("layout"), dict) else {}
    mods_in = raw.get("modules") if isinstance(raw.get("modules"), dict) else {}

    def mod(name: str) -> dict[str, Any]:
        val = mods_in.get(name)
        return val if isinstance(val, dict) else {}

    flare_in = mod("flare")
    orb_in = mod("orb")
    part_in = mod("particles")
    bb_in = mod("bottomBars")
    tb_in = mod("topBars")
    mc_in = mod("musicCard")

    default_wp = DEFAULT_CONFIG["wallpaper"]
    default_layout = DEFAULT_CONFIG["layout"]
    default_mods = DEFAULT_CONFIG["modules"]

    screen_raw = raw.get("screen")
    screen = screen_raw.strip() if isinstance(screen_raw, str) and screen_raw.strip() else DEFAULT_CONFIG["screen"]

    wp_source = wp_in.get("source", raw.get("wallpaperSource", default_wp["source"]))
    if wp_source not in WALLPAPER_SOURCES:
        wp_source = default_wp["source"]
    wp_image = wp_in.get("image", raw.get("image", default_wp["image"]))
    if not isinstance(wp_image, str):
        wp_image = default_wp["image"]
    wp_dir = wp_in.get("imageDir", raw.get("imageDir", default_wp["imageDir"]))
    if not isinstance(wp_dir, str) or not wp_dir:
        wp_dir = default_wp["imageDir"]

    panels_raw = layout_in.get("panels", raw.get("panels", default_layout["panels"]))
    panels = (
        round(_clamp(float(panels_raw), _PANELS_SCHEMA["minimum"], _PANELS_SCHEMA["maximum"]))
        if _is_num(panels_raw)
        else default_layout["panels"]
    )
    top_raw = layout_in.get("topOffset", raw.get("topOffset", default_layout["topOffset"]))
    top_offset = (
        round(_clamp(float(top_raw), _TOP_OFFSET_SCHEMA["minimum"], _TOP_OFFSET_SCHEMA["maximum"]))
        if _is_num(top_raw)
        else default_layout["topOffset"]
    )
    int_raw = layout_in.get("intensity", raw.get("intensity", default_layout["intensity"]))
    intensity = (
        _clamp(float(int_raw), float(_INTENSITY_SCHEMA["minimum"]), float(_INTENSITY_SCHEMA["maximum"]))
        if _is_num(int_raw)
        else default_layout["intensity"]
    )

    flare_style = flare_in.get("style", raw.get("flareStyle", default_mods["flare"]["style"]))
    if flare_style not in FLARE_STYLES:
        flare_style = default_mods["flare"]["style"]
    orb_style = orb_in.get("style", raw.get("orbStyle", default_mods["orb"]["style"]))
    if orb_style not in ORB_STYLES:
        orb_style = default_mods["orb"]["style"]
    part_style = part_in.get("style", raw.get("particleStyle", default_mods["particles"]["style"]))
    if part_style not in PARTICLE_STYLES:
        part_style = default_mods["particles"]["style"]

    def norm_bool(val: object, default: bool) -> bool:
        return val if isinstance(val, bool) else default

    out: dict[str, Any] = {
        "configVersion": CONFIG_VERSION,
        "screen": screen,
        "geometry": _norm_geometry(raw.get("geometry")),
        "wallpaper": {
            "source": wp_source,
            "image": wp_image,
            "imageDir": wp_dir,
        },
        "layout": {
            "panels": panels,
            "topOffset": top_offset,
            "intensity": intensity,
        },
        "modules": {
            "flare": {
                "enabled": norm_bool(flare_in.get("enabled"), default_mods["flare"]["enabled"]),
                "style": flare_style,
                "position": _norm_pair(flare_in.get("position", raw.get("flare")), default_mods["flare"]["position"]),
            },
            "orb": {
                "enabled": norm_bool(orb_in.get("enabled"), default_mods["orb"]["enabled"]),
                "style": orb_style,
                "position": _norm_pair(orb_in.get("position", raw.get("orb")), default_mods["orb"]["position"]),
            },
            "particles": {
                "enabled": norm_bool(part_in.get("enabled"), default_mods["particles"]["enabled"]),
                "style": part_style,
            },
            "bottomBars": {"enabled": norm_bool(bb_in.get("enabled"), default_mods["bottomBars"]["enabled"])},
            "topBars": {"enabled": norm_bool(tb_in.get("enabled"), default_mods["topBars"]["enabled"])},
            "musicCard": {"enabled": norm_bool(mc_in.get("enabled"), default_mods["musicCard"]["enabled"])},
        },
    }
    if isinstance(raw.get("$schema"), str) and raw["$schema"]:
        return {"$schema": raw["$schema"], **out}
    return out


def _validate_node(value: object, schema: dict[str, Any], path: str) -> list[str]:
    label = path or "root"

    if "oneOf" in schema:
        branch_errors = [_validate_node(value, branch, path) for branch in schema["oneOf"]]
        if any(len(errs) == 0 for errs in branch_errors):
            return []
        if isinstance(value, dict):
            obj_branch = next(
                (errs for branch, errs in zip(schema["oneOf"], branch_errors) if branch.get("type") == "object"),
                None,
            )
            if obj_branch:
                return obj_branch
        return [f"{label} does not match any allowed schema form"]

    if "const" in schema:
        expected = schema["const"]
        if value != expected or type(value) is bool and type(expected) is not bool:
            return [f"{label} must be {expected!r} (got {value!r})"]
        return []

    expected_type = schema.get("type")
    if expected_type == "object":
        if not isinstance(value, dict):
            return [f"{label} must be an object"]
        errors: list[str] = []
        props = schema.get("properties", {})
        for req in schema.get("required", ()):
            if req not in value:
                child = f"{path}.{req}" if path else req
                errors.append(f"{child} is required")
        if schema.get("additionalProperties") is False:
            for key in value:
                if key not in props:
                    child = f"{path}.{key}" if path else key
                    errors.append(f"unknown key '{child}'")
        for key, child_val in value.items():
            if key in props:
                child_path = f"{path}.{key}" if path else key
                errors.extend(_validate_node(child_val, props[key], child_path))
        return errors

    if expected_type == "string":
        if not isinstance(value, str):
            return [f"{label} must be a string"]
        errors = []
        min_len = schema.get("minLength")
        if min_len is not None and len(value.strip()) < min_len:
            errors.append(f"{label} must be a non-empty string")
        if "enum" in schema and value not in schema["enum"]:
            errors.append(f"{label} must be one of {tuple(schema['enum'])}")
        return errors

    if expected_type == "boolean":
        if not isinstance(value, bool):
            return [f"{label} must be a boolean"]
        return []

    if expected_type == "integer":
        if not _is_int(value):
            return [f"{label} must be an integer"]
        errors = []
        if "minimum" in schema and value < schema["minimum"]:
            errors.append(f"{label} must be >= {schema['minimum']}")
        if "maximum" in schema and value > schema["maximum"]:
            errors.append(f"{label} must be <= {schema['maximum']}")
        return errors

    if expected_type == "number":
        if not _is_num(value):
            return [f"{label} must be a number"]
        errors = []
        if "minimum" in schema and float(value) < float(schema["minimum"]):
            errors.append(f"{label} must be >= {schema['minimum']}")
        if "maximum" in schema and float(value) > float(schema["maximum"]):
            errors.append(f"{label} must be <= {schema['maximum']}")
        return errors

    if expected_type == "array":
        if not isinstance(value, list):
            return [f"{label} must be an array"]
        errors = []
        min_items = schema.get("minItems")
        max_items = schema.get("maxItems")
        if min_items is not None and len(value) < min_items:
            errors.append(f"{label} must have at least {min_items} items")
        if max_items is not None and len(value) > max_items:
            errors.append(f"{label} must have at most {max_items} items")
        for idx, item_schema in enumerate(schema.get("prefixItems", ())):
            if idx < len(value):
                errors.extend(_validate_node(value[idx], item_schema, f"{label}[{idx}]"))
        return errors

    return []


def validate_v2_config(raw: object) -> list[str]:
    if not isinstance(raw, dict):
        return ["root value must be a JSON object"]
    errors: list[str] = []
    if raw.get("configVersion") != CONFIG_VERSION:
        errors.append(
            f"configVersion must be {CONFIG_VERSION} (got {raw.get('configVersion')!r}); "
            "run 'lun-visualizer config migrate'"
        )
    for err in _validate_node(raw, SCHEMA, ""):
        if err.startswith("configVersion ") and errors:
            continue
        errors.append(err)
    return errors


def write_config_in_place(data: dict[str, Any], path: Path | None = None) -> None:
    target = config_path() if path is None else path
    target.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(data, indent=2) + "\n"
    mode = "r+" if target.exists() else "w"
    with open(target, mode, encoding="utf-8") as fh:
        fh.seek(0)
        fh.write(payload)
        fh.truncate()


def read_config_file(path: Path | None = None) -> dict[str, Any]:
    target = config_path() if path is None else path
    raw = json.loads(target.read_text(encoding="utf-8"))
    return normalize_v2_config(raw)

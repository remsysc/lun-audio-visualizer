#!/usr/bin/env python3
"""Run Blender to build assets/cc/cc-chibi.blend and pack 360-degree animated WebP clips."""

import shutil
import subprocess
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BLENDER_SCRIPT = ROOT / "scripts" / "build-cc-blender.py"
TMP_DIR = Path("/tmp/cc-blender-frames")
OUT_DIR = ROOT / "assets" / "cc"

OUT_W = 200
OUT_H = 290

ANGLES = ("front", "front34", "side", "back34", "back")

SPECS = [
    ("idle", 32, 62),
    ("napping", 32, 85),
    ("arrived", 24, 36),
    ("blocked", 20, 55),
]
for ang in ANGLES:
    SPECS.append((f"walk-{ang}", 12, 42))
for ang in ANGLES:
    SPECS.append((f"sprint-{ang}", 10, 36))


def main() -> None:
    subprocess.run(["blender", "--background", "--python", str(BLENDER_SCRIPT)], check=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for clip_name, count, duration_ms in SPECS:
        clip_dir = TMP_DIR / clip_name
        frames = []
        for i in range(count):
            p = clip_dir / f"frame_{i:04d}.png"
            if not p.is_file():
                raise FileNotFoundError(f"Missing rendered frame: {p}")
            im = Image.open(p).convert("RGBA").resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)
            frames.append(im)
        out_path = OUT_DIR / f"{clip_name}.webp"
        frames[0].save(
            out_path,
            save_all=True,
            append_images=frames[1:],
            duration=duration_ms,
            loop=0,
            lossless=True,
            quality=95,
            method=4,
        )
        print(f"BUILT {out_path} ({count} frames, {duration_ms}ms/frame, {out_path.stat().st_size} bytes)")

    # Keep fallback aliases walk.webp / sprint.webp pointing to front34
    shutil.copyfile(OUT_DIR / "walk-front34.webp", OUT_DIR / "walk.webp")
    shutil.copyfile(OUT_DIR / "sprint-front34.webp", OUT_DIR / "sprint.webp")


if __name__ == "__main__":
    main()

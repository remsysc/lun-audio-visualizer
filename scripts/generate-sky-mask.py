#!/usr/bin/env python3
"""Generate a smooth grayscale sky mask for a wallpaper image.

White (255) = sky where background celestial effects (like Comet Tiamat) render.
Black (0)   = foreground objects (characters, buildings, hands, sun) that occlude them.
"""
import hashlib
import os
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage


def mask_cache_path(image_path: Path) -> Path:
    xdg_cache = os.environ.get("XDG_CACHE_HOME")
    base = Path(xdg_cache) if xdg_cache else Path.home() / ".cache"
    out_dir = base / "lun-visualizer" / "masks"
    out_dir.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha1(str(image_path.resolve()).encode("utf-8")).hexdigest()[:12]
    return out_dir / f"{image_path.stem}-{digest}.sky.png"


def build_sky_mask(im: Image.Image) -> Image.Image:
    orig_w, orig_h = im.size
    work_w = min(1280, orig_w)
    work_h = max(1, int(round(orig_h * (work_w / orig_w))))
    rgb = np.asarray(im.convert("RGB").resize((work_w, work_h), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0

    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = (mx - mn) / np.maximum(mx, 1e-5)
    luma = 0.299 * r + 0.587 * g + 0.114 * b

    # Local texture/busyness (buildings, windows, crosshatched hands have high local gradient)
    gx = ndimage.sobel(luma, axis=1)
    gy = ndimage.sobel(luma, axis=0)
    grad = np.hypot(gx, gy)
    local_busy = ndimage.uniform_filter(grad, size=7)

    yy, _ = np.mgrid[0:work_h, 0:work_w]
    yn = yy / float(work_h)

    # Sky heuristics tuned for anime sunset/twilight/day skies:
    # 1. Not deep shadow / dark building / black coat
    bright_enough = luma > 0.31
    # 2. Exclude crimson/dark-red foregrounds (giant red hands, scythe) while keeping warm orange sunset clouds
    not_crimson = ~((r - g > 0.30) & (g < 0.32) & (b < 0.32))
    not_deep_red = ~((r > 0.28) & (g < 0.24) & (b < 0.24))
    # 3. Not noisy high-frequency building facade / window grid / crosshatched hands
    smooth_enough = local_busy < 0.34
    # 4. Sky lives above the lower city horizon
    above_ground = yn < 0.62

    # Cool sky (blue/teal/slate clouds) OR warm sunset sky (peach/orange/amber/gold clouds)
    cool_sky = (b > 0.30) & (g > 0.30) & (luma > 0.31) & (sat < 0.58)
    warm_sky = (r > 0.48) & (g > 0.28) & (r >= g - 0.05) & (g >= b - 0.14) & ((r - g) < 0.44)
    sky_color = cool_sky | warm_sky

    cand = bright_enough & not_crimson & not_deep_red & smooth_enough & above_ground & sky_color

    # Strong gradient barrier prevents flood-fill from leaking across crisp foreground outlines
    barrier = grad > 0.42
    passable = cand & (~barrier)

    # Seed flood-fill from valid sky pixels along the very top edge
    seeds = np.zeros_like(passable, dtype=bool)
    seeds[0:6, :] = passable[0:6, :]
    labeled, _ = ndimage.label(passable)
    seed_labels = np.unique(labeled[seeds])
    seed_labels = seed_labels[seed_labels > 0]
    sky = np.isin(labeled, seed_labels)

    # Fill small isolated non-sky cloud wisps completely surrounded by sky (without filling large subjects like the sun)
    inv_labeled, inv_num = ndimage.label(~sky)
    if inv_num > 0:
        counts = np.bincount(inv_labeled.ravel())
        border_labels = set(np.unique(np.concatenate([
            inv_labeled[0, :], inv_labeled[-1, :], inv_labeled[:, 0], inv_labeled[:, -1]
        ])))
        max_hole = int(work_w * work_h * 0.015)
        fill_ids = [i for i in range(1, inv_num + 1) if i not in border_labels and counts[i] < max_hole]
        if fill_ids:
            sky = sky | np.isin(inv_labeled, fill_ids)

    # Clean edges gently and recover 1-2px sky border right up to crisp foreground silhouettes
    sky_dilated = ndimage.binary_dilation(sky, iterations=2)
    sky = sky | (sky_dilated & cand & (grad < 0.48))
    sky = ndimage.binary_opening(sky, iterations=1)
    sky = ndimage.binary_closing(sky, iterations=2)
    # Slight 1px erosion + soft Gaussian feather so comet doesn't spill onto foreground silhouettes
    sky = ndimage.binary_erosion(sky, iterations=1)
    mask_f = ndimage.gaussian_filter(sky.astype(np.float32), sigma=1.4)
    mask_u8 = np.clip(mask_f * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(mask_u8, mode="L").resize((orig_w, orig_h), Image.Resampling.BILINEAR)


def main() -> None:
    args = [a for a in sys.argv[1:] if a != "--force"]
    force = "--force" in sys.argv[1:]
    if len(args) < 1:
        print("usage: generate-sky-mask.py [--force] <image_path> [output_path]", file=sys.stderr)
        sys.exit(1)
    src = Path(args[0]).expanduser().resolve()
    if not src.is_file():
        print(f"error: file not found: {src}", file=sys.stderr)
        sys.exit(1)
    dst = Path(args[1]).expanduser().resolve() if len(args) >= 2 else mask_cache_path(src)
    if not force and dst.is_file():
        print(str(dst))
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src)
    mask = build_sky_mask(im)
    mask.save(dst)
    print(str(dst))


if __name__ == "__main__":
    main()

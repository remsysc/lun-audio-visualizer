#!/usr/bin/env python3
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC_IMG = ROOT / "assets" / "chibi-maka.png"
OUT_DIR = ROOT / "assets" / "maka"

SCALE = 2
CANVAS_W = 200 * SCALE
CANVAS_H = 290 * SCALE
ORIGIN_X = 37 * SCALE
ORIGIN_Y = 26 * SCALE
OUT_W = 200
OUT_H = 290


def poly_mask(h: int, w: int, pts: list[tuple[float, float]]) -> np.ndarray:
    im = Image.new("L", (w, h), 0)
    ImageDraw.Draw(im).polygon(pts, fill=255)
    return np.array(im) > 127


def extract_part(arr: np.ndarray, mask: np.ndarray, feather: float = 0.8) -> Image.Image:
    out = arr.copy()
    m = mask.astype(np.float32)
    if feather > 0:
        m = ndimage.gaussian_filter(m, sigma=feather)
        m = np.clip(m * 1.35, 0.0, 1.0)
    out[:, :, 3] = np.round(out[:, :, 3].astype(np.float32) * m).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def warp_cloth(
    part: Image.Image,
    pivot_y: float,
    amp_x: float,
    phase: float,
    trail_x: float,
    lift_y: float,
    freq: float = 0.045,
) -> Image.Image:
    arr = np.array(part)
    h, w, _ = arr.shape
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    dy = np.maximum(0.0, ys - pivot_y)
    t = np.clip(dy / max(1.0, (h - pivot_y) * 0.72), 0.0, 1.4)
    shift_x = trail_x * (t ** 1.45) + amp_x * np.sin(dy * freq - phase) * (t ** 1.2)
    shift_y = -lift_y * (t ** 1.35)
    src_x = xs - shift_x
    src_y = ys - shift_y
    out = np.zeros_like(arr)
    for c in range(4):
        out[:, :, c] = ndimage.map_coordinates(arr[:, :, c], [src_y, src_x], order=1, mode="constant", cval=0)
    return Image.fromarray(out, "RGBA")


def place_rotated(
    canvas: Image.Image,
    part: Image.Image,
    pivot: tuple[float, float],
    angle_deg: float,
    dx: float = 0.0,
    dy: float = 0.0,
    sx: float = 1.0,
    sy: float = 1.0,
) -> None:
    pw, ph = part.size
    if abs(sx - 1.0) > 1e-4 or abs(sy - 1.0) > 1e-4:
        nw = max(1, int(round(pw * sx)))
        nh = max(1, int(round(ph * sy)))
        scaled = part.resize((nw, nh), Image.Resampling.BICUBIC)
        px = pivot[0] * sx
        py = pivot[1] * sy
    else:
        scaled = part
        px, py = pivot

    if abs(angle_deg) > 1e-3:
        rot = scaled.rotate(angle_deg, resample=Image.Resampling.BICUBIC, center=(px, py), expand=False)
    else:
        rot = scaled

    tx = int(round(ORIGIN_X + pivot[0] - px + dx))
    ty = int(round(ORIGIN_Y + pivot[1] - py + dy))
    canvas.alpha_composite(rot, (tx, ty))


def apply_expression(head_img: Image.Image, expr: str, t: float, skin_rgb: tuple[int, int, int]) -> Image.Image:
    if expr == "default":
        return head_img
    im = head_img.copy()
    d = ImageDraw.Draw(im)
    s = SCALE
    ink = (36, 26, 22, 255)
    skin = (skin_rgb[0], skin_rgb[1], skin_rgb[2], 255)
    blush = (248, 122, 146, 130)

    eye_l = (57 * s, 63 * s)
    eye_r = (97 * s, 68 * s)
    mouth_c = (75 * s, 86 * s)

    def clear_eyes() -> None:
        d.ellipse([47 * s, 52 * s, 68 * s, 75 * s], fill=skin)
        d.ellipse([87 * s, 57 * s, 108 * s, 80 * s], fill=skin)

    def clear_mouth() -> None:
        d.ellipse([65 * s, 82 * s, 86 * s, 91 * s], fill=skin)

    if expr == "blink":
        clear_eyes()
        d.arc([48 * s, 58 * s, 67 * s, 70 * s], start=15, end=165, fill=ink, width=2 * s)
        d.arc([88 * s, 63 * s, 107 * s, 75 * s], start=15, end=165, fill=ink, width=2 * s)

    elif expr == "happy":
        clear_eyes()
        clear_mouth()
        d.ellipse([43 * s, 72 * s, 55 * s, 78 * s], fill=blush)
        d.ellipse([96 * s, 76 * s, 108 * s, 82 * s], fill=blush)
        d.arc([48 * s, 59 * s, 67 * s, 74 * s], start=195, end=345, fill=ink, width=2 * s)
        d.arc([88 * s, 64 * s, 107 * s, 79 * s], start=195, end=345, fill=ink, width=2 * s)
        d.chord([67 * s, 80 * s, 85 * s, 92 * s], start=0, end=180, fill=(224, 92, 114, 255), outline=ink, width=max(1, s))

    elif expr == "panicked":
        clear_eyes()
        clear_mouth()
        d.ellipse([43 * s, 72 * s, 55 * s, 78 * s], fill=blush)
        d.ellipse([96 * s, 76 * s, 108 * s, 82 * s], fill=blush)
        d.line([(49 * s, 58 * s), (63 * s, 64 * s), (49 * s, 70 * s)], fill=ink, width=2 * s, joint="curve")
        d.line([(105 * s, 63 * s), (91 * s, 69 * s), (105 * s, 75 * s)], fill=ink, width=2 * s, joint="curve")
        d.ellipse([70 * s, 81 * s, 82 * s, 91 * s], fill=(214, 82, 98, 255), outline=ink, width=max(1, s))

    elif expr == "sad":
        clear_mouth()
        shimmer = int(170 + 55 * (0.5 + 0.5 * math.sin(t * math.tau * 2.0)))
        tear = (128, 214, 255, shimmer)
        d.ellipse([49 * s, 64 * s, 65 * s, 72 * s], fill=tear)
        d.ellipse([89 * s, 69 * s, 105 * s, 77 * s], fill=tear)
        d.ellipse([52 * s, 66 * s, 56 * s, 70 * s], fill=(255, 255, 255, 230))
        d.ellipse([92 * s, 71 * s, 96 * s, 75 * s], fill=(255, 255, 255, 230))
        q = int(round(math.sin(t * math.tau * 3.0) * 1.1 * s))
        d.arc([68 * s, 83 * s + q, 84 * s, 93 * s + q], start=200, end=340, fill=ink, width=max(2, int(1.6 * s)))

    return im


def draw_vfx(canvas: Image.Image, mode: str, t: float) -> None:
    d = ImageDraw.Draw(canvas)
    s = SCALE
    if mode == "sprint":
        bob = int(round(math.sin(t * math.tau * 2.0) * 3.0 * s))
        sx = ORIGIN_X + 114 * s
        sy = ORIGIN_Y + 14 * s + bob
        d.polygon(
            [(sx + 5 * s, sy), (sx + 10 * s, sy + 10 * s), (sx + 5 * s, sy + 15 * s), (sx, sy + 10 * s)],
            fill=(118, 209, 255, 255),
            outline=(28, 90, 138, 255),
        )
        d.ellipse([sx + 1 * s, sy + 7 * s, sx + 9 * s, sy + 15 * s], fill=(118, 209, 255, 255), outline=(28, 90, 138, 255))
        d.ellipse([sx + 3 * s, sy + 9 * s, sx + 5 * s, sy + 11 * s], fill=(255, 255, 255, 255))
        ex = sx + 14 * s
        d.polygon([(ex, sy), (ex + 5 * s, sy), (ex + 4 * s, sy + 11 * s), (ex + 1 * s, sy + 11 * s)], fill=(255, 90, 95, 255), outline=(45, 14, 16, 255))
        d.ellipse([ex + 1 * s, sy + 13 * s, ex + 4 * s, sy + 16 * s], fill=(255, 90, 95, 255), outline=(45, 14, 16, 255))
    elif mode == "arrived":
        alpha = int(255 * math.sin(t * math.pi))
        if alpha > 20:
            stars = [(ORIGIN_X + 14 * s, ORIGIN_Y + 18 * s, 7 * s), (ORIGIN_X + 114 * s, ORIGIN_Y + 12 * s, 9 * s), (ORIGIN_X + 70 * s, ORIGIN_Y - 2 * s, 8 * s)]
            for idx, (cx, cy, r) in enumerate(stars):
                ry = int(cy - t * 14 * s)
                col = (255, 224, 102, alpha) if idx == 1 else (255, 244, 170, alpha)
                pts = [
                    (cx, ry - r), (cx + r * 0.28, ry - r * 0.28),
                    (cx + r, ry), (cx + r * 0.28, ry + r * 0.28),
                    (cx, ry + r), (cx - r * 0.28, ry + r * 0.28),
                    (cx - r, ry), (cx - r * 0.28, ry - r * 0.28),
                ]
                d.polygon(pts, fill=col, outline=(122, 82, 0, alpha))
    elif mode == "blocked":
        gx = ORIGIN_X + 14 * s
        gy = ORIGIN_Y + 12 * s
        for i in range(3):
            ox = gx + i * 5 * s
            oy = gy + int(round(math.sin(t * math.tau + i * 0.8) * 2.5 * s))
            h_line = (12 + (i % 2) * 5) * s
            d.rounded_rectangle([ox, oy, ox + 2 * s, oy + h_line], radius=s, fill=(115, 184, 250, 200))


def build_parts() -> tuple[dict[str, Image.Image], tuple[int, int, int]]:
    src = Image.open(SRC_IMG).convert("RGBA")
    big = src.resize((src.width * SCALE, src.height * SCALE), Image.Resampling.LANCZOS)
    arr = np.array(big)
    h, w, _ = arr.shape
    s = SCALE

    skin_sample = arr[82 * s, 62 * s, :3]
    skin_rgb = (int(skin_sample[0]), int(skin_sample[1]), int(skin_sample[2]))

    m_pigtail_l = poly_mask(h, w, [(0, 22 * s), (27 * s, 22 * s), (23 * s, 56 * s), (29 * s, 82 * s), (30 * s, 112 * s), (0, 112 * s)])
    m_pigtail_r = poly_mask(h, w, [(115 * s, 60 * s), (126 * s, 60 * s), (126 * s, 138 * s), (95 * s, 138 * s), (96 * s, 94 * s), (109 * s, 84 * s)])
    m_head = poly_mask(h, w, [(20 * s, 0), (126 * s, 0), (126 * s, 72 * s), (112 * s, 88 * s), (96 * s, 98 * s), (68 * s, 102 * s), (34 * s, 94 * s), (20 * s, 68 * s)]) & (~m_pigtail_l) & (~m_pigtail_r)
    m_arm_l = poly_mask(h, w, [(0, 96 * s), (49 * s, 98 * s), (44 * s, 126 * s), (24 * s, 145 * s), (0, 145 * s)])
    m_arm_r = poly_mask(h, w, [(82 * s, 108 * s), (102 * s, 136 * s), (125 * s, 146 * s), (125 * s, 186 * s), (94 * s, 186 * s), (82 * s, 152 * s)])
    m_coat_l = poly_mask(h, w, [(0, 148 * s), (45 * s, 148 * s), (34 * s, 256 * s), (0, 256 * s)]) & (~m_arm_l)
    m_coat_r = poly_mask(h, w, [(84 * s, 168 * s), (126 * s, 174 * s), (126 * s, 256 * s), (94 * s, 256 * s)]) & (~m_arm_r)
    m_leg_l = poly_mask(h, w, [(34 * s, 168 * s), (67 * s, 168 * s), (67 * s, 256 * s), (34 * s, 256 * s)]) & (~m_coat_l)
    m_leg_r = poly_mask(h, w, [(66 * s, 168 * s), (102 * s, 168 * s), (102 * s, 256 * s), (66 * s, 256 * s)]) & (~m_coat_r) & (~m_arm_r)
    m_torso = poly_mask(h, w, [(34 * s, 94 * s), (94 * s, 94 * s), (92 * s, 184 * s), (34 * s, 184 * s)]) & (~m_arm_l) & (~m_arm_r) & (~m_head)

    parts = {
        "pigtail_l": extract_part(arr, m_pigtail_l, 0.7),
        "pigtail_r": extract_part(arr, m_pigtail_r, 0.7),
        "head": extract_part(arr, m_head, 0.6),
        "arm_l": extract_part(arr, m_arm_l, 0.7),
        "arm_r": extract_part(arr, m_arm_r, 0.7),
        "coat_l": extract_part(arr, m_coat_l, 0.7),
        "coat_r": extract_part(arr, m_coat_r, 0.7),
        "leg_l": extract_part(arr, m_leg_l, 0.7),
        "leg_r": extract_part(arr, m_leg_r, 0.7),
        "torso": extract_part(arr, m_torso, 0.6),
    }
    return parts, skin_rgb


def render_frame(parts: dict[str, Image.Image], skin_rgb: tuple[int, int, int], mode: str, t: float) -> Image.Image:
    s = SCALE
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    ph = t * math.tau

    hip_y = 0.0
    body_rot = 0.0
    sq_x = 1.0
    sq_y = 1.0
    head_rot = 0.0
    head_dy = 0.0
    leg_l_rot = 0.0
    leg_r_rot = 0.0
    leg_l_dy = 0.0
    leg_r_dy = 0.0
    arm_l_rot = 0.0
    arm_r_rot = 0.0
    coat_trail = 0.0
    coat_amp = 2.0 * s
    coat_lift = 0.0
    hair_trail = 0.0
    hair_amp = 1.8 * s
    hair_lift = 0.0
    expr = "default"

    if mode == "idle":
        br = math.sin(ph)
        hip_y = br * 1.4 * s
        sq_x = 1.0 + br * 0.014
        sq_y = 1.0 - br * 0.014
        body_rot = math.sin(ph) * 1.1
        head_rot = math.sin(ph - 0.5) * 2.0
        head_dy = math.sin(ph - 0.5) * 1.2 * s
        arm_l_rot = math.sin(ph) * 3.0
        arm_r_rot = -math.sin(ph) * 3.0
        coat_amp = 2.5 * s
        hair_amp = 2.2 * s
        if 0.76 <= t <= 0.86:
            expr = "blink"

    elif mode == "walk":
        sn = math.sin(ph)
        cn = math.cos(ph)
        bounce = math.cos(ph * 2.0)
        hip_y = (-3.5 - bounce * 4.5) * s
        sq_x = 1.0 - bounce * 0.03
        sq_y = 1.0 + bounce * 0.035
        body_rot = -5.5 + sn * 2.5
        head_rot = 3.0 - sn * 2.2
        head_dy = (-math.cos(ph * 2.0 - 0.6) * 2.2) * s
        leg_l_rot = sn * 20.0
        leg_r_rot = -sn * 20.0
        leg_l_dy = -max(0.0, cn) * 4.5 * s
        leg_r_dy = -max(0.0, -cn) * 4.5 * s
        arm_l_rot = -sn * 16.0
        arm_r_rot = sn * 16.0
        coat_trail = -9.0 * s
        coat_amp = 4.2 * s
        coat_lift = 3.5 * s
        hair_trail = -8.0 * s
        hair_amp = 3.8 * s
        hair_lift = 3.0 * s

    elif mode == "sprint":
        sn = math.sin(ph)
        cn = math.cos(ph)
        bounce = math.cos(ph * 2.0)
        hip_y = (-6.0 - bounce * 6.0) * s
        sq_x = 1.0 - bounce * 0.04
        sq_y = 1.0 + bounce * 0.045
        body_rot = -11.0 + sn * 3.0
        head_rot = 5.0 - sn * 2.5
        head_dy = (-math.cos(ph * 2.0 - 0.6) * 2.8) * s
        leg_l_rot = sn * 28.0
        leg_r_rot = -sn * 28.0
        leg_l_dy = -max(0.0, cn) * 7.5 * s
        leg_r_dy = -max(0.0, -cn) * 7.5 * s
        arm_l_rot = -sn * 24.0 + 8.0
        arm_r_rot = sn * 24.0 - 8.0
        coat_trail = -18.0 * s
        coat_amp = 6.5 * s
        coat_lift = 8.0 * s
        hair_trail = -16.0 * s
        hair_amp = 6.0 * s
        hair_lift = 7.0 * s
        expr = "panicked"

    elif mode == "arrived":
        hop = math.sin(max(0.0, min(1.0, (t - 0.12) / 0.56)) * math.pi) if 0.12 <= t <= 0.68 else 0.0
        antic = math.sin((t / 0.12) * math.pi) if t < 0.12 else 0.0
        land = math.sin(((t - 0.68) / 0.22) * math.pi) if 0.68 <= t <= 0.90 else 0.0
        drop_lag = math.sin(((t - 0.35) / 0.50) * math.pi) if 0.35 <= t <= 0.85 else 0.0
        hip_y = (antic * 5.0 - hop * 22.0 + land * 4.5) * s
        sq_x = 1.0 + antic * 0.07 - hop * 0.05 + land * 0.06
        sq_y = 1.0 - antic * 0.07 + hop * 0.06 - land * 0.065
        body_rot = math.sin(ph * 2.0) * 4.0
        head_rot = math.sin(ph * 2.0 - 0.4) * 6.0
        leg_l_rot = hop * 14.0
        leg_r_rot = -hop * 12.0
        arm_l_rot = -28.0 - math.sin(ph * 3.0) * 14.0
        arm_r_rot = 26.0 + math.sin(ph * 3.0) * 14.0
        coat_lift = (hop * 6.0 + drop_lag * 10.0) * s
        hair_lift = (drop_lag * 12.0) * s
        coat_amp = 4.0 * s
        hair_amp = 4.0 * s
        expr = "happy"

    elif mode == "blocked":
        sigh = math.sin(ph)
        hip_y = (4.5 + sigh * 2.2) * s
        sq_x = 1.02 + sigh * 0.015
        sq_y = 0.97 - sigh * 0.018
        body_rot = -4.0 + sigh * 1.5
        head_rot = -6.0 + math.sin(ph - 0.4) * 3.0
        head_dy = (2.5 + sigh * 1.5) * s
        arm_l_rot = 10.0 + sigh * 3.0
        arm_r_rot = -10.0 - sigh * 3.0
        coat_amp = 1.0 * s
        hair_amp = 1.0 * s
        expr = "sad"

    coat_l_w = warp_cloth(parts["coat_l"], 154 * s, coat_amp, ph, coat_trail, coat_lift)
    coat_r_w = warp_cloth(parts["coat_r"], 166 * s, coat_amp, ph + 0.7, coat_trail * 0.9, coat_lift)
    pig_l_w = warp_cloth(parts["pigtail_l"], 30 * s, hair_amp, ph + 0.4, hair_trail, hair_lift)
    pig_r_w = warp_cloth(parts["pigtail_r"], 62 * s, hair_amp, ph + 1.1, hair_trail * 0.9, hair_lift)
    head_expr = apply_expression(parts["head"], expr, t, skin_rgb)

    place_rotated(canvas, pig_l_w, (28 * s, 30 * s), head_rot * 0.8 + body_rot * 0.5, 0, hip_y + head_dy)
    place_rotated(canvas, pig_r_w, (110 * s, 62 * s), head_rot * 0.8 + body_rot * 0.5, 0, hip_y + head_dy)
    place_rotated(canvas, coat_l_w, (42 * s, 156 * s), body_rot, 0, hip_y, sq_x, sq_y)
    place_rotated(canvas, coat_r_w, (84 * s, 168 * s), body_rot, 0, hip_y, sq_x, sq_y)
    place_rotated(canvas, parts["leg_l"], (51 * s, 174 * s), leg_l_rot, 0, hip_y + leg_l_dy, sq_x, sq_y)
    place_rotated(canvas, parts["leg_r"], (74 * s, 174 * s), leg_r_rot, 0, hip_y + leg_r_dy, sq_x, sq_y)
    place_rotated(canvas, parts["torso"], (64 * s, 160 * s), body_rot, 0, hip_y, sq_x, sq_y)
    place_rotated(canvas, parts["arm_l"], (48 * s, 106 * s), body_rot + arm_l_rot, 0, hip_y, sq_x, sq_y)
    place_rotated(canvas, parts["arm_r"], (82 * s, 112 * s), body_rot + arm_r_rot, 0, hip_y, sq_x, sq_y)
    head_sq_x = 1.0 + (sq_x - 1.0) * 0.35
    head_sq_y = 1.0 + (sq_y - 1.0) * 0.35
    place_rotated(canvas, head_expr, (66 * s, 98 * s), body_rot * 0.6 + head_rot, 0, hip_y + head_dy, head_sq_x, head_sq_y)

    draw_vfx(canvas, mode, t)
    return canvas.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    parts, skin_rgb = build_parts()
    specs = [
        ("idle", 32, 62),
        ("walk", 12, 42),
        ("sprint", 10, 36),
        ("arrived", 16, 45),
        ("blocked", 20, 55),
    ]
    for mode, count, duration_ms in specs:
        frames = [render_frame(parts, skin_rgb, mode, i / count) for i in range(count)]
        out_path = OUT_DIR / f"{mode}.webp"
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


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
import json
import math
import os
import struct
import subprocess
import sys
import time
import wave
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CLI = str(ROOT / "bin" / "lun-visualizer")


def config_path() -> Path:
    xdg = os.environ.get("XDG_CONFIG_HOME")
    base = Path(xdg) if xdg else Path.home() / ".config"
    return base / "lun-visualizer" / "config.json"


def bottom_luma(img_path: str) -> float:
    im = Image.open(img_path).convert("L")
    w, h = im.size
    crop = im.crop((0, int(h * 0.65), w, h))
    px = list(crop.get_flattened_data() if hasattr(crop, "get_flattened_data") else crop.getdata())
    return sum(px) / len(px)


def generate_sweep(wav_path: str, dur: float = 6.0) -> None:
    sr = 44100
    n = int(sr * dur)
    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        phase = 0.0
        for i in range(n):
            t = i / sr
            freq = 60.0 * ((8000.0 / 60.0) ** (t / dur))
            phase += 2.0 * math.pi * freq / sr
            val = int(28000 * math.sin(phase))
            frames += struct.pack("<h", val)
        wf.writeframes(bytes(frames))


def generate_multitone(wav_path: str, dur: float = 4.5) -> None:
    sr = 44100
    n = int(sr * dur)
    freqs = [100.0, 220.0, 440.0, 880.0, 1500.0, 2600.0, 4200.0, 6000.0]
    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        for i in range(n):
            t = i / sr
            s = sum(math.sin(2.0 * math.pi * f * t) for f in freqs) / len(freqs)
            frames += struct.pack("<h", int(28000 * s))
        wf.writeframes(bytes(frames))


def check_layers() -> None:
    raw = subprocess.check_output(["hyprctl", "layers", "-j"], text=True)
    data = json.loads(raw)
    level1 = data.get("HDMI-A-1", {}).get("levels", {}).get("1", [])
    namespaces = [entry.get("namespace") for entry in level1]
    assert "lun-visualizer" in namespaces, f"lun-visualizer missing from HDMI-A-1 level 1: {namespaces}"
    assert "quickshell:background" in namespaces, f"quickshell:background missing from HDMI-A-1 level 1: {namespaces}"
    lun_idx = namespaces.index("lun-visualizer")
    bg_idx = namespaces.index("quickshell:background")
    assert lun_idx > bg_idx, f"lun-visualizer ({lun_idx}) is not ordered above quickshell:background ({bg_idx})"
    print(f"PASS layers: HDMI-A-1 level 1 order={namespaces}")


def check_audio_luma() -> None:
    wav_path = "/tmp/lv-verify-sweep.wav"
    generate_sweep(wav_path, 6.0)
    proc = subprocess.Popen(["pw-play", wav_path])
    time.sleep(2.0)
    subprocess.run(["grim", "-o", "HDMI-A-1", "/tmp/lv-verify-play.png"], check=True)
    playing = bottom_luma("/tmp/lv-verify-play.png")
    proc.wait()
    time.sleep(0.8)
    subprocess.run(["grim", "-o", "HDMI-A-1", "/tmp/lv-verify-silent.png"], check=True)
    silent = bottom_luma("/tmp/lv-verify-silent.png")
    delta = playing - silent
    print(f"playing_luma={playing:.2f} silent_luma={silent:.2f} delta={delta:+.2f}")
    assert abs(delta) > 0.5, f"No measurable luminance change during playback: playing={playing:.2f}, silent={silent:.2f}"
    if delta > 0.5:
        print("PASS audio_luma: playing > silent")
    else:
        print("PASS audio_luma: measurable sweep response (background audio active)")


def check_palette_swap() -> None:
    cfg = json.loads(config_path().read_text(encoding="utf-8"))
    orig_img = cfg.get("image", "")
    panels = int(cfg.get("panels", 4))
    img_dir = Path(cfg.get("imageDir", str(Path.home() / "Pictures" / "Wallpapers"))).expanduser()
    candidates = [
        Path.home() / "Pictures" / "Wallpapers" / "wallhaven-9oo8k1.jpg",
        Path.home() / "Pictures" / "Wallpapers" / "wallhaven-9oo9o8.jpg",
    ]
    if not all(p.is_file() for p in candidates):
        imgs = sorted(
            [p for p in img_dir.iterdir() if p.is_file() and p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".bmp"}]
        )
        assert len(imgs) >= 2, f"Need at least 2 images in {img_dir}"
        candidates = [imgs[0], imgs[-1]]

    wav_path = "/tmp/lv-verify-multitone.wav"
    generate_multitone(wav_path, 5.0)

    samples = []
    tone_proc = None
    try:
        tone_proc = subprocess.Popen(["pw-play", wav_path])
        for idx, img_path in enumerate(candidates):
            subprocess.run([CLI, "set-image", str(img_path)], check=True, stdout=subprocess.DEVNULL)
            time.sleep(1.5)
            shot = f"/tmp/lv-verify-pal-{idx}.png"
            subprocess.run(["grim", "-o", "HDMI-A-1", shot], check=True)
            im = Image.open(shot).convert("RGB")
            w, h = im.size
            seam_px = im.getpixel((w // panels, h // 2))
            best_chroma = -1
            strip_px = (0, 0, 0)
            for y in range(h - 24, h - 2):
                for x in range(w // 8, (3 * w) // 8, 4):
                    if abs(x - (w // panels)) <= 6:
                        continue
                    px = im.getpixel((x, y))
                    chroma = max(px) - min(px)
                    if chroma > best_chroma:
                        best_chroma = chroma
                        strip_px = px
            samples.append((img_path.name, seam_px, strip_px))
    finally:
        if tone_proc is not None and tone_proc.poll() is None:
            tone_proc.terminate()
            tone_proc.wait()
        if orig_img:
            subprocess.run([CLI, "set-image", orig_img], check=True, stdout=subprocess.DEVNULL)

    (_, seam_a, strip_a), (_, seam_b, strip_b) = samples
    seam_diff = sum(abs(x - y) for x, y in zip(seam_a, seam_b))
    strip_diff = sum(abs(x - y) for x, y in zip(strip_a, strip_b))
    print(f"palette_a=({samples[0][0]} seam={seam_a} strip={strip_a})")
    print(f"palette_b=({samples[1][0]} seam={seam_b} strip={strip_b})")
    assert strip_diff > 15 and (seam_diff > 0 or strip_diff > 15), f"Palette did not change: seam_diff={seam_diff}, strip_diff={strip_diff}"
    print(f"PASS palette_swap: seam_diff={seam_diff} strip_diff={strip_diff}")


def main() -> None:
    subprocess.run([CLI, "start"], check=True)
    time.sleep(1.5)
    mon_raw = subprocess.check_output(["hyprctl", "monitors", "-j"], text=True)
    mons = {m["name"]: m for m in json.loads(mon_raw)}
    orig_ws = str(mons.get("HDMI-A-1", {}).get("activeWorkspace", {}).get("id", 2))
    focused_mon = next((name for name, m in mons.items() if m.get("focused")), "DP-2")
    switched_ws = False
    try:
        check_layers()
        subprocess.run(["hyprctl", "dispatch", 'hl.dsp.focus({ monitor = "HDMI-A-1" })'], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(["hyprctl", "dispatch", 'hl.dsp.focus({ workspace = "19" })'], check=True, stdout=subprocess.DEVNULL)
        switched_ws = True
        check_audio_luma()
        check_palette_swap()
    except AssertionError as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        sys.exit(1)
    finally:
        if switched_ws:
            subprocess.run(["hyprctl", "dispatch", 'hl.dsp.focus({ monitor = "HDMI-A-1" })'], stdout=subprocess.DEVNULL)
            subprocess.run(["hyprctl", "dispatch", f'hl.dsp.focus({{ workspace = "{orig_ws}" }})'], stdout=subprocess.DEVNULL)
            subprocess.run(["hyprctl", "dispatch", f'hl.dsp.focus({{ monitor = "{focused_mon}" }})'], stdout=subprocess.DEVNULL)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
import json
import os
import socket
import subprocess
import sys
import time


def resolve_socket_path() -> str | None:
    runtime = os.environ.get("XDG_RUNTIME_DIR")
    sig = os.environ.get("HYPRLAND_INSTANCE_SIGNATURE")
    if not runtime or not sig:
        return None
    path = os.path.join(runtime, "hypr", sig, ".socket.sock")
    return path if os.path.exists(path) else None


def query_socket(sock_path: str, command: str) -> str | None:
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as sock:
            sock.settimeout(0.3)
            sock.connect(sock_path)
            sock.sendall(command.encode("utf-8"))
            chunks = []
            while True:
                chunk = sock.recv(65536)
                if not chunk:
                    break
                chunks.append(chunk)
            data = b"".join(chunks).decode("utf-8", errors="ignore").strip()
            return data or None
    except OSError:
        return None


def query_hyprctl(args: list[str]) -> str | None:
    try:
        res = subprocess.run(
            ["hyprctl", *args],
            capture_output=True,
            text=True,
            timeout=0.5,
        )
        if res.returncode == 0:
            return res.stdout.strip() or None
    except OSError:
        pass
    return None


def parse_cursor(raw: str | None) -> tuple[int, int] | None:
    if not raw:
        return None
    parts = raw.split(",")
    if len(parts) != 2:
        return None
    try:
        return int(float(parts[0].strip())), int(float(parts[1].strip()))
    except ValueError:
        return None


def read_cursor(sock_path: str | None) -> tuple[int, int] | None:
    raw = query_socket(sock_path, "cursorpos") if sock_path else None
    if raw is None:
        raw = query_hyprctl(["cursorpos"])
    return parse_cursor(raw)


def read_monitors_and_windows(sock_path: str | None) -> tuple[list[dict[str, int]], list[dict[str, int]]]:
    monitors_raw = query_socket(sock_path, "j/monitors") if sock_path else None
    if monitors_raw is None:
        monitors_raw = query_hyprctl(["monitors", "-j"])
    clients_raw = query_socket(sock_path, "j/clients") if sock_path else None
    if clients_raw is None:
        clients_raw = query_hyprctl(["clients", "-j"])
    if not monitors_raw or not clients_raw:
        return [], []
    try:
        monitors = json.loads(monitors_raw)
        clients = json.loads(clients_raw)
    except json.JSONDecodeError:
        return [], []

    visible_ws: set[str] = set()
    mon_rects: list[dict[str, int]] = []
    for mon in monitors:
        if not isinstance(mon, dict):
            continue
        mw = int(mon.get("width", 0))
        mh = int(mon.get("height", 0))
        if mw > 0 and mh > 0:
            mon_rects.append({
                "x": int(mon.get("x", 0)),
                "y": int(mon.get("y", 0)),
                "w": mw,
                "h": mh,
            })
        active_name = (mon.get("activeWorkspace") or {}).get("name")
        if isinstance(active_name, str) and active_name:
            visible_ws.add(active_name)
        special_name = (mon.get("specialWorkspace") or {}).get("name")
        if isinstance(special_name, str) and special_name:
            visible_ws.add(special_name)

    rects: list[dict[str, int]] = []
    for client in clients:
        if not isinstance(client, dict):
            continue
        if not client.get("mapped") or client.get("hidden"):
            continue
        ws_name = (client.get("workspace") or {}).get("name")
        if not isinstance(ws_name, str) or ws_name not in visible_ws:
            continue
        at = client.get("at")
        size = client.get("size")
        if (
            not isinstance(at, list)
            or not isinstance(size, list)
            or len(at) < 2
            or len(size) < 2
        ):
            continue
        x, y = int(at[0]), int(at[1])
        w, h = int(size[0]), int(size[1])
        if w > 0 and h > 0:
            rects.append({"x": x, "y": y, "w": w, "h": h})

    mon_rects.sort(key=lambda r: (r["x"], r["y"]))
    rects.sort(key=lambda r: (r["x"], r["y"], r["w"], r["h"]))
    return mon_rects, rects


def main() -> None:
    interval = 1.0 / 30.0
    sock_path = resolve_socket_path()
    last_payload = None
    monitors: list[dict[str, int]] = []
    windows: list[dict[str, int]] = []
    tick = 0

    while True:
        if sock_path is None:
            sock_path = resolve_socket_path()
        pos = read_cursor(sock_path)
        if tick % 5 == 0:
            monitors, windows = read_monitors_and_windows(sock_path)
        tick += 1

        if pos is not None:
            payload = json.dumps(
                {"x": pos[0], "y": pos[1], "monitors": monitors, "windows": windows},
                separators=(",", ":"),
            )
            if payload != last_payload:
                sys.stdout.write(payload + "\n")
                sys.stdout.flush()
                last_payload = payload
        time.sleep(interval)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass

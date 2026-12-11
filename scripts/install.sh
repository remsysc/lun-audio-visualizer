#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
XDG_CFG="${XDG_CONFIG_HOME:-$HOME/.config}"
HYPR_DIR="$XDG_CFG/hypr"
HYPR_CONF="$HYPR_DIR/hyprland.conf"
HYPR_CUSTOM="$HYPR_DIR/custom"
BIN_LINK="$HOME/.local/bin/lun-visualizer"

MODE="auto"
UNINSTALL=0

usage() {
  cat <<'EOF'
Usage: ./scripts/install.sh [OPTIONS]

Options:
  --hypr-conf   Add managed keybinds and layerrule block to ~/.config/hypr/hyprland.conf
  --hypr-lua    Add managed blocks to ~/.config/hypr/custom/keybinds.lua and rules.lua
  --no-hypr     Skip Hyprland integration
  --uninstall   Remove ~/.local/bin/lun-visualizer symlink and managed Hyprland blocks
  -h, --help    Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --hypr-conf) MODE="hypr-conf" ;;
    --hypr-lua) MODE="hypr-lua" ;;
    --no-hypr) MODE="none" ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "error: unknown option '$1'" >&2; usage >&2; exit 1 ;;
  esac
  shift
done

upsert_block() {
  local target="$1"
  local start_marker="$2"
  local end_marker="$3"
  local block="$4"
  mkdir -p "$(dirname "$target")"
  touch "$target"
  python3 - "$target" "$start_marker" "$end_marker" "$block" <<'PY'
import re
import sys
from pathlib import Path

path = Path(sys.argv[1])
start_m, end_m = re.escape(sys.argv[2]), re.escape(sys.argv[3])
block = sys.argv[4].strip() + "\n"
text = path.read_text(encoding="utf-8")
pattern = re.compile(rf"{start_m}\n.*?{end_m}\n?", re.DOTALL)
if pattern.search(text):
    new_text = pattern.sub(block, text, count=1)
else:
    sep = "" if (not text or text.endswith("\n\n")) else ("\n" if text.endswith("\n") else "\n\n")
    new_text = text + sep + block
path.write_text(new_text, encoding="utf-8")
PY
}

remove_block() {
  local target="$1"
  local start_marker="$2"
  local end_marker="$3"
  [[ -f "$target" ]] || return 0
  python3 - "$target" "$start_marker" "$end_marker" <<'PY'
import re
import sys
from pathlib import Path

path = Path(sys.argv[1])
start_m, end_m = re.escape(sys.argv[2]), re.escape(sys.argv[3])
text = path.read_text(encoding="utf-8")
pattern = re.compile(rf"\n?{start_m}\n.*?{end_m}\n?", re.DOTALL)
new_text = pattern.sub("\n", text).lstrip("\n")
if new_text != text:
    path.write_text(new_text, encoding="utf-8")
PY
}

if [[ "$UNINSTALL" -eq 1 ]]; then
  rm -f "$BIN_LINK"
  remove_block "$HYPR_CONF" "# >>> lun-visualizer" "# <<< lun-visualizer"
  remove_block "$HYPR_CUSTOM/keybinds.lua" "-- >>> lun-visualizer" "-- <<< lun-visualizer"
  remove_block "$HYPR_CUSTOM/rules.lua" "-- >>> lun-visualizer" "-- <<< lun-visualizer"
  echo "uninstalled lun-visualizer symlink and managed Hyprland blocks"
  echo "config preserved at $XDG_CFG/lun-visualizer/config.json"
  exit 0
fi

missing_req=()
for cmd in qs cava python3; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    missing_req+=("$cmd")
  fi
done
if [[ ${#missing_req[@]} -gt 0 ]]; then
  echo "warning: missing required commands: ${missing_req[*]}" >&2
fi

for opt in zenity hyprctl; do
  if ! command -v "$opt" >/dev/null 2>&1; then
    echo "note: optional command '$opt' not found"
  fi
done

mkdir -p "$HOME/.local/bin"
ln -sf "$ROOT/bin/lun-visualizer" "$BIN_LINK"
"$ROOT/bin/lun-visualizer" init-config

HYPR_CONF_BLOCK=$(cat <<'EOF'
# >>> lun-visualizer
bind = SUPER ALT, V, exec, ~/.local/bin/lun-visualizer toggle
bind = SUPER ALT, W, exec, ~/.local/bin/lun-visualizer wallpaper toggle
bind = SUPER SHIFT ALT, W, exec, ~/.local/bin/lun-visualizer pick
bind = SUPER ALT, N, exec, ~/.local/bin/lun-visualizer next
bind = SUPER ALT, G, exec, ~/.local/bin/lun-visualizer flare-next
bind = SUPER ALT, O, exec, ~/.local/bin/lun-visualizer orb-next
bind = SUPER ALT, P, exec, ~/.local/bin/lun-visualizer particles-next
bind = SUPER ALT, C, exec, ~/.local/bin/lun-visualizer chibi toggle
layerrule = noanim, lun-visualizer
# <<< lun-visualizer
EOF
)

LUA_KEYBINDS_BLOCK=$(cat <<'EOF'
-- >>> lun-visualizer
hl.bind("SUPER + ALT + V", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer toggle"),
    { description = "Visualizer: toggle" })
hl.bind("SUPER + ALT + W", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer wallpaper toggle"),
    { description = "Visualizer: toggle system/custom wallpaper" })
hl.bind("SUPER + SHIFT + ALT + W", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer pick"),
    { description = "Visualizer: pick custom image" })
hl.bind("SUPER + ALT + N", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer next"),
    { description = "Visualizer: next custom image" })
hl.bind("SUPER + ALT + G", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer flare-next"),
    { description = "Visualizer: next flare" })
hl.bind("SUPER + ALT + O", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer orb-next"),
    { description = "Visualizer: next orb" })
hl.bind("SUPER + ALT + P", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer particles-next"),
    { description = "Visualizer: next particles" })
hl.bind("SUPER + ALT + C", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer chibi toggle"),
    { description = "Visualizer: toggle chibi follower" })
-- <<< lun-visualizer
EOF
)

LUA_RULES_BLOCK=$(cat <<'EOF'
-- >>> lun-visualizer
hl.layer_rule({ match = { namespace = "lun-visualizer" }, order = -1 })
-- <<< lun-visualizer
EOF
)

if [[ "$MODE" == "auto" ]]; then
  if [[ -f "$HYPR_CUSTOM/keybinds.lua" ]]; then
    MODE="hypr-lua"
  else
    MODE="print-hypr-conf"
  fi
fi

case "$MODE" in
  hypr-conf)
    upsert_block "$HYPR_CONF" "# >>> lun-visualizer" "# <<< lun-visualizer" "$HYPR_CONF_BLOCK"
    echo "updated $HYPR_CONF"
    ;;
  hypr-lua)
    upsert_block "$HYPR_CUSTOM/keybinds.lua" "-- >>> lun-visualizer" "-- <<< lun-visualizer" "$LUA_KEYBINDS_BLOCK"
    upsert_block "$HYPR_CUSTOM/rules.lua" "-- >>> lun-visualizer" "-- <<< lun-visualizer" "$LUA_RULES_BLOCK"
    echo "updated $HYPR_CUSTOM/keybinds.lua and $HYPR_CUSTOM/rules.lua"
    ;;
  print-hypr-conf)
    echo "skipped automatic Hyprland edits; re-run with --hypr-conf or add this block to $HYPR_CONF:"
    echo ""
    echo "$HYPR_CONF_BLOCK"
    echo ""
    ;;
  none)
    echo "skipped Hyprland integration (--no-hypr)"
    ;;
esac

echo "installed lun-visualizer to $BIN_LINK"

#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HYPR_CUSTOM="${XDG_CONFIG_HOME:-$HOME/.config}/hypr/custom"

mkdir -p "$HOME/.local/bin"
ln -sf "$ROOT/bin/lun-visualizer" "$HOME/.local/bin/lun-visualizer"

"$ROOT/bin/lun-visualizer" init-config

upsert_block() {
  local target="$1"
  local block="$2"
  mkdir -p "$(dirname "$target")"
  touch "$target"
  python3 - "$target" "$block" <<'PY'
import re
import sys
from pathlib import Path

path = Path(sys.argv[1])
block = sys.argv[2].strip() + "\n"
text = path.read_text(encoding="utf-8")
pattern = re.compile(r"-- >>> lun-visualizer\n.*?-- <<< lun-visualizer\n?", re.DOTALL)
if pattern.search(text):
    new_text = pattern.sub(block, text, count=1)
else:
    sep = "" if (not text or text.endswith("\n\n")) else ("\n" if text.endswith("\n") else "\n\n")
    new_text = text + sep + block
path.write_text(new_text, encoding="utf-8")
PY
}

KEYBINDS_BLOCK=$(cat <<'EOF'
-- >>> lun-visualizer
hl.bind("SUPER + F9", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer toggle"),
    { description = "Visualizer: toggle" })
hl.bind("SUPER + SHIFT + F9", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer pick"),
    { description = "Visualizer: pick image" })
hl.bind("SUPER + CTRL + F9", hl.dsp.exec_cmd(HOME .. "/.local/bin/lun-visualizer next"),
    { description = "Visualizer: next image" })
-- <<< lun-visualizer
EOF
)

RULES_BLOCK=$(cat <<'EOF'
-- >>> lun-visualizer
hl.layer_rule({ match = { namespace = "lun-visualizer" }, order = -1 })
-- <<< lun-visualizer
EOF
)

upsert_block "$HYPR_CUSTOM/keybinds.lua" "$KEYBINDS_BLOCK"
upsert_block "$HYPR_CUSTOM/rules.lua" "$RULES_BLOCK"

echo "installed lun-visualizer to $HOME/.local/bin/lun-visualizer"

#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
QSB="/usr/lib/qt6/bin/qsb"

"$QSB" --glsl "100 es,120,150" --hlsl 50 --msl 12 \
  -o "$ROOT/shaders/visualizer.frag.qsb" \
  "$ROOT/shaders/visualizer.frag"

"$QSB" --glsl "100 es,120,150" --hlsl 50 --msl 12 \
  -o "$ROOT/shaders/card-foil.frag.qsb" \
  "$ROOT/shaders/card-foil.frag"

"$QSB" --glsl "100 es,120,150" --hlsl 50 --msl 12 \
  -o "$ROOT/shaders/card-back.frag.qsb" \
  "$ROOT/shaders/card-back.frag"

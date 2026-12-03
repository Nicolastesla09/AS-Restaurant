#!/usr/bin/env bash
# Optimize the raw Blender exports into public/models/ (plan 8.4, M1 step 4).
#   bash tools/gltf/optimize.sh
# Meshopt geometry compression via @gltf-transform/cli. Textures stay PNG: the palette atlas must keep exact
# swatch colours (nearest sampling) and the sign atlas is small; KTX2 tooling (toktx) is not required here.
# Scene graph, node names, empties and extras are kept as they are (no flatten/join/prune/instance), because
# the app finds everything by node name. gltf-transform validate must report no errors.
set -euo pipefail
cd "$(dirname "$0")/../.."
IN=assets/build
OUT=public/models
GT="npx --no-install gltf-transform"
mkdir -p "$OUT"
for name in env_corner restaurant props chars_base anims vehicles; do
  [ -f "$IN/$name.glb" ] || { echo "skip $name (not built)"; continue; }
  # Skinned parts share one skin: meshopt quantization normalises each part separately and breaks the shared bind data,
  # so the character kit stays in float precision (still deduped and welded).
  compress=meshopt
  [ "$name" = chars_base ] && compress=false
  $GT optimize "$IN/$name.glb" "$OUT/$name.glb" \
    --compress $compress --meshopt-level high \
    --flatten false --join false --instance false --palette false --simplify false \
    --prune false --prune-attributes false --prune-solid-textures false --sparse false \
    --texture-compress false --weld true
  $GT validate "$OUT/$name.glb" --limit 50 | sed 's/\x1b\[[0-9;]*m//g' > "$IN/$name.validate.txt" || true
  sed -n '1,4p' "$IN/$name.validate.txt"
  if ! grep -q "No errors found" "$IN/$name.validate.txt"; then
    echo "gltf-transform validate reported errors for $name (see $IN/$name.validate.txt)" >&2
    exit 1
  fi
done
# Uncompressed twins in public/models/plain/. They are only fetched when WebAssembly is blocked (a strict CSP),
# because the meshopt decoder is wasm. Same optimisation, no compression.
mkdir -p "$OUT/plain"
for name in env_corner restaurant props chars_base anims vehicles; do
  [ -f "$IN/$name.glb" ] || continue
  $GT optimize "$IN/$name.glb" "$OUT/plain/$name.glb" --compress false \
    --flatten false --join false --instance false --palette false --simplify false \
    --prune false --prune-attributes false --prune-solid-textures false --sparse false \
    --texture-compress false --weld true
done
echo "--- sizes"
ls -l "$OUT"/*.glb | awk '{printf "%8.1f KiB  %s\n", $5/1024, $9}'

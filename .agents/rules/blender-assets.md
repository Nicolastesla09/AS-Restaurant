---
trigger: glob
globs: "tools/**, assets/**, public/models/**"
---

# Asset pipeline rules

- Every change to a `.blend` must be reproducible by a committed script in `tools/blender/`. Changes made only through an interactive Blender MCP session are not accepted.
- MCP for Blender runs arbitrary Python inside Blender: use it only on files inside this repo, save before each run, never touch paths outside the repo.
- Map data: OpenStreetMap only (Overpass or Blosm in OSM mode). Commit `tools/osm/corner.osm.json`. No Google Maps or Google 3D Tiles content.
- Palette, proportions and outlines follow plan §2. Node names follow plan §8.3. Run `tools/blender/validate_names.py` before every export.
- Export with `tools/blender/export_all.py`, then `tools/gltf/optimize.sh`. `gltf-transform validate` must report no errors.
- Report triangle count, draw-call estimate and file size per `.glb` after each export, against plan §8.5 budgets.
- Add every third-party asset to `CREDITS.md` with license before committing it.
- The framed photo of Anh and Son and any likeness textures go only into the private gift build, never into `public/`.

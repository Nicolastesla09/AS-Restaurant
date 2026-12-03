---
trigger: glob
globs: "src/diorama/**, src/components/Simulator/MiniPhoenixView.tsx, src/components/Simulator/Hud/**"
---

# Rendering rules (src/diorama, Mini Phoenix UI)

- The view reads sim snapshots and events through `src/diorama/bridge.ts`. It never mutates sim state directly; it sends commands.
- No hard-coded positions. Spots, seats, stations, paths and lights come from glTF marker nodes or `public/models/paths.json` and `spots.json`. If a marker is missing, log a clear error naming it.
- Use `InstancedMesh` / `BatchedMesh` for repeated props, plants, cars. Share materials. Dispose geometries, materials and textures when a scene unloads.
- Toon look: shared toon material factory in `materials/toon.ts` with the plan §2.3 palette. Do not create ad-hoc `MeshStandardMaterial`s.
- Respect `quality.ts` tiers and `prefers-reduced-motion`. In reduced motion: no camera eases, no tilt-shift, no bobbing, no emote scaling; actors snap per sim tick.
- Every scene interaction (sign, claypot, mailbox, carnation, ticket #001, cars, guests) has a matching labeled button or list entry in the HUD.
- Bubbles and emotes are DOM overlays positioned from projected world positions; max 4 bubbles visible; every bubble is also appended to the activity log.

---
trigger: glob
globs: "src/diorama/**, src/components/Simulator/MiniPhoenixView.tsx, src/components/Simulator/Hud/**, src/components/Simulator/Roles/**, src/components/Simulator/fullscreen.ts"
---

# Rendering rules (src/diorama, Mini Phoenix UI)

- The view reads sim snapshots and events through `src/diorama/bridge.ts`. It never mutates sim state directly; it sends commands.
- No hard-coded positions. Spots, seats, stations, paths, lights, camera anchors (`SPOT_cam_*`) and waypoints (`SPOT_way_*`) come from glTF marker nodes or `public/models/paths.json` and `spots.json`. If a marker is missing, log a clear error naming it.
- Cameras: the overview is orthographic (`camera.ts`); the interior view and the role-play follow camera are perspective (`views.ts`, `followCam.ts`). Projection, picking, post-processing and overlays always use `views.activeCamera`, never a specific camera. Lights are created once at load; toggle intensity, never add or remove lights at runtime (shader recompiles).
- Use `InstancedMesh` / `BatchedMesh` for repeated props, plants, cars. Share materials. Dispose geometries, materials and textures when a scene unloads.
- Toon look: shared toon material factory in `materials/toon.ts` with the plan §2.3 palette. Do not create ad-hoc `MeshStandardMaterial`s.
- Respect `quality.ts` tiers and `prefers-reduced-motion`. In reduced motion: no camera eases or follow smoothing (cut between zone cameras), no tilt-shift, no bobbing, no emote or card scaling; actors snap per sim tick.
- Every scene interaction (sign, claypot, mailbox, carnation, ticket #001, the door, the menu board, tables, cars, guests, staff) has a matching labeled button or list entry in the HUD (characters: the **Thử vai** list).
- Characters are picked through invisible proxy meshes with BVH (`actors/pickProxies.ts`), never by raycasting skinned meshes.
- Bubbles, emotes and name · role labels are DOM overlays positioned from projected world positions; max 4 bubbles visible; full labels capped per tier (Low 8, Medium 12, High 16, plus the played and focused character), overlaps collapse to dots; every bubble is also appended to the activity log.
- Full screen: the whole Mini Phoenix root goes full screen (never only the canvas); modals and the `aria-live` log stay inside it (no portals to `document.body`); a refused Fullscreen API falls back to the CSS fill mode.

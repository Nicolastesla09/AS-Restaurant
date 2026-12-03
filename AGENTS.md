# AS restaurant — rules for coding agents

You are working on **AS restaurant**, a private interactive gift for Anh plus a pickup-ordering app. The current goal is **Mini Phoenix**: a cozy, stylized 3D diorama of one Phoenix, AZ street corner where Anh cooks and Son works the drive-thru window.

## Read first
1. `spec/as_restaurant_v4_full_plan.md` — the full plan. It wins over v3 for the scene, art, characters, traffic and pipeline.
2. `spec/as_restaurant_v2_addendum.md` — still governs privacy, accessibility, live ordering, allergies, prep sheet, weather.
3. `spec/tasks/README.md` — milestone order. Work on **one task file at a time**, in order, unless told otherwise.

## How to work
- Before coding, restate the task's Definition of Done and list the files you will touch.
- Small commits, one per step, message format: `M<n>: <what changed>`.
- After each step: `npm run lint`, `npm run build`, `npm test`. Do not move on with failures.
- If the plan is unclear or two specs conflict, stop and ask Son. Do not guess on art direction, story or privacy.
- End each task with a short report: what was done, DoD checklist with pass/fail, budgets measured, open questions.

## Hard rules
- **Privacy:** the personal letter must never be in a committed file, public bundle, log, screenshot or test fixture. Load it only in the private gift build (see `spec/tasks/M0.md`).
- **Maps:** never use Google Maps, Google 3D Tiles or Street View content as geometry, texture, tracing or position source. Use OpenStreetMap (credit "© OpenStreetMap contributors"). Blosm only in OSM mode.
- **Art:** never copy, trace, recolor or import art, UI, sound or text from Hotpot Story or any other game. Match the feeling only.
- **Licenses:** every third-party asset gets a line in `CREDITS.md` (name, author, URL, license) before it is committed. CC0 or MIT/BSD/Apache preferred.
- **Simulation (`src/sim/`):** pure TypeScript. No DOM, no three, no React, no `Math.random`, no `Date.now`/`performance.now`. All randomness from the seeded RNG. Same seed + inputs ⇒ identical event log.
- **Rendering (`src/diorama/`):** never hard-code scene coordinates. Read positions from glTF marker nodes (`SPOT_`, `SEAT_`, `PATH_`, `LIGHT_`) or `public/models/paths.json` / `spots.json`. Visual randomness uses its own RNG and never feeds back into the sim.
- **Do not touch** kiosk, kitchen queue, order service, prep calculator or weather service unless the task says so. Rehearsal and story never change live order state.
- **Accessibility:** every tappable thing in the scene also has a labeled button. Works with sound off. Reduced motion replaces continuous animation with discrete steps. Every bubble and event is mirrored in the `aria-live` activity log.
- **Language:** UI defaults to Vietnamese with an English toggle. Test diacritics with "Cơm niêu cháy giòn · Đơn đầu tiên · Ngon quá!".
- **Performance budgets** (gift build, mid-range phone, low tier): ≥ 30 fps with 30 guests + 12 cars; ≤ 150 draw calls; ≤ 6 MB before first interactive frame.

## Stack (already installed)
React 19, three.js 0.187, Vite, TypeScript, Tailwind, lucide-react, oxlint. Tests use `node:test`. New dependencies allowed by the plan: `postprocessing`, `n8ao`, `recast-navigation`, `@recast-navigation/three`, `suncalc`, `three-mesh-bvh`, `@playwright/test`, `@gltf-transform/cli`. Ask before adding anything else.

## Naming
- Existing dish IDs from `src/data/menuData.ts` are the only dish IDs.
- glTF node prefixes: `SM_` static, `SK_` skinned, `COL_` collision, `NAV_` navmesh source, `SPOT_` interaction point, `SEAT_T<table>_<seat>`, `PATH_` curve, `LIGHT_` night light. Animation clip names match plan §4.2 / §4.4 exactly.

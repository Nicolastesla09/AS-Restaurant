# AS restaurant — rules for coding agents

You are working on **AS restaurant**, a private interactive gift for Loan Anh (called "Anh" in older specs) plus a pickup-ordering app. The current goal is **Mini Phoenix**: a cozy, stylized 3D diorama of one Phoenix, AZ street corner where Loan Anh and Sơn, a married couple, take turns in the kitchen and at the front, guests eat in a small dining room, on the patio or come through the drive-thru, and the player can try any role, guided by a short story, on a desktop or in a landscape phone mode.

## Read first
1. `spec/as_restaurant_v6_story_plan.md` — story guidance and hints, tap to move, the bánh mì bench, the game menu and drinks, Loan Anh & Sơn moments, Sơn's curly hair, phone mode. **It wins over v5 wherever they conflict.**
2. `spec/as_restaurant_v5_roles_plan.md` — staff rotation, the dining room, full screen, role play, legacy removal. It wins over v4.
3. `spec/as_restaurant_v4_full_plan.md` — the full plan for everything v5 and v6 do not change (art bible, pipeline, budgets). It wins over v3.
4. `spec/as_restaurant_v2_addendum.md` — still governs privacy, accessibility, live ordering, allergies, prep sheet, weather.
5. `spec/tasks/README.md` — milestone order. Work on **one task file at a time**, in order, unless told otherwise.

## How to work
- Before coding, restate the task's Definition of Done and list the files you will touch.
- Small commits, one per step, message format: `M<n>: <what changed>`.
- After each step: `npm run lint`, `npm run build`, `npm test`. Do not move on with failures.
- If the plan is unclear or two specs conflict, stop and ask Son. Do not guess on art direction, story or privacy.
- End each task with a short report: what was done, DoD checklist with pass/fail, budgets measured, open questions.

## Hard rules
- **Privacy:** the personal letter must never be in a committed file, public bundle, log, screenshot or test fixture. Load it only in the private gift build (see `spec/tasks/M0.md`). Never open, copy or quote `src/config/giftLetter.ts`. Git LFS stays empty for public assets.
- **Maps:** never use Google Maps, Google 3D Tiles or Street View content as geometry, texture, tracing or position source. Use OpenStreetMap (credit "© OpenStreetMap contributors"). Blosm only in OSM mode.
- **Art:** never copy, trace, recolor or import art, UI, sound or text from Hotpot Story or any other game. Match the feeling only.
- **Licenses:** every third-party asset gets a line in `CREDITS.md` (name, author, URL, license) before it is committed. CC0 or MIT/BSD/Apache preferred.
- **Simulation (`src/sim/`):** pure TypeScript. No DOM, no three, no React, no `Math.random`, no `Date.now`/`performance.now`. All randomness from the seeded RNG. Player actions are `SimCommand`s applied at a game tick and recorded in the command log (including tap to move, bánh mì layers and couple replies). Same seed + inputs + command log ⇒ identical event log. `tests/sim/fixtures/default-log.sha256` changes only in M18's regeneration step and `story-log.sha256` only when M21 adds it; any other change means stop and ask.
- **Rendering (`src/diorama/`):** never hard-code scene coordinates. Read positions from glTF marker nodes (`SPOT_`, `SEAT_`, `PATH_`, `LIGHT_`) or `public/models/paths.json` / `spots.json`; that includes camera anchors (`SPOT_cam_*`) and walking waypoints (`SPOT_way_*`). Visual randomness uses its own RNG and never feeds back into the sim. There is one scene (Mini Phoenix); the legacy scene and the `?scene=` switch are gone.
- **Do not touch** kiosk, kitchen queue, order service, prep calculator or weather service unless the task says so. Rehearsal and story never change live order state.
- **Accessibility:** every tappable thing in the scene (including characters for role play, and tap-to-move destinations through the **Đi tới…** list) also has a labeled button or list entry. Works with sound off. Reduced motion replaces continuous animation with discrete steps (camera moves become cuts). Every bubble, event and player action is mirrored in the `aria-live` activity log. Full screen must fall back to the CSS fill mode when the Fullscreen API is refused; phone mode falls back to a rotate prompt or the CSS-rotated layout when orientation lock is missing.
- **Language:** UI defaults to Vietnamese with an English toggle. Test diacritics with "Cơm niêu cháy giòn · Đơn đầu tiên · Ngon quá!".
- **Names:** display names come only from `src/content/staff.json` ("Loan Anh", "Sơn") and role names from `src/content/roles.json`. Staff ids `anh` / `son` are code keys and are never shown (they may appear as `speaker` keys in `couple.json`). Labels over heads: the name alone outside role play, the role alone for everyone else while playing (v5 §8.3).
- **Performance budgets** (gift build, mid-range phone, low tier): ≥ 30 fps with 30 guests + 12 cars; ≤ 150 draw calls; ≤ 6 MB before first interactive frame. v6 additions per tier are in v6 §12 (new props merged or instanced; Battery saver adds nothing).

## Stack (already installed)
React 19, three.js 0.187, Vite, TypeScript, Tailwind, lucide-react, oxlint. Tests use `node:test`. New dependencies allowed by the plan: `postprocessing`, `n8ao`, `recast-navigation`, `@recast-navigation/three`, `suncalc`, `three-mesh-bvh`, `@playwright/test`, `@gltf-transform/cli`. Ask before adding anything else.

## Naming
- Dish IDs come from `src/data/menuData.ts` (the real menu) or `src/content/menu.json` (game-only items, ids start with `g-`). Never add game-only items to `menuData.ts`: the kiosk reads it.
- Staff ids stay `anh` and `son`; posts are `kitchen` and `front`; roles are `owner`, `cashier`, `cook`, `guest_walk`, `guest_car`. Stations add `oven`, `soup`, `fryer`, `bar` (v6 §2.4); walk zones are `kitchen`, `front`, `floor`, `patio`, `street`.
- glTF node prefixes: `SM_` static, `SK_` skinned, `COL_` collision, `NAV_` navmesh source, `SPOT_` interaction point, `SEAT_T<table>_<seat>`, `PATH_` curve, `LIGHT_` night light. Animation clip names match plan §4.2 / §4.4 exactly. Marker extras exported to `spots.json`: `hint`, `area` (`indoor`/`patio`), `links`, `pitch`, `fov`, `pivot`, and (v6) `zone` on waypoints and station spots (`kitchen`/`front`/`floor`/`patio`/`street`); mesh extras `zone` (`far`/`near`/`building`).

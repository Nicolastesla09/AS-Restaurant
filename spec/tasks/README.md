# Mini Phoenix — task files

Work through these in order. Each file is self-contained: goal, inputs, steps, files, Definition of Done (DoD) and what to report. Read `AGENTS.md`, `spec/as_restaurant_v6_story_plan.md` (wins over v5), `spec/as_restaurant_v5_roles_plan.md` (wins over v4) and `spec/as_restaurant_v4_full_plan.md` first.

| File | Milestone | Agent | Depends on |
| --- | --- | --- | --- |
| [M0.md](M0.md) | Repo hygiene & skeleton | Integrator | — |
| [M1.md](M1.md) | Corner blockout (OSM → Blender → glTF → app) | Blender + Render | M0 |
| [M2.md](M2.md) | Simulation core | Sim | M0 |
| [M3.md](M3.md) | Actors in the blockout | Render | M1, M2 |
| [M4.md](M4.md) | Art pass 1: environment | Blender | M1 |
| [M5.md](M5.md) | Art pass 2: characters & vehicles | Blender / artist | M1 |
| [M6.md](M6.md) | Feedback & story | Render + UI | M3 |
| [M7.md](M7.md) | Rehearsal UI | UI + Sim | M2, M3 |
| [M8.md](M8.md) | Polish, accessibility, performance | All | M4–M7 |
| [M9.md](M9.md) | Remove the legacy scene | Integrator | M8 |
| [M10.md](M10.md) | Full-screen simulator (and HUD split) | UI | M9 |
| [M11.md](M11.md) | Loan Anh and Son take turns: posts, rotation, names, staff labels | Sim + UI + Render | M9 |
| [M12.md](M12.md) | The dining room: layout, art, markers, interior view | Blender + Render | M11 |
| [M13.md](M13.md) | Dine-in lifecycle: queue, order, seat, serve, check, leave | Sim + Render | M12 |
| [M14.md](M14.md) | Role play I: command log, control, picking, labels, dialog, follow camera, cook and cashier | Sim + Render + UI | M13 (M10) |
| [M15.md](M15.md) | Role play II: owner, walk-in guest, car guest; acceptance, performance, docs | Sim + UI + QA | M14 |
| [M16.md](M16.md) | Phone mode: chooser, landscape (fullscreen + orientation lock), rotate prompt and CSS rotation, minimal HUD | UI + Render | v5 done |
| [M17.md](M17.md) | Art and content groundwork: Sơn's curly hair, oven/soup/fryer/bar, markers with zones, clips, hand props, `menu.json`, menu board v6 | Blender + Content | M16 (or in parallel) |
| [M18.md](M18.md) | Sim menu v6: recipes and stations, bánh mì preferences, drink add-ons, ID check, reactions; **the one golden regeneration** | Sim + UI | M17 |
| [M19.md](M19.md) | The player's bánh mì bench, cashier order entry with options, ID check, drinks tab | Sim + UI + Render | M18 |
| [M20.md](M20.md) | Story guidance, hints and tap to move | UI + Sim + Render | M19 |
| [M21.md](M21.md) | Loan Anh & Sơn moments; second golden (story shop) | Sim + Render + UI | M20 |
| [M22.md](M22.md) | v6 acceptance, performance and docs | QA + All | M21 |
| [M23.md](M23.md) | v6.1 weather in the sim and the HUD: seven states, live Phoenix weather with offline fallback, demand and seating effects, hot drinks, cooler restock, chip and panel; **third golden** (`weather-log.sha256`) | Sim + UI | M22 |
| [M24.md](M24.md) | v6.1 weather looks and sound: tiered rain, wet roads, puddles, fog, lightning policy, dust, clouds, heat, umbrellas, kitchen and road changes, synthesised audio | Render + Blender + UI | M23 |
| [M25.md](M25.md) | v6.1 the city: east block (jewelry, generic phone store, cinema), west block (pub with patio), store life, cards, city camera preset | Blender + Render + UI | M24 |
| [M26.md](M26.md) | v6.1 the Phoenix airport: backdrop, planes, departures board, "Về Việt Nam" / "Bay đi Sydney" moment (UI only) | Blender + Render + UI | M25 |
| [M27.md](M27.md) | v6.1 acceptance, performance and docs (A56-A72) | QA + All | M26 |

M1 and M2 can run in parallel. M4 and M5 can start as soon as M1 fixes the layout and marker names, and they can run alongside M3.

M0–M8 are done (`main` at `6b30259`). The v5 milestones land one at a time with green CI after each. M10 and M11 only depend on M9 and may run in either order; everything after M11 is sequential. Each v5 task names its plan sections as "v5 §n".

M9–M15 and the perf pass are done (`main` at `13306e6`). The v6 milestones (M16–M22) also land one at a time, each leaving the app shippable. M16 (UI only) and M17 (assets and content only) touch different files and may run in parallel; M18 onwards is sequential. Each v6 task names its plan sections as "v6 §n". **Golden log rule (v6 §5.9):** `tests/sim/fixtures/default-log.sha256` changes only in M18's regeneration step; `story-log.sha256` is added in M21; any other change to either file means stop and ask Son.

The v6.1 milestones (M23-M27, `spec/as_restaurant_v6_1_weather_city_addendum.md`, which wins over v6 where they conflict) follow M22 in order. **Golden log rule (v6.1 §4.9):** `default-log.sha256` and `story-log.sha256` do not change in any v6.1 milestone; `weather-log.sha256` is added once, in M23, in its own commit. Perf is a hard budget in every v6.1 milestone: tiered effects, merged geometry, draw calls reported before and after.

## Prompt template for the coding agent

```
Read AGENTS.md, spec/as_restaurant_v6_story_plan.md, spec/as_restaurant_v5_roles_plan.md, spec/as_restaurant_v4_full_plan.md and spec/tasks/M<n>.md.
Where they disagree, v6 wins over v5, and v5 over v4.
Do task M<n> only. Before coding, restate its DoD and list the files you will touch.
Commit after each step as "M<n>: ...". Run lint, build and tests after each step.
Stop and ask if anything in the task conflicts with the plan or needs a decision from Son.
Finish with the report described at the end of the task file.
```

## Decisions still open
- v4 §14: corner coordinates, hero art route (artist vs AI-assisted), reference photos, menu for the gift, dialogue review, music, gift hosting and letter delivery.
- v5 §15: Loan Anh's owner mark (placeholder: key icon) and who cooks first when the shop opens (placeholder: Loan Anh).
- v6 §17.2: menu items and placeholder prices (game only), beer/wine names (placeholder: real names as text, dine-in only), what goes into bánh mì đặc biệt and the word "big bread", review of the Loan Anh & Sơn lines and the closing side hug, how curly Sơn's hair is (placeholder: short, dense, black), the phone chooser and the CSS rotation fallback, whether story chapters stay generic (placeholder: yes).

Tasks that need one of these say so and use the listed placeholder until Son decides. v5 §15 and v6 §17.1 also list the decisions already taken in the plans (Son may override them in review; they do not block work).

## v6.1 status

M23 (weather sim and HUD), M24 (looks and sound), M25 (the city), M26 (the airport) are built; M27 closes with the measured draw calls and one full Playwright run. Deviations from the task files (procedural city and airport instead of Blender, no umbrellas or kitchen/road variants, no city walkers) are listed in the final report and in M27's notes below.

Open answers from v6.1 section 14.2 (Son): the shipped texts of the fly moments, the flight schedule, the store names and the film titles are placeholders in `src/content/city.json` and can be edited freely.

# AS restaurant | v4 full build plan — Mini Phoenix

**Audience:** the AI coding agents (and any human artist) who will build this.
**Read with:** `as_restaurant_spec.md`, `as_restaurant_v2_addendum.md`, `as_restaurant_v3_addendum.md`.
**Precedence:** this file replaces the v3 sections on scene, art, characters, traffic and pipeline. v2 still governs privacy (the letter), accessibility, live ordering, allergies, prep sheet and weather data. Where v2 and this file disagree on the gift scene, this file wins.
**Status of the v3 HTML prototype:** throwaway. Do not extend it. It used primitive boxes, had no art direction and no real simulation architecture.
**This repository already has a working app** (React 19, three.js 0.187, Vite, kiosk, kitchen queue, prep advisor, a seeded rehearsal engine, and a procedural three.js diorama). The new Mini Phoenix scene is built **inside this app**, next to the existing procedural diorama, which stays available as the legacy scene until the new one passes review. §9.2 maps every existing file to its role. Step-by-step tasks are in `spec/tasks/`.

---

## 0. Why the prototype felt thin, and what fixes it

The cozy management games this project is inspired by (Hotpot Story is the reference for *feel*) look alive because of five things, not because of the engine:

1. **Density.** Every surface carries props: menus taped to walls, crates, plants, signs, cups, napkin holders, a cat. The prototype had empty planes.
2. **Character appeal.** Chibi proportions, readable silhouettes, faces that change expression, constant small motions (blink, sway, steam, emotes).
3. **Feedback loops.** Every action produces a visible reaction: a bubble, a heart, a coin pop, a bell, a "Ngon quá!".
4. **Light and color.** A tight warm palette, soft shadows, ambient occlusion, glow at night.
5. **Rhythm.** Guests arrive, wait, react, eat, leave. The scene is never static, but it is never chaotic either.

This plan specifies all five. Engine code alone will not reach the target. **Hero art (Anh, Son, the restaurant building, the dishes) is the single biggest quality lever** and is planned as its own workstream (§4, §5).

**Do not copy, trace, recolor, or import any art, UI, sound or text from Hotpot Story or any other game.** Match the feeling only.

---

## 1. Product summary

A private, interactive 3D diorama gift for Anh. A stylized miniature of one real Phoenix, AZ street corner, with Anh's restaurant (AS restaurant, "Sonoran Saigon" art) on it. Anh cooks; Son works the window and expo beside her. Guests of many backgrounds walk up, sit on the patio, or come through a busy drive-thru lane. They speak Vietnamese, English or both, react to the food, and compliment the cook.

Three modes share one scene:

| Mode | Purpose | Affects live shop? |
| --- | --- | --- |
| **Gift / Story** | Opening moment, first order, the letter, free play | No |
| **Rehearsal** | Lunch-rush simulator with editable inputs and a report (v2 + v3 rules) | No, separate session |
| **Ambient** | Leave it running: day/night cycle, gentle traffic, guests | No |

The live pickup ordering release (v2) is a separate app and is **out of scope** for this plan.

---

## 2. Art direction bible

### 2.1 Look in one sentence
A warm, hand-crafted toy diorama of a Phoenix street corner at golden hour, with chibi characters, soft toon shading and dense, lovable clutter.

### 2.2 Rendering style
- **Shading:** toon / cel. `MeshToonMaterial` with a 3-step gradient map, or a custom shader with the same banding. No PBR shininess except glass and metal accents.
- **Outlines:** inverted-hull outlines authored in Blender (Solidify modifier, flipped normals, back-face-only dark material). Width 1–2 cm at miniature scale. Characters and hero props only; not on buildings in the background.
- **Texturing:** color-atlas technique (each mesh UV-mapped onto swatches of one small palette texture). Hand-painted detail textures only on hero assets (signs, menu boards, faces, food).
- **Shadows:** one directional sun with soft PCF shadows, tight shadow camera around the playable area.
- **Ambient occlusion:** baked AO in vertex colors or a lightmap for static geometry, plus screen-space AO (N8AO) on medium/high tiers.
- **Miniature feel:** tilt-shift blur on top and bottom of the frame (high tier only, off in reduced motion), slightly saturated colors, chunky bevels on every edge.

### 2.3 Palette (sRGB hex)

| Name | Hex | Use |
| --- | --- | --- |
| Adobe | `#E9C79A` | Ground, sidewalks |
| Terracotta | `#C8643B` | Roof tiles, planters |
| Saigon red | `#B23A1A` | Awning, signage, Anh's apron |
| Jade | `#3E8A6E` | Restaurant trim, shutters |
| Saguaro | `#5C8F4A` | Cacti, foliage |
| Sky dusk | `#F4A261` → `#6D4C7D` | Sky gradient at sunset |
| Night ink | `#2B2440` | Night shadows, outlines |
| Lantern | `#FFD27A` | Lights, glow |
| Cream | `#FFF4DE` | Paper, menus, bubbles |

Every new asset uses these swatches or tints of them. Reject assets that introduce new saturated hues.

### 2.4 Proportions and scale
- World unit = 1 m at "real" scale; the whole diorama is shown at miniature scale via camera only.
- Characters: **2.5 heads tall**, total height 1.2 m in world units, head 0.48 m. Big hands, short legs, no fingers (mitten hands).
- Buildings: real footprints, but heights compressed to **60%** and doors/windows enlarged 1.3× so characters read against them.
- Props: enlarged **1.5×** relative to characters (cups, bowls, claypots) so food is readable from the camera.

### 2.5 Motion language
- Everything idles: characters breathe and blink, steam rises, palms sway, string lights flicker slightly at night.
- Actions use anticipation and squash/stretch (lid lift: tiny crouch, pop, overshoot).
- Feedback pops: emote icons scale 0 → 1.2 → 1.0 in 250 ms.
- Reduced motion: all of the above replaced with discrete state changes (see §10).

### 2.6 Camera
- Orthographic, pitch 50° down, yaw 0° (front-facing diorama, like looking into a dollhouse), with an optional 35° yaw preset.
- Pinch/scroll zoom between 0.7× and 2.5×; drag to pan, clamped to the diorama bounds.
- Labeled buttons: **Phóng to**, **Thu nhỏ**, **Về giữa**, **Theo dõi bếp** (frames the kitchen), **Theo dõi làn xe** (frames the lane).

---

## 3. The corner: layout and Phoenix data

### 3.1 Choosing the corner
Son picks one real Phoenix intersection. Store it in `content/scene.config.json`:

```json
{ "lat": 33.4484, "lon": -112.0740, "radius_m": 120, "rotation_deg": 0, "name": "placeholder" }
```
The coordinates above are a downtown placeholder. Replace them.

### 3.2 Map data rules
- **Allowed:** OpenStreetMap via Overpass (ODbL; show "© OpenStreetMap contributors" in Credits). City of Phoenix open data or Overture Maps buildings as a cross-check.
- **Not allowed:** Google Maps content of any kind as a source for geometry, textures, tracing or positions. Google's Map Tiles policy forbids building 3D or terrain models from its content and forbids tracing satellite imagery. Son may *look* at Google Maps to pick the corner; nothing from it enters the repo.
- **Blosm** (Blender add-on) is allowed **only in its OpenStreetMap import mode.** Do not use its Google 3D cities import mode.
- Commit the fetched `corner.osm.json` so builds are reproducible without network access.

### 3.3 Stylizing real data
Real data provides the **layout**; art provides the **look**.
1. Keep: street centerlines and widths, corner angle, building footprints and relative massing, positions of bus or light-rail stops, sidewalk edges.
2. Simplify footprints (Douglas-Peucker, 0.5 m tolerance), square near-right angles, merge slivers.
3. Replace each OSM building with a **stylized kit building** of matching footprint: stucco walls, flat roofs with parapets, AC units, shade awnings. Do not invent real business names or logos; neighbors get generic fictional shops (e.g., "Laundromat", "Boba", "Tire & Lube").
4. Beyond the radius: low-detail silhouettes, then a painted backdrop card with a generic desert mountain ridge and sky.

### 3.4 Lot plan (in front of the restaurant; real corner may rotate or mirror this)

```
                 N
   ┌──────────────────────────────────────────────┐
   │  backdrop ridge / low silhouettes             │
   │ ┌────────┐  ┌──────── LANE (exit west) ◄────┐ │
   │ │Neighbor│  │ ┌───────────────────────┐     │ │
 S │ │ shop A │  │ │   AS restaurant       │  ▲  │ │
 I │ └────────┘  │ │  kitchen │ window ◄───┼──┘  │ │
 D │             │ │  counter │ (pickup)   │ menu │ │
 E │  parking    │ └──────────┴────────────┘ board│ │
   │  6 stalls   │   PATIO (6 tables, shade sail, │ │
 S │             │   misters, string lights)   ▲  │ │
 T │  ┌──────┐   │   walk-up counter           │  │ │
   │  │light │   └─────────────────────────────┼──┘ │
   │  │ rail │     sidewalk  · mailbox · bench │    │
   │  └─stop─┘     ═══════ MAIN STREET ════════ entry│
   └──────────────────────────────────────────────┘
```

- **Drive-thru lane:** entry from main street at the east → north along the east wall → **menu board / order point** → **pickup window** at the north-east corner → behind the building → exit to the side street. Capacity 6 cars queued plus 1 at the window.
- **Patio:** 6 tables (2-tops and 4-tops), shade sail, misting line (visible spray on hot days), string lights, potted bougainvillea, menu chalkboard.
- **Walk-up counter:** at the front, with a bell and a ticket rail.
- **Wooden mailbox + one pink carnation:** beside the front path (v2 rule). The letter is never in the public build.
- **Parking:** 6 stalls for dine-in guests who drive.
- **Street furniture:** bus/light-rail stop with a bench, traffic light at the corner, crosswalks, fire hydrant, newspaper box, bike rack.
- **Desert planting:** saguaro, palo verde, ocotillo, prickly pear, palms, decomposed-granite gravel beds.
- **Small life:** a family of Gambel's quail that crosses occasionally; a sleeping cat on the patio wall; pigeons at the stop.

### 3.5 The restaurant building (hero asset)
- Stucco walls in Adobe, Saigon-red striped awning, jade shutters and trim, a hand-painted sign "AS restaurant" with the Sonoran Saigon artwork, a flip sign **Đóng cửa / Mở cửa**, a neon "OPEN" in the window that lights at dusk.
- **Cutaway roof:** the roof and front wall fade to 15% opacity when the camera is close (dollhouse view) so the kitchen is visible. This is how the kitchen stays readable from outside.
- **Kitchen stations (left to right):** 2 claypot burners (cơm niêu), charcoal grill (thịt nướng), bánh mì board with bread basket and pickled veg jars, gỏi cuốn station with rice paper and herb bins, drink station (phin coffee drips, ice bin, cups), pack station (bags, napkins, sauce cups), pickup window shelf.
- **Clutter checklist** (minimum): wall menu with dish illustrations, calendar, lucky cat, small altar shelf with fruit, hanging ladles, chopstick cans, fish-sauce and sriracha-style bottles (generic labels), herb pots, fan, radio, stacked bowls, tip jar, a framed photo of Anh and Son (gift build only).

---

## 4. Characters

### 4.1 Hero characters

| | Anh | Son |
| --- | --- | --- |
| Role | Cook: claypot, grill, rolls, assembly | Window and expo: orders, packing, hand-off, payment, running plates to the patio, bussing |
| Look | From Son's reference photos, stylized (not photoreal). Saigon-red apron, hair tied, headscarf option | From his reference photos, stylized. Jade or navy apron, rolled sleeves |
| Personality in motion | Quick, precise, proud when serving | Calm, steady, reserved; small nod instead of big gestures; warm with guests |
| Signature moment | Lifts the claypot lid with a burst of steam and a crackle | Rings the bell and hands the bag through the window with a slight bow |

Likenesses of Anh and Son appear **only in the gift build**.

### 4.2 Animation list (shared skeleton for heroes)
`idle`, `idle_breathe_blink` (additive), `walk`, `walk_carry_tray`, `stir`, `lift_lid`, `flip_grill`, `chop`, `roll_spring_roll`, `assemble_banh_mi`, `pour_coffee`, `pack_bag`, `hand_off`, `ring_bell`, `take_payment`, `wave`, `bow`, `nod`, `cheer`, `wipe_table`, `wipe_brow` (heat), `check_phone` (BRB), `high_five` (Anh + Son, plays after a perfect rush).

### 4.3 Faces
Face = a separate quad or material slot driven by a small face atlas (eyes × mouth). States: neutral, smile, big smile, focus, surprised, tired, blink (auto every 3–6 s). Swapping UV offsets is cheap and gives most of the charm.

### 4.4 Guests
Twelve archetypes, each with 2–3 color variants. Diversity comes from skin tones, ages, body shapes, outfits and languages. **No caricatured accents, stereotyped behaviors or costumes.**

| Archetype | Typical channel | Language mix |
| --- | --- | --- |
| Vietnamese-American family (parents + kid) | Patio | vi / mix |
| Grandparents | Patio | vi |
| Nurse in scrubs after a shift | Walk-up | en |
| Construction worker in hi-vis | Drive-thru (pickup truck) | en |
| Two college students | Patio | en / mix |
| Office worker on lunch break | Drive-thru (sedan) | en |
| Tourist couple with sun hats | Patio | en |
| Delivery driver | Walk-up (van parked) | en |
| Cyclist | Walk-up | en |
| Retired neighbor with a small dog | Patio | en |
| Vietnamese student studying abroad | Walk-up | vi |
| Food vlogger with a phone on a stick | Patio | mix |

Guest animations: `walk`, `idle_wait`, `check_phone`, `sit`, `eat_chopsticks`, `eat_hand` (bánh mì), `drink`, `talk`, `laugh`, `wave`, `leave_happy`, `leave_annoyed`, `drive_idle` (head bob in car).

### 4.5 Bubbles, emotes and compliments
- **Order bubble:** dish icon + short line in the guest's language.
- **Wait emotes:** music note (content) → clock (waiting) → sweat drop (getting impatient) → puff (annoyed). Driven by a patience meter.
- **Reaction emotes after eating:** heart, star eyes, thumbs up; or a neutral dot.
- **Compliments to Anh:** the reason this project exists. When a guest finishes with high satisfaction, they may say a compliment line (Vietnamese, English or mixed) aimed at the cook. Examples: "Cơm niêu cháy giòn ngon quá chị ơi!", "Best banh mi in Phoenix, no joke.", "Chị nấu ngon quá, mai em quay lại!". Anh reacts with `bow` and a smile face. Compliments are tallied in a small **Lời khen** journal Anh can read.
- All lines live in `content/dialogue.json` with `id`, `lang`, `text`, `trigger`. **Son and Anh can rewrite every line.** Ship with ~60 lines, minimum 20 compliments.
- Max 4 bubbles visible at once; every bubble is mirrored into the accessible log.

### 4.6 Character asset strategy
Charm is the goal, so the plan is:
1. **Placeholders (week 1):** CC0 rigged low-poly humans (Quaternius, KayKit) so code can proceed.
2. **Base mesh + rig:** one custom chibi base (Blender, Rigify or a simple custom rig), shared by all humans so animations retarget.
3. **Heroes:** Anh and Son modeled on the base with custom hair, faces and clothing. **Recommended: commission a stylized character artist for these two**, or generate concept art and then model by hand. AI image-to-3D tools may be used for blockouts only; check each tool's output license and expect to retopologize.
4. **Guests:** base mesh + interchangeable hair, tops, bottoms, accessories + palette swaps → many variants from few meshes.
5. **Animations:** keyframed in Blender on the shared rig. Mixamo-style libraries are acceptable only if their license allows use in this project; check before importing.

---

## 5. Vehicles and traffic

### 5.1 Vehicle set
Phoenix mix: pickup trucks (lots), SUVs, sedans, compact, minivan, delivery van, a taxi-style car with no real brand, a motorbike. Start from a CC0 kit (Kenney Car Kit, KayKit City Builder Bits), then restyle to the palette, add chunky bevels and outlines. Each vehicle: body, 4 wheels (separate nodes for spin), headlights/taillights as emissive meshes, a driver seat anchor.

### 5.2 Drive-thru behavior
- Paths are **Blender curves** exported as point lists (see §8.4). Cars follow the curve by arc length.
- States: `approach → enter_lane → queue → order_point → creep → window → pay_and_handoff → exit → despawn`.
- Spacing: keep 1.2 car lengths; brake and accelerate with easing; brake lights on when stopped.
- At the order point: driver window opens, order bubble, Son's voice bubble "Chào anh/chị, dùng gì ạ?" or "Hi! What can I get you?" matching the guest language.
- At the window: Son `hand_off` animation, bag appears in the car, driver waves.
- **Lane full:** arriving car passes by on the street; counts as a balked sale (v3 rule).
- **Long wait:** patience emotes above the car; a car may leave the queue only if it is the last in line (realistic).

### 5.3 Ambient traffic
- Separate, decorative system: cars on both streets, a traffic light cycle (green 20 s, yellow 3 s, red 23 s, scaled), the occasional light-rail tram or bus stopping at the stop.
- Ambient traffic never creates tickets and never changes the simulation.
- Cap: 12 visible ambient vehicles (instanced).

### 5.4 Pedestrians
- A navmesh over sidewalk, patio, crosswalks and parking (recast-navigation-js, crowd simulation) for guests and passers-by.
- Passers-by (no order) walk by, glance at the menu board, occasionally become a guest.

---

## 6. Simulation design

### 6.1 Principles
- **Simulation is pure TypeScript** in `src/sim/`, with no three.js, React or DOM imports. It runs in Node for tests and in a Web Worker in the app.
- **Deterministic:** fixed timestep (1 game-second per tick), seeded PRNG (e.g., mulberry32 or PCG), no `Math.random`, no wall-clock reads. Same seed + same inputs ⇒ identical event log.
- **Render is a view:** the app reads snapshots + events and animates toward them. Visual randomness (which bubble line, which variant) uses a separate visual RNG stream so it never changes outcomes.
- **Rehearsal and live never touch each other** (v2/v3 rule). The gift scene has no connection to the live order service at all.

### 6.2 Time
- Game day 10:00–21:00. Default speed: 1 real minute = 15 game minutes; speeds 0.5×, 1×, 2×, 4×, pause.
- Daylight from Phoenix local time. **Arizona does not observe daylight saving time**; use `America/Phoenix`. Sun position from the `suncalc` library with the configured lat/lon.

### 6.3 Entities
`Guest` (archetype, language, channel, party size, patience, order), `Vehicle` (for drive-thru guests), `Ticket`, `Dish`, `Station` (burner ×2, grill, banh_mi_board, rolls, drinks, pack, window), `Staff` (Anh, Son), `Table`/`Seat`, `Lane` (slots), `Inventory` (portions by ingredient), `Break` (per staff).

### 6.4 Ticket lifecycle

```
placed → accepted → in_progress → ready → handed_off → (dine_in: eating → bussed) → closed
        ↘ allergy_review (v2 rule: Anh must accept)
placed/queued → balked | abandoned (patience ran out)
```

### 6.5 Recipes as task graphs
Each dish is a small graph of steps with `role` (cook | window | any), `station`, `hands_min` (staff busy time) and `station_min` (resource busy time).

| Dish | Steps (role, station, hands, station time) — illustrative, editable |
| --- | --- |
| Cơm niêu | prep (cook, board, 1, –) → cook (cook, burner, 0.5, 12) → crisp (cook, burner, 0.5, 3) → plate (cook, board, 1, –) |
| Bánh mì thịt nướng | grill (cook, grill, 1, 4) → assemble (cook, board, 1.5, –) |
| Gỏi cuốn ×2 | roll (cook, rolls, 3, –) |
| Cà phê sữa đá | brew (any, drinks, 0.5, 4) → finish (any, drinks, 0.5, –) |
| Pack / hand-off | pack (window, pack, 0.5, –) → hand_off (window, window, 0.5, –) |
| Patio run | run (window, –, 1, –) |

All numbers live in `content/recipes.json` and are edited by Anh in the Rehearsal panel.

### 6.6 Staff scheduler
- Each tick, idle staff pick the highest-priority eligible task: (1) steps whose station is about to finish (don't burn the rice), (2) hand-offs (customer facing), (3) oldest ticket's next step, (4) bussing and restocking.
- `cross_cover` toggle (v3): when on, a staff member may take the other role's tasks at a speed penalty (default 1.4×).
- Breaks: per staff, editable start and length. During a break the staff member walks off-stage.
- Without Son (rehearsal toggle), Anh does all window tasks at the penalty. This must measurably change the report.

### 6.7 Guest generation and patience
- Arrival process: piecewise rates by time of day (lunch and dinner peaks), editable; channel split (drive-thru / walk-up / dine-in) editable.
- Patience: per archetype base + random spread; decays while waiting; restored slightly by an acknowledgement (Son greets within 30 s).
- Satisfaction at the end = f(wait vs quoted window, dish quality flags such as crispy crust achieved, temperature). Drives emotes, compliments and the rating.

### 6.8 Outputs
- **Rehearsal report** (v2 + v3): longest wait per channel, tickets within quote, balked and abandoned counts, first limiting resource (burner, Anh, Son, lane, seats), utilization per staff and station, a minute-by-minute queue chart, compliments earned.
- **Replay:** rerun same seed after changing one input; show both reports side by side.

---

## 7. Story moments and interactions

1. **First visit:** scene opens at 09:55 with the sign on **Đóng cửa**, street quiet, morning light. Anh tapping **Mở cửa** (button or tapping the sign) → sign flips, awning lights on, neon lights, a short jingle (if sound on), the first car pulls into the lane and orders cơm niêu with a crispy crust. Anh lifts the lid (button **Nhấc nắp niêu** or tap the pot) → steam burst → Son hands it out → guest compliment → **Đơn đầu tiên · #001** ticket stays on the counter, tappable forever. Only after this do Rehearsal and other controls appear. Returning visits skip straight to the shop.
2. **The letter:** the mailbox and carnation are always there. Tapping opens nothing in the public build; the gift build loads the letter from a private source at runtime. Do not bundle letter text in any public asset (v2 rule).
3. **Golden hour:** at sunset the camera slowly eases to a wider shot once per day (skip in reduced motion), string lights and neon come on.
4. **BRB:** Anh or Son can take a break; the character waves and walks off; a sign "Quay lại ngay · Be right back" appears. Rehearsal BRB never affects anything live.
5. **Perfect rush:** if a rehearsal ends with every ticket within quote, Anh and Son high-five.
6. **Easter eggs (optional):** the cat wakes up if tapped three times; the quail family appears at random in the morning.

Every tappable thing in the scene also has a labeled button or a list entry (v2 rule).

---

## 8. Asset pipeline

### 8.1 Tools
| Tool | Role |
| --- | --- |
| Blender (current LTS, pin the version in `tools/blender/VERSION`) | Modeling, rigging, animation, baking, glTF export |
| MCP for Blender (`mcp-for-blender`, formerly `blender-mcp`) | Lets an AI agent drive Blender interactively. Iteration only; see §8.6 |
| Blosm (OSM mode only) or our own `tools/osm` script | Import OSM footprints and roads into Blender |
| glTF Transform CLI | Optimize, compress (Meshopt), texture compression (KTX2/Basis, WebP fallback), validate |

### 8.2 Source layout
```
assets/
  src/            .blend sources (Git LFS)
    env/          corner_base.blend, restaurant.blend, props_*.blend
    chars/        base_rig.blend, anh.blend, son.blend, guests.blend, anims.blend
    vehicles/     vehicles.blend
  build/          raw exported .glb (generated, gitignored); optimized copies go to public/models/
  textures/       palette.png, faces.png, signs/*.png
tools/
  osm/            fetch_overpass.py, corner.osm.json (committed)
  blender/        build_corner.py, export_all.py, validate_names.py, VERSION
  gltf/           optimize.sh
```

### 8.3 Naming conventions (code depends on these)
| Prefix | Meaning |
| --- | --- |
| `SM_` | Static mesh |
| `SK_` | Skinned mesh |
| `COL_` | Collision proxy (not rendered) |
| `NAV_` | Navmesh source geometry (not rendered) |
| `SPOT_` | Empty marking an interaction point, e.g. `SPOT_window`, `SPOT_menuboard`, `SPOT_burner_1`, `SPOT_mailbox` |
| `SEAT_` | Empty per seat, e.g. `SEAT_T3_2` (table 3, seat 2) |
| `PATH_` | Curve exported as a point list, e.g. `PATH_lane`, `PATH_street_E`, `PATH_patio_run` |
| `LIGHT_` | Night light anchors (emissive meshes + optional point light) |
| `ANIM_` | Action names match §4.2 exactly |

**Blender is the source of truth for positions.** Code never hard-codes coordinates of spots, seats, stations or paths; it reads them from named glTF nodes or from the exported paths JSON.

### 8.4 Export
- glTF 2.0 binary (`.glb`), +Y up, apply transforms and modifiers, export custom properties as `extras`.
- Separate files: `env_corner.glb`, `restaurant.glb`, `props.glb` (for instancing), `chars_base.glb` + per-character skins, `anims.glb`, `vehicles.glb`.
- `export_all.py` also writes `paths.json` (curve points per `PATH_*`) and `spots.json`.
- Then `tools/gltf/optimize.sh`: `gltf-transform optimize` with Meshopt geometry compression and KTX2 textures; WebP fallback if KTX2 tooling is unavailable; `gltf-transform validate` must pass.

### 8.5 Budgets (gift build)
| Item | Budget |
| --- | --- |
| Total download (first load) | ≤ 15 MB, ≤ 6 MB before first interactive frame |
| Triangles on screen | ≤ 250k high tier, ≤ 120k low tier |
| Draw calls | ≤ 150 (use InstancedMesh/BatchedMesh for props, cars, plants) |
| Hero character | ≤ 6k triangles, 1–2 materials |
| Guest | ≤ 3k triangles, 1 material |
| Visible skinned characters | ≤ 25 |
| Texture memory | ≤ 64 MB |

### 8.6 Using MCP for Blender safely
- The MCP server can execute arbitrary Python in Blender. Run it only on a working copy, save often, and never point it at folders outside the project.
- Anything the agent does interactively that should be repeatable must end up as a script in `tools/blender/` and be committed. A `.blend` changed only through chat is not reproducible.
- After any MCP session, run `validate_names.py` and the export.

---

## 9. App architecture

### 9.1 Stack
| Concern | Choice |
| --- | --- |
| Language / build | TypeScript, Vite (already in the repo; keep versions in `package.json`) |
| 3D | three.js (already `^0.187.0`; pin the exact version in M0) |
| Post-processing | `postprocessing` (pmndrs): SMAA, bloom (night lights only, via luminance threshold), tilt-shift, vignette, LUT color grade |
| AO | N8AO (`N8AOPostPass`) |
| Navigation | `recast-navigation` + `@recast-navigation/three` (navmesh, crowd for pedestrians) |
| Sun position | `suncalc` |
| Raycasting perf | `three-mesh-bvh` |
| Audio | Web Audio via a thin wrapper (howler.js is acceptable) |
| UI | React 19 DOM overlay (already in the repo), Tailwind, lucide icons. Not canvas, for accessibility and Vietnamese text shaping |
| Tests | `node:test` (already used by `tests/coreLogic.test.ts`) for sim and content; Playwright for screenshots and acceptance flows |

### 9.2 Repo layout (existing app + new folders)
```
src/
  sim/                NEW. Pure TS simulation: no DOM, no three, no React
    rng.ts clock.ts types.ts recipes.ts staff.ts scheduler.ts guests.ts
    lane.ts engine.ts report.ts worker.ts (thin Web Worker entry)
  diorama/            NEW. three.js view of the sim
    loaders.ts markers.ts camera.ts sky.ts quality.ts post.ts
    materials/toon.ts  actors/character.ts actors/vehicle.ts actors/crowd.ts
    feedback/bubbles.ts feedback/emotes.ts bridge.ts (worker messaging + interpolation)
  story/              NEW. opening sequence, first ticket, letter loader (gift only)
  content/            NEW. recipes.json dialogue.json guests.json scene.config.json
  components/Simulator/
    MiniPhoenixView.tsx   NEW. React host for src/diorama + HUD
    Hud/*.tsx             NEW. top bar, ticket rail, bottom bar, activity log, panels
    PhoenixSimCanvas.tsx  EXISTING. becomes the legacy scene (?scene=legacy)
    threeScene.ts threeProps.ts  EXISTING. legacy only; do not extend
    LunchRushRehearsal.tsx  EXISTING. extended in M7 to use src/sim
    FirstTicketModal.tsx  EXISTING. reused by src/story
    ApologyModal.tsx      EXISTING. must load the letter privately (see M0)
  services/rehearsalEngine.ts  EXISTING. seeded already; ported into src/sim in M2,
                               then re-exported so current tests keep passing
  services/order*, prep*, weather*, components/Kiosk|Kitchen|Advisor  EXISTING.
                               Out of scope. Do not change except shared types.
  data/menuData.ts    EXISTING. Source of truth for dish IDs; recipes.json references these IDs
  types/index.ts      EXISTING. Do not grow it; new sim types go in src/sim/types.ts
public/models/        NEW. Optimized .glb output + paths.json + spots.json
assets/ tools/        NEW. See §8 (.blend files via Git LFS)
tests/                EXISTING coreLogic.test.ts + NEW sim/*.test.ts + e2e/*.spec.ts
```

**Dish IDs:** use the existing IDs from `src/data/menuData.ts` (e.g., `cn-thit-kho`, `bm-bbq-pork`, `fav-goi-cuon`, `ref-ca-phe-sua-da`). Do not invent parallel IDs.
**Guest archetypes:** keep the existing ones in `src/types/index.ts` (ASU Student, Downtown Tech Worker, AZ Spice Lover, Snowbird, Vietnamese Expat) and add the §4.4 archetypes beside them.

### 9.3 Runtime flow
1. Load `env_corner.glb` + `restaurant.glb` (low-res first, then swap) → show the scene with the sign closed.
2. Start the sim worker with the content files and seed.
3. Each animation frame: receive latest snapshot + events → actors move toward targets → bubbles/emotes spawn from events → render.
4. UI actions send commands to the worker (`open_shop`, `lift_lid`, `set_speed`, `rehearsal.start(inputs)`…).

### 9.4 Quality tiers
Auto-select by measuring frame time over the first 5 seconds; user can override in Settings.

| Tier | Features |
| --- | --- |
| Low | DPR 1, no AO, no bloom, no tilt-shift, shadows 1024, 15 guests, 8 cars |
| Medium | DPR ≤ 1.5, N8AO low, bloom at night, shadows 2048, 25 guests, 12 cars |
| High | DPR ≤ 2, N8AO medium, tilt-shift, all effects, 30 guests, 12 + ambient |

---

## 10. UI, accessibility and language

### 10.1 HUD
- **Top bar:** game clock + day phase icon, open/closed state, served count, rating hearts, speed control.
- **Right rail:** ticket cards (number, dish icons, channel icon, wait timer, status color). Tapping a card highlights the guest or car.
- **Bottom bar (labeled buttons):** Mở cửa / Đóng cửa, Nhấc nắp niêu, Hòm thư, BRB, Tập dượt, Lời khen, Camera presets, Cài đặt.
- **Panels:** Rehearsal (inputs + report + replay), Prep sheet (v2), Menu availability, Compliments journal, Credits, Settings.

### 10.2 Language
- UI default Vietnamese with an English toggle; guest bubbles keep their own language regardless.
- Fonts must render Vietnamese diacritics correctly (e.g., Be Vietnam Pro for UI, a rounded display face with full Vietnamese support for titles). Verify every glyph with a test string: "Cơm niêu cháy giòn · Đơn đầu tiên · Ngon quá!".

### 10.3 Accessibility (v2 rules, made concrete)
- Every scene interaction has a labeled button; keyboard reachable; visible focus.
- **Sound off** is fully playable; no information is audio-only.
- **Reduced motion:** no camera eases, no tilt-shift, no heat shimmer, no bobbing; actors snap between spots each tick; emotes appear without scaling.
- **Activity log:** an `aria-live` list mirrors bubbles, arrivals, hand-offs and compliments.
- Contrast ≥ 4.5:1 for UI text over the scene (bubbles use Cream on Night ink or the reverse).

### 10.4 Audio
Ambient street bed, sizzle and grill, claypot lid clink, phin drip, bell, car doors and engines, soft music loop. Sources: CC0 only (e.g., Kenney audio packs, CC0 items on Freesound) or original. Starts muted until the first user tap (browser autoplay rules).

---

## 11. Work breakdown

Each milestone lists the agent role, the work and the definition of done (DoD). Agents: **Blender agent** (assets via scripts + MCP), **Render agent** (three.js scene), **Sim agent** (pure TS), **UI agent** (HUD, a11y), **QA agent** (tests, screenshots). One human or AI acts as integrator and owns `main`.

| # | Milestone | Owner | Work | DoD |
| --- | --- | --- | --- | --- |
| M0 | Repo hygiene & skeleton | Integrator | Move the letter out of the public repo, add `test` script, new folders, content stubs, `?scene=` switch, CI (lint + build + tests) | CI green; legacy scene unchanged; new scene shows an empty canvas with the HUD frame |
| M1 | Corner blockout | Blender + Render | OSM fetch, stylized footprints, roads, lot plan from §3.4 as gray boxes, all `SPOT_`/`SEAT_`/`PATH_` markers, export + optimize, loader in app | Camera presets frame kitchen and lane; markers load from glTF; budgets logged |
| M2 | Sim core | Sim | Entities, ticket lifecycle, recipes as task graphs, scheduler, patience, seeded RNG, event log, report | Same seed ⇒ identical log in 3 runs; removing Son changes the report; lane overflow counts balks; 95% branch coverage on scheduler |
| M3 | Actors in blockout | Render | Placeholder CC0 characters and cars driven by sim snapshots; drive-thru path following; navmesh crowd on patio/sidewalk | 30 guests + 12 cars at 30 fps on a mid-range phone, low tier |
| M4 | Art pass 1: environment | Blender | Restaurant hero building with cutaway, kitchen stations, patio, palette, outlines, baked AO, clutter checklist, desert planting, backdrop | Screenshot review vs §2 and §3.5 checklist; budgets met |
| M5 | Art pass 2: characters | Blender / artist | Chibi base rig, Anh and Son heroes, guest kit (12 archetypes × variants), face atlas, all animations in §4.2/§4.4 | Each animation plays in the app; faces swap; silhouettes readable at default zoom |
| M6 | Feedback & story | Render + UI | Bubbles, emotes, compliments + journal, opening sequence, first-order ticket, BRB, golden hour, night lights, letter loader stub (gift only) | v2 opening check passes; compliments appear and are logged |
| M7 | Rehearsal UI | UI + Sim | Inputs, report, replay side by side, queue chart, prep sheet link | v3 checks pass; rehearsal never changes live or story state |
| M8 | Polish & a11y | All | Post FX tiers, audio, reduced motion pass, keyboard pass, credits, performance tuning | All acceptance checks in §13 pass |

### 11.1 Starter prompts for each agent
Each milestone has a task file in `spec/tasks/` with exact steps. Give the agent `AGENTS.md`, this file and the task file. Add:

- **Blender agent:** "Work only through scripts in `tools/blender/` and the Blender MCP connection. Follow §2 palette and proportions, §3 layout, §8 naming. Every change must be reproducible by running `export_all.py`. Report triangle and draw-call counts after each export."
- **Render agent:** "Read positions only from glTF markers and `paths.json`. Never hard-code coordinates. Keep the simulation out of the render code; consume snapshots and events. Respect quality tiers and reduced motion."
- **Sim agent:** "Pure TypeScript, no DOM, no three.js, no `Math.random`, no wall clock. Deterministic with a seed. Every rule in §6 gets a unit test."
- **UI agent:** "DOM overlay, Vietnamese default, every scene action has a labeled button, everything in the activity log. Test Vietnamese diacritics."
- **QA agent:** "Write Playwright flows for every row in §13. Visual regression: fixed seed, fixed game time, fixed camera preset, compare screenshots with a tolerance."

---

## 12. GitHub tools and skills to use

| Name | What for | Notes |
| --- | --- | --- |
| `ahujasid/mcp-for-blender` (formerly `blender-mcp`) | AI-driven Blender modeling and scene setup | MIT. Executes Python in Blender; follow §8.6 |
| `vvoovv/blosm` | OSM import into Blender | GPL. Use OSM mode only, never its Google 3D cities mode |
| `donmccurdy/glTF-Transform` | Optimize, compress, validate `.glb` | MIT |
| `pmndrs/postprocessing` | Post-processing chain | MIT |
| `N8python/n8ao` | Screen-space AO | Works with pmndrs postprocessing via `N8AOPostPass` |
| `isaac-mason/recast-navigation-js` | Navmesh, pathfinding, crowds | MIT; `@recast-navigation/three` helpers |
| `mourner/suncalc` | Sun position for Phoenix time | BSD-2 |
| `gkjohnson/three-mesh-bvh` | Fast raycasts for tapping | MIT |
| `KayKit-Game-Assets/*` (City Builder Bits, Restaurant Bits) | Placeholder and kitbash props, kitchen props, cars | CC0 |
| Kenney (Car Kit, City Kits, audio) | Placeholder vehicles, city props, CC0 sounds | CC0 |
| Quaternius packs | Placeholder rigged humans and props | CC0 |
| `anthropics/skills` | Agent skills: e.g. web app testing with Playwright, skill creation for repeatable workflows | Install in Claude Code via the plugin marketplace; check the repo for current skill names |

Check every license again before importing; record each third-party asset in `CREDITS.md` with source URL and license.

---

## 13. Acceptance checks

| Exercise | Expected result |
| --- | --- |
| Open gift build on a mid-range phone, low tier | Interactive in ≤ 6 s on 4G; ≥ 30 fps during a 4× lunch rush with 30 guests and 12 cars |
| Screenshot at default camera, noon, mid-rush | Reviewer can find Anh, Son, both burners, the window, the lane, the patio and the mailbox without zooming |
| First visit, sound muted, reduced motion on | Anh opens the shop, serves the first guest, sees ticket #001, finds the mailbox; log narrates each step; nothing animates continuously |
| Inspect public build and repo | No letter text; no Google-derived data; OSM credit present; every third-party asset in `CREDITS.md` |
| Run sim with the same seed 3 times | Identical event logs |
| Rehearsal: remove Son | Window and hand-off waits grow; limiting resource changes |
| Rehearsal: lane capacity 6, arrivals 20 per 10 min, 80% drive-thru | Balked cars counted; report shows lane as a limiting resource |
| Stagger Anh's and Son's breaks, replay | Side-by-side reports show the difference in longest wait |
| Guest finishes with high satisfaction | Compliment bubble in their language; entry added to Lời khen journal; Anh bows |
| Change `scene.config.json` to another corner and rebuild | New streets and footprints; restaurant and lot still placed via markers; no code change needed |
| Vietnamese text test | All diacritics render in UI, bubbles and signs |
| Keyboard only | Every action in §7 and §10.1 reachable and operable |
| Rehearsal running while a live shop session exists elsewhere | Nothing live changes (the gift build has no live connection) |

---

## 14. Decisions for Son

1. **Corner:** exact lat/lon and rotation.
2. **Hero art route:** commission a stylized 3D artist for Anh and Son (recommended for Hotpot-level charm), or AI-assisted blockout + hand cleanup.
3. **Rendering route:**
   - **A. Real-time 3D toon** (this plan's default): free zoom, day/night, dynamic lights, more engineering.
   - **B. Pre-rendered 2.5D sprites** rendered from the same Blender scenes: closest to the flat cozy-game look and lightest on phones, but camera angle is fixed and day/night needs extra sprite sets.
4. **Reference photos** of Anh and Son and preferred outfits.
5. **Menu, prices and dish list** for the gift (default: v2 menu).
6. **Dialogue:** Son and Anh to review or rewrite `dialogue.json`, especially compliments.
7. **Music:** original, commissioned, or CC0.
8. **Hosting of the gift build** and how the private letter is delivered to it.

---

## 15. Do not

- Do not use Google Maps or Google 3D Tiles content as a data or art source.
- Do not copy or imitate specific art, UI, characters, sounds or text from Hotpot Story or other games.
- Do not put the letter text in any public asset, bundle, repo or log.
- Do not hard-code scene coordinates in code.
- Do not let rendering or visual randomness influence simulation results.
- Do not ship any asset without a recorded license.

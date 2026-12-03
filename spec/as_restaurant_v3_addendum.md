# AS restaurant | Product spec addendum v3 — Mini Phoenix

Use alongside `as_restaurant_spec.md` and `as_restaurant_v2_addendum.md`. Where this file conflicts with v2, this file wins for the scene, the staff model and the rehearsal resources. Everything in v2 about privacy (the letter stays out of public assets), accessibility (sound off, reduced motion, labeled buttons), live ordering, allergies and weather still applies.

## What changes

1. The single indoor restaurant is replaced by **Mini Phoenix**: a small diorama of one real Phoenix street corner, with Anh's restaurant on it.
2. The look moves toward a cozy chibi management game (reference: Hotpot Story): warm light, rounded props, small expressive characters, a tilted top-down camera. Match the feel only. Draw every asset from scratch. Do not copy, trace or import art from that game or any other.
3. Anh is no longer alone. **Son** works beside her as a second character and a second resource.
4. Cars arrive and leave through a **drive-thru lane**. Guests of different backgrounds also walk up to the counter.

Gift mode is the main target. The live pickup release (v2) keeps its QR and kitchen iPad flow and does not depend on this scene.

## Location and map data

Son picks one real corner in Phoenix, AZ. Keep it a configurable value (`scene.config.json`: latitude, longitude, radius 120 m, rotation). Start with a placeholder corner until he chooses.

**Do not build the scene from Google Maps data.** Google Maps Platform terms restrict extracting, caching, and making derivative models from its content, and that covers baking its geometry or imagery into a Blender file. Verify the current terms before any use. Use Google Maps only for Son to look at the corner and choose it.

Use open data instead:

| Layer | Source |
| --- | --- |
| Buildings, roads, sidewalks, crossings, parking, trees, bus and light-rail stops | OpenStreetMap through Overpass (ODbL). Show "© OpenStreetMap contributors" in the credits screen |
| Building heights where OSM lacks them | OSM `height` or `building:levels`, else a default by building type. Editable |
| Footprint cross-check | City of Phoenix open data or Overture Maps buildings, if needed |
| Elevation | Skip. Phoenix is flat at this scale. Use a flat ground plane |

Streaming Google Photorealistic 3D Tiles live is a different product with its own display and attribution rules. It cannot be exported to Blender and would not look stylized. Leave it out of scope.

## Build pipeline

1. `tools/fetch_osm.py` pulls the radius around the configured point and writes `corner.geojson`. Commit the file so builds are repeatable.
2. `tools/build_corner.py` runs in Blender (`blender --background --python`). It extrudes footprints, simplifies them, builds roads, curbs, the lane and parking stalls, scatters saguaros, palo verde, palms and string lights, and places Anh's restaurant from a hand-modeled asset.
3. Stylize with a limited palette and baked ambient occlusion. Use one shared texture atlas for props and one for buildings.
4. Export `mini-phoenix.glb` with Draco or meshopt compression. Keep characters and cars as separate `.glb` files with named animation clips.
5. three.js loads the files at runtime. Blender is an offline tool only and never ships to the browser.

Budgets for a mid-range phone: scene file ≤ 8 MB, ≤ 200k triangles on screen, ≤ 150 draw calls, 30 fps. Use instanced meshes for repeated props and cars. Cap at 12 cars and 30 walking guests at once.

## Scene design

- **Camera:** orthographic or narrow-FOV perspective, tilted about 55° from horizontal. Pinch to zoom within limits, drag to pan, and a labeled **Recenter** button.
- **Restaurant:** Sonoran Saigon artwork on the facade, a walk-up counter, a pickup window facing the lane, and the same Closed/Mở cửa sign, claypot and wooden mailbox from v2. The pink carnation beside the mailbox stays. All three remain reachable through labeled buttons.
- **Lane:** one entry from the street, a menu board, an order point, the window, and an exit. Room for 6 queued cars.
- **Around it:** two neighboring buildings, sidewalk, a bus or light-rail stop, desert planting, and a low sun. Phoenix local time sets daylight, and string lights come on at dusk. A separate weather state can show heat shimmer or rain.
- **Opening moment:** the first-guest moment from v2 stays. The scene starts with the sign on Closed, the lane empty and the street quiet. After **Mở cửa**, the lights come on and the first car pulls in for cơm niêu. The **Đơn đầu tiên · #001** ticket stays on the counter.

## Characters

| Character | Role | Notes |
| --- | --- | --- |
| Anh | Cook: claypot, grill, assembly | Existing character, restyled to the new look |
| Son | Window and expo: takes the order, packs, hands off, takes pay-at-pickup, runs plates | New. Calm, steady, a little reserved. Idle, walk, pack, hand-off, carry animations |
| Guests | Walk-ups and drivers | A mix of backgrounds, ages and outfits. Some speak Vietnamese, some English, some mix both |

Speech bubbles: short, bilingual, selected by guest language. Examples: "Cho mình một cơm niêu nha!", "Can I get the banh mi combo?", "Skip the peanut topping, please." Every bubble's text also appears in an accessible log panel. Do not use bubbles to carry allergy information. Allergy requests stay in the v2 review flow.

## Staff model (replaces the single-cook assumption in v2)

Resources in rehearsal: **burners**, **Anh's hands**, **Son's hands**, **lane capacity**.

- Each dish step is tagged `cook` or `window` and has its own minutes. A claypot waits until a burner and Anh are both free for its next step. Packing and handoff wait for Son.
- Staff can swap roles when the other is busy. Make this a toggle (`cross-cover`) with its own speed penalty, default off.
- Each person has their own break, editable. Staggering Anh's and Son's breaks is the first thing to test.
- Rehearsal reports the first resource that limited service, now including "Son at the window" and "lane full".
- Removing Son from the scenario must change the result. This is the proof that he counts as a resource and not decoration.

For the live release, keep the owner-only controls from v2 for prices, stock, opening status and pausing orders. Add a **staff** role for Son: start ticket, mark ready, record pickup. Anh alone can change prices, mark sold out, pause orders or confirm allergy reviews.

## Drive-thru traffic

Each car is a visual form of an arriving ticket, driven by the scenario seed and not by random decoration.

States: `spawn → lane-queue → order-point → window → exit`. A car that finds the lane full drives past. Count it as a balked sale and show the count in the end report.

- Arrivals, dish choices and the seed are editable inputs, and the same seed reproduces the same cars on rerun.
- **Ambient traffic** on the street is decorative. It never changes tickets, stock or any live status.
- In the live pickup release, the QR flow stays pickup. A real drive-thru needs its own payment, permit and safety decisions, so keep it a gift and rehearsal feature.
- Reduced motion: show cars in discrete steps (position changes per tick, no sweeping animation). The log panel lists each car's state.

## Rehearsal additions

- Scenario inputs add: staff list, per-person breaks, lane capacity, car share vs walk-up share.
- End report adds: balked cars, longest wait per channel (lane vs counter), tickets served within quote, and the first limiting resource.
- The test controls still run on a separate service session. Rehearsal never touches live orders, stock or BRB state.

## Delivery phases

1. **Pipeline:** `fetch_osm.py`, `build_corner.py`, a static three.js viewer with one corner and the restaurant. Check budgets.
2. **Characters and bubbles:** Anh, Son, 6+ guest variants, animations, bilingual bubbles, log panel.
3. **Lane and cars:** state machine, seed, balking, instanced cars.
4. **Staff resources in rehearsal:** the two-person model and the new end report.
5. **Polish:** dusk lighting, weather state, credits, reduced-motion pass.

## Acceptance checks

| Exercise | Expected result |
| --- | --- |
| Run `build_corner.py` twice on the same `corner.geojson` | Identical `.glb` output apart from timestamps |
| Open the gift on a mid-range phone | Scene loads under budget, holds 30 fps with 12 cars and 30 guests |
| Open with sound muted and reduced motion on | Anh can open the shop, serve the first guest and find the letter. Cars and guests step discretely and the log panel narrates them |
| Inspect the public build and repo | No letter text, no Google-derived geometry or imagery, OSM credit visible |
| Rerun a rehearsal with the same seed | The same cars, dishes and arrival times appear |
| Fill the lane beyond 6 cars | The extra car balks and the end report counts it |
| Remove Son from the scenario | Window waits grow and the limiting resource changes |
| Stagger Anh's and Son's breaks, rerun the same arrivals | The report shows the change in longest wait |
| Run rehearsal while a live shop session exists | Live orders, stock and BRB status do not change |
| Log in as Son on the live release | He can start, ready and record pickup. He cannot change prices, sold-out state, pause or allergy acceptance |

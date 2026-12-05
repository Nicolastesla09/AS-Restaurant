# AS restaurant v7: the shop inside Downtown Phoenix (OSM)

Son's correction (2026-12-05): the shop must sit inside the real Downtown map, on a real street corner, with the city around it at the same scale. The v6.1/OSM work placed Downtown as a separate miniature block behind a ridge; that is wrong and is replaced by this plan.

## Decisions (Son)
- Corner: Claude picks a sensible corner near the centre (around Central Ave / Washington St), with room for the patio and the drive-thru lane.
- Hand-built surroundings are replaced by the real city: neighbour buildings and the purple ridge become OSM buildings; cinema, jewelry, pub and the generic phone store move into OSM buildings near the shop; the airport stays on the eastern horizon (the real direction of the airport).

## Architecture
- One world frame in real metres (x east, z south, 1 unit = 1 m horizontally). Phoenix's grid is north-aligned, so rotation is 0.
- The corner keeps its current world coordinates. The lot, nav mesh, PATH_/SPOT_/SEAT_/NAV_ markers, spots.json and paths.json stay exactly where they are, so the sim and the goldens do not change. The OSM city is translated so the chosen real intersection lands on the layout's main street (east-west) and side street (north-south) centrelines.
- Choosing the corner (scripted and reported): the main street is an east-west street with light rail in the street (Washington or Jefferson), matching the layout's median and rail. The side street is a north-south street.
  - The lot block must not hold a named landmark or a tower above 40 m.
  - The lot footprint replaces the OSM buildings on it.
  - Street widths of the OSM roads near the junction must blend into the layout's widths.
  - Real street-name signs (Washington St, 1st Ave and so on) are fine. No business names from OSM.
- Near ring (about 150-200 m around the lot): built in Blender from OSM through the existing osm_ctx / neighbors / streets pipeline, in the same stylized Hotpot-like look.
  - It replaces the hand neighbours and the ridge, with COL_ proxies for the follow camera.
  - Heights follow the pipeline's 60 % rule.
  - The four v6.1 stores are re-anchored to suitable OSM buildings near the shop. Their facades, signs, cards and opening-hour glows are generic, with no OSM business names and no brands.
- Far ring (the rest of the exported area): built at runtime from public/models/osm_downtown.json, re-extracted to cover the whole export.
  - Same scale and height rule as the near ring.
  - Merged per tile (about 200 m tiles, one mesh per tile per material) for frustum culling.
  - Trees instanced; fog and haze with distance.
  - The ground beyond the data fades to desert, with low far mountains on the horizon (South Mountain to the south) and the airport to the east.
- Removed: the separate downtown block anchor and scale (0.064), the skyline LOD behind the ridge, the purple ridge, and the pop swap.
- Camera:
  - The default view stays as it is.
  - Zoom-out may go a little wider.
  - The "Phố Downtown" preset becomes a high view of the city with the shop in it, marked.
  - The opening shot starts high over Downtown, showing the shop inside the city, then eases down to the shop. Reduced motion, Saver and nointro keep their current rules.
- OSM credit: always shown, since the whole scene now uses OSM data.

## Performance budget
- Default view: at most +5 draw calls over v6.1.
- The widest city view: at most 150 draw calls on High and at most 90 on Low.
- Saver: the near ring only, with the far ring reduced to simple boxes or off beyond about 300 m.
- Phones on Low hold 30 fps.

## Phases
1. Pick the corner, transform the OSM data into the diorama frame, and render the far ring at real scale around the unchanged corner (hand neighbours hidden where OSM overlaps). Screenshots for Son. Stop and report.
2. Build the near ring in Blender from OSM (replacing neighbours and the ridge), re-anchor the stores, COL_ proxies, assets:validate.
3. Camera presets and the opening shot, the horizon, perf tuning per tier, tests and goldens review, README/CREDITS.

## Constraints
- Never open the private letter file.
- OpenStreetMap only (no Google Maps), credited "© OpenStreetMap contributors".
- No brands.
- `git lfs ls-files` stays empty.
- tests/sim/fixtures do not change.

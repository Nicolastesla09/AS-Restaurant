# Credits

## Map data
- OpenStreetMap — © OpenStreetMap contributors (ODbL). https://www.openstreetmap.org/copyright
  The corner's street layout comes from OpenStreetMap data (`tools/osm/`). The building layout inside the lot (restaurant, patio, lane) is hand-authored by the project; no Google Maps, Google 3D Tiles or Street View content is used anywhere.
- OpenStreetMap, Downtown Phoenix — © OpenStreetMap contributors, Open Database License (ODbL) 1.0. https://www.openstreetmap.org/copyright
  `public/models/osm_city.json` is derived from an OpenStreetMap export of Downtown Phoenix, AZ (buildings, streets, light rail, trees, parks and the names of public places such as civic buildings, theatres, museums and churches; `tools/osm/extract_city.mjs`) and is shared under the same ODbL 1.0. The restaurant stands in that real city, at Washington St and 1st Ave. No business or brand names are taken from the data. The credit is shown in the scene while the city is in view.
- Open-Meteo.com — weather observations (CC BY 4.0, non-commercial use). https://open-meteo.com/
  The weather chip uses the same observation the app already fetches for the prep sheet; no key is stored in the repository.

## Art and sound made for this project
All 3D models in `public/models/` (corner, restaurant, characters, animations, props, vehicles) and the face atlas are original work built by the scripts in `tools/blender/`. All sound is synthesised at run time with the Web Audio API (`src/services/soundService.ts`): street bed, sizzle, lid clink, phin drip, bell, car engine and door, and a short pentatonic music loop. There are no downloaded audio or art files.

## Third-party software and fonts
Every third-party asset must be listed here (name, author, URL, license) before it is committed.

| Name | Author | URL | License |
| --- | --- | --- | --- |
| suncalc (npm, v1.9) | Vladimir Agafonkin | https://github.com/mourner/suncalc | BSD-2-Clause |
| three.js | mrdoob and contributors | https://github.com/mrdoob/three.js | MIT |
| postprocessing (pmndrs) | Raoul van Rüschen and contributors | https://github.com/pmndrs/postprocessing | Zlib |
| N8AO (screen-space ambient occlusion) | Nate Zhang (N8python) | https://github.com/N8python/n8ao | ISC |
| three-mesh-bvh | Garrett Johnson | https://github.com/gkjohnson/three-mesh-bvh | MIT |
| recast-navigation-js and @recast-navigation/three | Isaac Mason | https://github.com/isaac-mason/recast-navigation-js | MIT |
| Recast and Detour | Mikko Mononen | https://github.com/recastnavigation/recastnavigation | Zlib |
| meshoptimizer (decoder bundled with three.js) | Arseny Kapoulkine | https://github.com/zeux/meshoptimizer | MIT |
| React and React DOM | Meta Platforms | https://react.dev | MIT |
| lucide-react (icons) | Lucide contributors | https://lucide.dev | ISC |
| qrcode.react | Paul O'Shannessy | https://github.com/zpao/qrcode.react | ISC |
| Tailwind CSS | Tailwind Labs | https://tailwindcss.com | MIT |
| Vite | Evan You and contributors | https://vite.dev | MIT |
| Playwright Test (dev only) | Microsoft | https://playwright.dev | Apache-2.0 |
| glTF-Transform (dev only) | Don McCurdy | https://gltf-transform.dev | MIT |
| Fraunces (font, Google Fonts) | Undercase Type | https://fonts.google.com/specimen/Fraunces | SIL OFL 1.1 |
| Plus Jakarta Sans (font, Google Fonts) | Tokotype | https://fonts.google.com/specimen/Plus+Jakarta+Sans | SIL OFL 1.1 |

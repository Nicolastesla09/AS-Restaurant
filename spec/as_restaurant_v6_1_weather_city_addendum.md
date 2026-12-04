# AS restaurant | v6.1 plan addendum: Son's answers, weather (live or chosen), a few more stores, the Phoenix airport

**Audience:** the coding agents (Sonnet, mid effort) that build milestones M23–M27, the agents finishing M17–M22 (only §2 applies to them, and it is already folded into v6 and their task files), and Son, who reviews.
**Precedence:** **this file supersedes `as_restaurant_v6_story_plan.md` wherever the two conflict**; v6 still supersedes v5, v5 supersedes v4. v2 still governs privacy (the letter), allergies, live ordering, the prep sheet and the **weather service** (`src/services/weatherService.ts` is read, never changed, by v6.1).
**Sections of v6 this file amends:** §1.2 (the closing cheek kiss), §2.2–§2.3 and §3.1 (names: signature bánh mì, "Ổ lớn", generic beer), §8.1–§8.5 and §8.7 (the closing beat), §10.2 and §10.5 (home marker, walk-home path, clips `hug` and `cheek_kiss` instead of `side_hug`), §17 (answers), §18 (A56 below covers the closing beat).
**Task files:** `spec/tasks/M23.md` … `spec/tasks/M27.md` (and edits to M17, M18, M19, M21, M22 for §2).
**State of `main` this plan was written against:** `69f83f7` (M16 in progress in the working tree; M17–M22 not started). The v6.1 milestones start after M22. Golden fixtures at that point: `default-log.sha256` = the value M18 writes, `story-log.sha256` = the value M21 writes. **v6.1 changes neither** (§4.9).

---

## 0. What Son asked for

### 0.1 Answers to the v6 §17.2 open questions (2026-12-05)

| # | v6 question | Son's answer | What changes | Milestones |
| --- | --- | --- | --- | --- |
| Q2 | Beer and wine: keep? real names or generic? | Keep alcohol; **generic names only: "Bia" / "Beer"**, no brands | `g-bia-saigon` and `g-bia-333` become one item `g-bia-lon` "Bia lon / Beer (can)"; `g-bia-tuoi` "Bia tươi / Draft beer"; wines keep their generic names (§2.1) | M17, M18 |
| Q3 | Bánh mì đặc biệt and the word "big bread" | The shop's two **signature products** are **"Bánh mì gà xé"** and **"Bánh mì thịt nướng than"** (charcoal-grilled pork). "Big bread" is **not** used; the larger loaf is **"Ổ lớn" / "Large loaf"** | Signature flag and display names (§2.1); every shown "big bread" / "bánh lớn" becomes "Ổ lớn" / "Large loaf". Đặc biệt keeps its placeholder filling (still open) | M17, M18, M19 |
| Q4 | Couple lines; the closing side hug | At closing they **hug and kiss on the cheek, then walk home together** to their home nearby. Sweet and tasteful; reduced-motion version; tap-to-accept when the player is one of them | The closing beat (§2.2): hug, cheek kiss, lights off, walk-home path to a small casita just off the corner, fade, day-end card | M17 (art, markers, clips), M21 (beat) |
| Q5 | How curly Sơn's hair is | **Curly, as planned** | None (the v6 §9 `curly_short` placeholder is confirmed) | M17 |

Still open from v6 §17.2: Q1 (menu items and placeholder prices), Q3a (what goes into bánh mì đặc biệt), Q4a (whether Son and Loan Anh rewrite the couple lines), Q6 (phone chooser and the CSS rotation), Q7 (generic story chapters).

### 0.2 The new request

Son's message (verbatim): *"Bổ sung tính năng thời tiết vào: real time, hoặc thêm hiệu ứng thời tiêt khác nhau. Thói quen ăn uống của con người và khung cảnh bếp núc, đường sá thay đổi tương ứng nha. thêm vài store khác ngoài AS restaurant như cinema, trang sức, pub, apple store, airport (sân bay phoenix: chuyến bay về VN or Sydney)"*

| # | Request (Son's words, translated) | Where in this plan | Milestone |
| --- | --- | --- | --- |
| W1 | Weather in real time ("real time") | §3.3 live mapping from the open-meteo fetch the app already makes, §3.4 fallback, §4.2 `set_weather` with the observation in the command log | M23 |
| W2 | …or different weather effects to choose from ("thêm hiệu ứng thời tiết khác nhau") | §3.1 seven states + night looks, §3.2 timelines ("Một ngày theo mùa"), §7 chip and panel | M23 (choice), M24 (looks) |
| W3 | People's eating and drinking habits change with it ("thói quen ăn uống… thay đổi tương ứng") | §4.4–§4.6 demand, channel, seating, menu and drink mix per state; the cooler restock beat | M23 |
| W4 | The kitchen scene changes with it ("khung cảnh bếp núc") | §5.6 steam, fans, wipe-brow idles, the restock walk, fogged glass | M23 (restock), M24 |
| W5 | The roads change with it ("đường sá") | §5.7 wet asphalt, puddles, reflections, umbrellas, fewer walkers, headlights, wipers, splashes, dust haze | M24 |
| S1 | More stores besides AS restaurant: cinema, jewelry ("trang sức"), pub, "apple store" | §8: an east block (jewelry, phone store, cinema) and a west block (pub with patio); the phone store is an **original generic store** (no Apple name, logo or store look, §8.3) | M25 |
| S2 | Airport: Phoenix Sky Harbor, flights home to Vietnam or to Sydney | §9: a stylised airport on the north-east horizon, planes taking off and landing, a departures board with fictional flights to SGN, HAN and SYD, a playful **"Về Việt Nam"** moment | M26 |

Decisions this plan takes on Son's behalf are listed in §14.1; he may override any of them in review; none blocks the work.

---

## 1. Goals and non-goals

### 1.1 Goals
1. **Weather you can feel.** Seven Phoenix-plausible states (clear, scorching, cloudy, light rain, monsoon storm, dust storm, cool morning), each with a day and a night look, chosen by the player, scripted as "a day of the season", or taken from the live Phoenix weather.
2. **The shop reacts.** Guests change what they order (iced drinks and juice in the heat, phở, bún bò and hot coffee in the rain and cold), where they sit (inside in the heat and the rain; the patio closes in storms and dust), and how they come (more drive-thru in rain and dust, fewer walk-ins in a haboob). Staff restock the drinks cooler in the heat.
3. **The scene reacts.** Sky, light, fog, rain, wet roads with puddles and reflections, lightning, dust haze, umbrellas, steam, fans, headlights and wipers, fewer people outside.
4. **Determinism kept.** Weather is a sim input or a recorded command; every random choice the sim makes about weather comes from a new `weather` stream; the default inputs are **clear** and give exactly the same event log as before (§4.9).
5. **A small city around the corner.** A cinema with a marquee, a jewelry shop with a lit window, a pub with a patio, a generic phone store, all with light life (walkers, lights at night, opening hours), and an airport on the horizon with planes and a departures board, including flights home to Vietnam and to Sydney.
6. **Phones still run it.** Galaxy A73 at a capped 30 fps on Low with the worst weather at night and the city in view; Battery saver adds no draw calls; far stores use base shells on low tiers.
7. **Son's answers in place** (§2): generic beer, the two signature bánh mì, "Ổ lớn", the closing hug, cheek kiss and walk home.

### 1.2 Non-goals (v6.1)
- Syncing the game clock with the real Phoenix clock. Live weather maps the current conditions only; the game keeps its own time (11:00 start, its own speed). The sky shows game time; the **Xem ban đêm** preview (§7.3) shows a night look without touching the sim.
- Changes to `src/services/weatherService.ts`, the prep advisor's weather scenarios, the kiosk, kitchen queue, order service or prep calculator. The simulator only **reads** the `WeatherState` the app already fetches.
- New network hosts. Only `api.open-meteo.com`, which the app and the strict-CSP test already allow. No dust or air-quality API, no radar, no geolocation of the player.
- Walking into the new stores or the airport, buying anything there, boarding planes, airport security, flight booking. Stores and the airport are scenery with small info cards.
- Real brands: no Apple, no airline, no cinema chain, no jewelry or beer brand — names, logos, liveries, store layouts or trade dress (§12).
- Real map data or Google Maps / Street View / 3D Tiles content for the new blocks or the airport. The layout is invented (§8.1).
- Snow, hail, floods, tornadoes, heat-stroke or injury states, guests or staff harmed by weather, power cuts.
- Weather changing a guest's satisfaction formula. Weather changes who comes and what they order, never how a finished order is judged.

---

## 2. Son's answers, applied (M17, M18, M19, M21)

### 2.1 Names on the game menu (amends v6 §2.2, §2.3, §3.1, §10.4)
- **Signature bánh mì.** `menu.json` items gain an optional `"signature": true`. Exactly two items carry it: `bm-bbq-pork` and `g-bm-ga-xe`. The Thực đơn panel and the indoor menu board list them first under a small star and the heading **"Món đặc trưng" / "House specials"**; the story shop's `mix` weights favour them (`bm-bbq-pork` 0.18, `g-bm-ga-xe` 0.16; the other bánh mì share the rest).
- **Display names in the game only.** For an existing `menuData.ts` item, `menu.json` may carry `nameVi` / `nameEn` as **game display overrides** (never prices, never written back to `menuData.ts`, the kiosk keeps its names). `bm-bbq-pork` shows as **"Bánh Mì Thịt Nướng Than" / "Charcoal-grilled Pork Bánh Mì"**. `g-bm-ga-xe` stays **"Bánh Mì Gà Xé" / "Shredded Chicken Bánh Mì"**. `parseMenu`: for `menuData` ids, `nameVi`/`nameEn` are optional overrides; `placeholder` stays `g-`-only.
- **Fillings** (`banhmi.json`): `thit_nuong` → `{ "vi": "Thịt nướng than", "en": "Charcoal-grilled pork" }`; the grill step label of that filling → "Nướng thịt than" / "Charcoal-grill the pork".
- **The larger loaf.** Every shown string says **"Ổ lớn" / "Large loaf"** (mix: "ổ lớn"): the bread choice (`breads.big` → `{ "vi": "Ổ lớn", "en": "Large loaf", "priceAdd": 2.0 }`), the order phrase (`phrases.big` → `{ "vi": "ổ lớn", "en": "large loaf", "mix": "ổ lớn" }`), the cashier options row, the bench chips, the toast card, the story texts, the menu board line **"Ổ lớn +$2 · Thêm trứng +$1.5"**. Code keys (`big`, `extras.bigBread`) may stay as they are because they are never shown; if M17/M18 already renamed them (`large`, `largeLoaf`), keep that. A test greps every content and UI string file for `big bread` and `bánh lớn` (case-insensitive) and fails on a match.
- **Generic beer.** The `beer_wine` class becomes:

| Item (vi / en) | Id | Price (placeholder) | Recipe |
| --- | --- | --- | --- |
| **Bia lon / Beer (can)** | `g-bia-lon` | 5.00 | `pour` (bar) |
| **Bia tươi / Draft beer (glass)** | `g-bia-tuoi` | 6.50 | `tap` (bar) |
| Vang đỏ (ly) / Red wine (glass) | `g-vang-do` | 9.00 | `pour` (bar) |
| Rượu mơ (ly nhỏ) / Plum wine (small glass) | `g-ruou-mo` | 7.00 | `pour` (bar) |

`g-bia-saigon` and `g-bia-333` are gone (if M17 already wrote them, rename the first to `g-bia-lon` and delete the second before M18 regenerates the golden). Cans and glasses stay plain (a colour band, no marks); the board and the Thực đơn never show a brand.

### 2.2 The closing beat: hug, cheek kiss, lights off, walk home (amends v6 §8; built in M17 and M21)

**Tone.** Sweet and tasteful: a short, warm embrace and one light kiss on the cheek, like the end of any good day. No kiss on the lips, no lingering, no innuendo; the camera never zooms in on it (it keeps the current zone or overview framing). Two heart emotes. v6 §1.2 now reads: *"Romance beyond warm, everyday affection: the only kiss is the closing kiss on the cheek; no other kissing, no innuendo."*

**Trigger (sim, unchanged):** the `closing` moment kind fires once per day after `close_shop`, when the shop is idle (no guest inside, no open ticket). The speaker alternates by day (couple stream), **except** when one of them is played: then the AI partner always opens (the played character never speaks on its own).

**Sequence (render; game speed drops to 1× for the beat and is restored after; total ≤ 20 real seconds; a **Bỏ qua / Skip** link jumps to step 8):**
1. Both walk to `SPOT_handoff` (existing) by the waypoint nav and face each other.
2. Open line and reply as bubbles (and the log), e.g. Sơn: *"Hôm nay vất vả rồi, mình về nhà thôi em."* — Loan Anh: *"Thương anh ghê. Về nhà thôi."*
3. **`hug`** (new paired clip, both, ~1.7 s), one heart over each.
4. **`cheek_kiss`** (new one-sided clip, the speaker, ~1 s), one heart.
5. **Lights off:** the restaurant's own glow nodes (`SM_glow_window`, `SM_glow_sign`, `SM_glow_awning`, `SM_glow_lanterns`, neon) fade to 0 over 1.5 s by intensity (never removed), the flip sign shows **Đóng cửa**. Street lights and the city stay lit.
6. **Walk home:** both leave by the back door and walk side by side (0.45 m apart, same pace, `walk` clip) along **`PATH_walk_home`** toward **`SPOT_home`**, a small casita just across Side Street to the north-west (§2.3). The overview camera eases to follow the pair (follow camera when one of them is played).
7. After 8 s of walking (or at 60 % of the path) the casita's porch light (`SM_glow_home`) comes on and the view fades to Night ink over 1.5 s.
8. **Day-end card** (`Story/DayEndCard.tsx`): **"Hết một ngày ở AS · Ngủ ngon nha" / "Another day at AS · Good night"**, buttons **Ngày mới / New day** (starts a fresh ambient day the way the opening does), **Xem báo cáo / Day report** (the existing report, when there is one) and **Ở lại ngắm phố đêm / Stay for the night street** (closes the card; the scene stays at night with the shop dark, the city and the airport alive).

**Reduced motion:** steps 3–7 become four discrete cuts with held poses and static emotes, no walking, no easing, no fade animation: (a) the hug pose, 1.2 s; (b) the cheek-kiss pose, 1 s; (c) the shop exterior with its lights off, 1 s; (d) the casita with the porch light on, 1.2 s; then the day-end card over a static dim. The log carries every step ("Loan Anh và Sơn ôm nhau, rồi cùng về nhà.").

**When the player is Loan Anh or Sơn (tap to accept):** the partner says the open line and the HUD shows a **closing card** (desktop: the moment card; phone: the speech chip above the dock) titled **"Hết ca rồi" / "Shift's over"** with two buttons: **Ôm & về nhà / Hug & go home** (sends `couple_say` with an accepting reply line) and **Ở lại thêm chút / Stay a bit** (closes the card; a dock button **Về nhà 🏠 / Go home** stays, and the partner offers again after `reofferSec` 600 game-s). Unlike other moments, the closing card has **no reply window**: nothing happens until the player taps (the shop is closed, so nothing can stall). For guest roles and when nobody is played, the AI accepts after `replyDelaySec`.

**Sim (M21):** `couple.json` `moments.closing` becomes `{ "cooldownSec": 0, "effect": "walk_home", "clips": ["hug", "cheek_kiss"], "emote": "heart", "walkHomeSec": 60, "reofferSec": 600, "noReplyWindow": true }`. On the accepting reply the engine gives both staff a `couple` job of `walkHomeSec` and then emits **`{ type: 'went_home'; staff: StaffId[] }`**; `SnapshotStaff.home: boolean`. A declined closing sets nothing but the re-offer timer. `CoupleKind` and `couple_moment.effect` gain `'walk_home'`. `DEFAULT_SIM_INPUTS.couple.enabled` stays `false`, so `default-log.sha256` is untouched; `story-log.sha256` is first recorded in M21 with this behaviour in it.

**Lines** (`couple.json`, ≥ 3 open and ≥ 3 reply per speaker for `closing`, vi/en/mix): Sơn open — "Hôm nay vất vả rồi, mình về nhà thôi em." · "Đóng cửa rồi, về với anh nha." · "Mai mình lại mở cửa, giờ về nghỉ thôi em."; Loan Anh open — "Về nhà thôi anh, hôm nay vui ghê." · "Tắt đèn rồi, mình về nha anh." · "Hôm nay anh giỏi lắm. Về thôi."; replies — "Ừ, về thôi." · "Thương em ghê." · "Thương anh ghê." · "Dạ, về nhà thôi.". English: "Long day. Let's go home, love." · "Lights off. Let's go home." Original lines, reviewable (Q4a still open).

### 2.3 Home and walk-home art (amends v6 §10.2, §10.5; built in M17)
- `tools/osm/corner.layout.json` gains a `home` block (starting values; the Blender agent checks them in preview renders and may adjust within the same area):

```json
"home": {
  "_comment": "v6.1 2.3: Loan Anh and Sơn's home for the closing walk: a small fictional casita just across Side Street, north-west of the lot. Invented, not from any map.",
  "casita": { "min": [-66, 46], "max": [-57, 55], "h": 3.2, "porch": "south", "tone": "adobe:4" },
  "spot": [-61.5, 44.4],
  "path": [[-9.0, 17.9], [-9.0, 30.0], [-51.0, 30.0], [-51.0, 43.0], [-61.5, 43.0], [-61.5, 44.4]]
}
```
- Generated nodes: `SM_home` (casita: walls, flat roof with parapet, porch with two chairs, a palo verde tree, a mailbox; merged static, `zone: far`, ≤ 1 500 triangles), **`SM_glow_home`** (porch-light quad, glow material, kept separate so it can turn on; visible only during the closing beat and afterwards at night), marker **`SPOT_home`** (`hint: "home porch"`, `face_deg` toward the street), curve **`PATH_walk_home`** (exported to `paths.json`, starting at the back door). `required_names.json` lists all four. The path crosses the lane and Side Street at a painted crosswalk added to `streets.py` at y = 30.
- Clips (`anims.py`), replacing v6's `side_hug`: **`hug`** (40 frames, both arms around the partner at shoulder-blade height, heads beside each other, both stay upright; paired by facing at 0.55 m, no physics) and **`cheek_kiss`** (24 frames, lean in 8°, head tilts toward the partner's cheek height, back). Both ≤ 3 KB in `chars_base.glb`.

---

## 3. The weather model

### 3.1 States (`WeatherId`) and how each one looks and feels

| Id | vi / en | Phoenix when | Day look | Night look | Patio |
| --- | --- | --- | --- | --- | --- |
| `clear` (**default**) | Trời quang / Clear | any season | today's sky, unchanged | today's night, unchanged | open |
| `hot` | Nắng gắt / Scorching | May–Sep, ≥ 100 °F | bleached pale sky, white-hot sun ×1.15, crisp shadows, heat shimmer near the horizon (High), misters on | warm haze low on the horizon, cicada-ish audio bed | open, misters on |
| `cloudy` | Nhiều mây / Cloudy | winter fronts, monsoon build-up | desaturated sky, sun ×0.55, soft shadows, cloud puffs over the backdrop (Medium/High) | starless, city glow on the cloud base | open |
| `light_rain` | Mưa nhẹ / Light rain | winter, monsoon tails | slate sky, sun ×0.45, light streaks, roads darken, small puddles, half the walkers under umbrellas | neon and street lights streak on wet asphalt | closed (the shade sail is not waterproof) |
| `monsoon` | Giông mùa mưa / Monsoon storm | Jul–Sep afternoons | dark violet-grey sky with an orange horizon, heavy slanted rain, gusts, lightning, big puddles, headlights on | lightning lights the backdrop, deep wet reflections | closed |
| `dust` | Bão bụi / Dust storm (haboob) | Jul–Aug, before storms | ochre fog wall (FogExp2), sun ×0.35 and orange, blowing dust motes, a dust wall on the horizon at onset, headlights on, almost no walkers | sodium-orange haze around every light | closed |
| `cool` | Se lạnh / Cool morning | Dec–Feb | pale blue sky, low soft light, light ground haze that clears by noon (game time), strong steam from pots and cups | crisp, clear, a few stars | open (sunny tables preferred) |

**Night is not a state.** Every state has a night look that the render derives from the game clock (`sky.ts` sun altitude) — clear night, wet neon night, lightning night, orange dust night, crisp cool night. `intensity` (0–1) scales how much of a state shows (rain density, fog density, puddle size); it is presentation and log detail only, never a sim modifier (§4.4).

### 3.2 Timeline and modes
The sim always has a **current weather** and an optional **schedule**:

```ts
export type WeatherId = 'clear' | 'hot' | 'cloudy' | 'light_rain' | 'monsoon' | 'dust' | 'cool';
export type SeasonId = 'summer_monsoon' | 'summer_dry' | 'winter' | 'spring';
export interface WeatherPoint { atSec: number; id: WeatherId; intensity: number; tempF: number }   // atSec: game-s since the run started
export interface WeatherInput {
  mode: 'fixed' | 'timeline' | 'seasonal';
  start: { id: WeatherId; intensity: number; tempF: number };
  timeline: WeatherPoint[];          // mode 'timeline': sorted by atSec
  season: SeasonId | null;           // mode 'seasonal'
  horizonSec: number;                // mode 'seasonal': the template is stretched over this many game-s (default 7200)
  rampSec: number;                   // blend time of a change (default 300)
}
// DEFAULT_SIM_INPUTS.weather = { mode: 'fixed', start: { id: 'clear', intensity: 0, tempF: 85 }, timeline: [], season: null, horizonSec: 7200, rampSec: 300 }
```

- **fixed:** one state for the whole run (the default: clear).
- **timeline:** scripted points (tests, rehearsal, the weather golden).
- **seasonal — "Một ngày theo mùa" / "A day of the season":** at the start (or when the command arrives) `seasonalTimeline(template, rng.weather, now, horizonSec)` turns a template from `src/content/weather.json` into points. Templates are written in fractions of the horizon so a 2-hour story shop sees the whole arc. Shipped templates:
  - `summer_monsoon`: hot (0–0.45) → cloudy build-up (≈0.45) → dust wall (≈0.6, with probability `dustChance` 0.6) → monsoon (≈0.68, 0.12–0.2 of the horizon, intensity 0.7–1) → light rain (≈0.85) → clear evening.
  - `summer_dry`: hot all day with one cloudy patch (≈0.5–0.6).
  - `winter`: cool (0–0.3) → clear → cloudy (≈0.6) → light rain with probability 0.35 (≈0.75–0.9) → clear.
  - `spring`: clear, warm (`tempF` 85–92), a breezy cloudy hour (≈0.5–0.65).
  Each template declares a fixed `draws` count (one per segment for the start jitter, one per segment for intensity, one per optional segment gate); generation always consumes exactly that many numbers from the `weather` stream, whatever is gated off.
- **live** is not a mode inside the sim: the UI sends the current observation as a command (§4.2), which sets the current weather like a fixed change and clears any schedule.
- **Ramps:** a change blends the sim modifiers linearly over `rampSec` game-s (player picks use 60, live 300, templates per segment) and the render blends its looks over the same span. The patio closes at the **start** of a ramp toward a closing state and reopens only when the sim's `wetness` (§4.7) has dropped below 0.3.

### 3.3 Live Phoenix weather: mapping open-meteo codes (`fromObservation`, pure, in `src/sim/weather.ts`)
The app already fetches `current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m` from `api.open-meteo.com` for the shop's coordinates (`weatherService.ts`, unchanged). The simulator turns the resulting `WeatherState` into a **`WeatherObservation`** `{ code, tempF, windMph, humidity, source: 'live' | 'cached', observedAt }` (UI side, `observationFrom`, returns `null` when `tempF` is null or the source is `unavailable`), and the sim maps it. Rules, first match wins (`prev` is the current state, for hysteresis; thresholds are in `weather.json` `live`):

| # | Observation | State | Intensity |
| --- | --- | --- | --- |
| 1 | `code` 95 | `monsoon` | 0.8 |
| 2 | `code` 96 or 99 | `monsoon` | 1.0 |
| 3 | `code` 65 or 82, or (`code` 63 or 81 and `windMph` ≥ 20) | `monsoon` | 0.7 |
| 4 | `code` 61, 63, 80, 81 | `light_rain` | 0.4, 0.6, 0.4, 0.6 |
| 5 | `code` 51, 53, 55, 56, 57 | `light_rain` | 0.2, 0.3, 0.4, 0.3, 0.4 |
| 6 | `code` 66, 67, 71–77, 85, 86 (rare in Phoenix) | `light_rain` | 0.5 |
| 7 | `code` < 51 and `windMph` ≥ 30 and `humidity` ≤ 30 (open-meteo has no dust code; this is a heuristic) | `dust` | clamp((windMph − 25) / 20, 0.3, 1) |
| 8 | `code` 45 or 48 (fog) | `cloudy` | 0.8 |
| 9 | `code` ≤ 3 and `tempF` ≥ 100 (≥ 97 when `prev` is `hot`) | `hot` | clamp((tempF − 95) / 20, 0.3, 1) |
| 10 | `code` ≤ 3 and `tempF` ≤ 60 (≤ 63 when `prev` is `cool`) | `cool` | clamp((65 − tempF) / 20, 0.3, 1) |
| 11 | `code` 3 | `cloudy` | 0.8 |
| 12 | `code` 2 | `cloudy` | 0.4 |
| 13 | anything else (0, 1, unknown codes) | `clear` | 0 |

`tempF` is kept as observed (rounded) for the chip and the log. The live observation never changes the game clock (§1.2).

### 3.4 When live weather is not available (CSP, offline, errors)
- The fetch is the app's existing one (`App.tsx` mount + `refreshLiveWeather`). `weatherService` already falls back to its `localStorage` cache (`as_live_weather_cache_v2`) and then to an `unavailable` state; a strict CSP that blocks `api.open-meteo.com`, an offline device or an HTTP error all end in one of those.
- **live** (`source: 'live_open_meteo'`) → send the observation, chip badge **Thật / Live**.
- **cached** (`source: 'cached'`) → send it with `source: 'cached'`, chip badge **Đã lưu {time} / Saved {time}** (the cache stores only a Phoenix clock time, so staleness is not judged; §14.2 Q8).
- **unavailable** → send nothing: the sim keeps its current weather (clear at the start); the chip says **"Không lấy được thời tiết · đang dùng Trời quang" / "No weather data · using Clear"** with **Thử lại / Retry** and **Chọn hiệu ứng / Pick a look**. No error dialog, no console error from the simulator itself.
- `navigator.onLine === false` → the view does not ask for a refresh; it uses whatever the app holds.
- **Refresh cadence:** while the mode is Live and the page is visible, the view asks the app to refresh every 15 real minutes (open-meteo updates `current` every 15 min); a new observation is sent only when its mapped state, intensity (to 0.05) or `tempF` (to 1 °F) differs from the last one sent.

---

## 4. Weather in the simulation (M23)

### 4.1 Purity and where the code lives
- `src/sim/weather.ts` (pure): `WEATHER_IDENTITY`, `modsFor(content, id)`, `blendMods(a, b, t)`, `currentWeather(state, now)` (current id, ramp source and progress), `fromObservation(obs, prev, liveCfg)`, `seasonalTimeline(template, rng, now, horizonSec)`, `wetnessStep(wetness, raining, dtSec, cfg)`.
- Content `src/content/weather.json`, parsed by `parseWeather` in `src/sim/content.ts` (errors name the path) and passed in as `SimContent.weather`. All numbers in it are editable.
- The sim never fetches, never reads the wall clock and never imports `weatherService`. Live data enters only as a `set_weather` command recorded in the command log.

### 4.2 Commands, inputs, streams

```ts
export interface WeatherObservation { code: number; tempF: number; windMph: number; humidity: number; source: 'live' | 'cached'; observedAt: string /* display only */ }
export type WeatherCommand =
  | { kind: 'fixed'; id: WeatherId; intensity?: number; tempF?: number; rampSec?: number }   // the player's pick (rampSec default 60)
  | { kind: 'live'; obs: WeatherObservation; rampSec?: number }                              // mapped with fromObservation (default 300)
  | { kind: 'seasonal'; season: SeasonId; horizonSec?: number }                              // draws from the weather stream now
  | { kind: 'timeline'; points: WeatherPoint[] };                                            // scripted
export type SimCommand = /* v5/v6 … */ | { type: 'set_weather'; weather: WeatherCommand };
```

- `set_weather` is a top-level command like `set_inputs` (not a `PlayerAction`), allowed in any session and while playing any role; it is applied between ticks at `clock.now` and recorded in the command log with its full payload, so `replay(content, inputs, seed, commandLog, untilSec)` reproduces live weather byte for byte.
- Any `set_weather` replaces the current schedule. A command whose resulting state, intensity and `tempF` equal the current ones is applied silently (no event).
- **New RNG stream `weather`** (`STREAM_NAMES` gains it; forked by name, so no existing stream shifts). It is consumed **only** by `seasonalTimeline` (input mode `seasonal` at start, or a `seasonal` command), exactly `template.draws` numbers per generation. Fixed, timeline and live weather draw nothing. Lightning, rain drops, plane schedules and walker choices are render-only and use the visual RNG.

### 4.3 Tick order (amends v6 §8.6)
(1) jobs, (2) breaks, (3) rotation, **(3a) weather: advance the schedule, update the ramp and `wetness`, open or close the patio**, (4) arrivals, (5) lane, (6) seating/patience, (7) dispatch (incl. restock, §4.6), (8) couple update, (9) samples.

### 4.4 Modifiers per state (`weather.json` `states.<id>`; clear is the identity)

| State | `arrivalScale` | `channelScale` drive_thru / walk_up / dine_in | `indoorShift` | patio | menu `tagScale` (× weight) | `weightBy` (zero-base items) | `drinkChanceScale` | `restockEvery` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `clear` | 1 | 1 / 1 / 1 | 0 | open | — | hot drinks 0 | 1 | — |
| `hot` | 0.9 | 1.25 / 0.8 / 0.95 | +0.25 | open | iced 1.6, juice 1.6, beer 1.4, soup 0.6, light 1.2 | hot drinks 0 | 1.35 | 8 |
| `cloudy` | 1.0 | 1 / 1 / 1.05 | 0 | open | soup 1.15 | hot drinks 0.3 | 1 | — |
| `light_rain` | 0.9 | 1.3 / 0.75 / 0.95 | +0.3 | closed | soup 1.6, hearty 1.15, iced 0.8 | hot drinks 0.8 | 1.05 | — |
| `monsoon` | 0.75 | 1.45 / 0.55 / 0.85 | +0.5 | closed | soup 1.9, hearty 1.2, iced 0.7, beer 0.8 | hot drinks 1.2 | 1.0 | — |
| `dust` | 0.55 | 1.15 / 0.4 / 0.5 | +0.5 | closed | iced 1.1, juice 1.2 | hot drinks 0 | 1.0 | — |
| `cool` | 1.0 | 0.95 / 1.05 / 1.1 | −0.1 | open | soup 1.5, hearty 1.2, iced 0.6, juice 0.8, beer 0.8 | hot drinks 1.0 | 1.1 | — |

How they apply (each through one helper, so clear never touches the existing arithmetic):
- **Arrivals:** `decideArrival` uses `perHour × arrivalScale`.
- **Channels:** the channel weights (`channelSplit` or the archetype's) are multiplied by `channelScale` before `orders.weighted`.
- **Seating preference:** `prefersArea = seating.next() < clamp(indoorShare + indoorShift, 0, 1) ? 'indoor' : 'patio'` (still exactly one draw).
- **Patio closed:** patio tables are not offered to new parties; a party that prefers the patio takes an indoor table, or waits for one by the v5 rules (patience applies). Parties already seated on the patio stay and finish (the render shows them under the sail with umbrellas). Event `patio_closed` / `patio_opened`.
- **Menu tags:** `menu.json` items gain optional `"tags"` from the closed set `iced`, `juice`, `hot_drink`, `soup`, `beer`, `hearty`, `light` (unknown tags fail `parseMenu`). A main's weight in the dish mix and a drink's weight inside its class are multiplied by the product of the state's `tagScale` for its tags. Items with base weight 0 (the new hot drinks, §4.5) use `weightBy[state]` instead. Tagging: iced coffees, trà đá, trà tắc, nước mía, sinh tố → `iced`; nước ép cam/thơm → `juice`; phở, bún bò Huế → `soup`; claypots, cơm tấm → `hearty`; gỏi cuốn, bún thịt nướng → `light`; bia lon, bia tươi → `beer`; hot coffee and tea → `hot_drink`.
- **Drink chance:** the `wants < drinkChance × addOnScale × drinkChanceScale` test (still the same four `drinks` draws).
- **Blending during a ramp:** every numeric modifier is `a + (b − a) × t`; the patio flag follows §3.2.
- **Identity short-circuit:** each helper returns its input unchanged when the blended modifiers equal `WEATHER_IDENTITY` (checked once per tick, cached), so the default run executes the same floating-point operations as before.

### 4.5 Two hot drinks (game only, `menu.json` + `recipes.json`)

| Item (vi / en) | Id | Price (placeholder) | Class | Recipe | Base weight |
| --- | --- | --- | --- | --- | --- |
| **Cà Phê Sữa Nóng / Hot Vietnamese milk coffee** | `g-ca-phe-sua-nong` | 5.25 | coffee | `brew` 30/240 → `finish` 30 (drinks) | 0 (`weightBy`) |
| **Trà Nóng / Hot tea (pot)** | `g-tra-nong` | 2.00 | tea_juice | `pour` 15/60 (bar) | 0 (`weightBy`) |

They are on the Thực đơn panel and orderable by the player in any weather; AI guests only choose them through `weightBy`. **Placement rule for the golden:** in their class lists (and in `ctx.dishIds`) they go **before** the last existing item, never last, because `rng.weighted` falls back to the last index on a rounding edge; zero weights never change a pick otherwise.

### 4.6 The cooler restock beat (hot weather)
- `recipes.json` `service.restock`: `{ "name": "restock", "role": "front", "station": "bar", "handsSec": 45, "label": { "vi": "Bổ sung đá & nước", "en": "Restock ice & drinks" } }`.
- When the state's `restockEvery` is set, every `restockEvery` (8) drinks tagged `iced`, `juice` or `beer` served since the last restock create one **restock task** (at most one open). The AI front person does it when no guest-facing task is eligible (lowest priority, like bussing); the walk goes back door → bar (render: `walk_carry_tray` with a crate prop, then `pack_bag` at the fridge).
- Playing the cashier: a prompt **Bổ sung đá / Restock** (dock icon in phone mode); `PlayerAction { kind: 'restock' }` (cashier only; reject `nothing_to_restock`); normal assist timer. Owner: AI.
- Events `restock_started { staff }`, `restock_done { staff, by: 'ai' | 'player' | 'assist' }`. In clear weather the counter never runs, so nothing changes.

### 4.7 Wetness
`wetness` (0–1, sim state, snapshot only): rises by `1/300` per game-s while the current state is `light_rain` (cap 0.6) or `monsoon` (cap 1), falls by `1/1200` per game-s otherwise. It gates the patio reopening (< 0.3) and drives the render's wet roads and puddles, so puddles dry the same way in every replay.

### 4.8 Events, snapshot, report

```ts
| { type: 'weather_changed'; from: WeatherId; to: WeatherId; intensity: number; tempF: number; rampSec: number; cause: 'timeline' | 'seasonal' | 'player' | 'live' }
| { type: 'patio_closed' } | { type: 'patio_opened' }
| { type: 'restock_started'; staff: StaffId } | { type: 'restock_done'; staff: StaffId; by: 'ai' | 'player' | 'assist' }
SimSnapshot += { weather: { id: WeatherId; from: WeatherId | null; t: number /* ramp 0..1 */; intensity: number; tempF: number; cause: 'start' | 'timeline' | 'seasonal' | 'player' | 'live';
                            wetness: number; patioOpen: boolean; next: { atSec: number; id: WeatherId } | null; restockOpen: boolean } }
SimReport += { weather: { timeline: { atSec: number; id: WeatherId; cause: string }[]; secondsBy: Partial<Record<WeatherId, number>>;
                          patioClosedSec: number; restocks: number; drinksByTag: { iced: number; juice: number; hot_drink: number; beer: number }; soups: number } }
PlayerPrompt.kind gains 'restock'; RejectReason gains 'nothing_to_restock'; roles.json gains its vi/en text.
```

No weather event is emitted for the starting state; the start appears in the snapshot (`cause: 'start'`) and the report. Optional fields are omitted, not `undefined`.

### 4.9 Golden hashes: exactly what happens
- **`tests/sim/fixtures/default-log.sha256` does not change.** `DEFAULT_SIM_INPUTS.weather` is fixed clear: identity modifiers (short-circuited), no `weather_changed` / patio / restock events, no draw from the `weather` stream, the patio stays open, `wetness` stays 0. The two new zero-weight drinks sit before the last item of their classes and are never chosen. Snapshot and report fields are not part of the hash.
- **`tests/sim/fixtures/story-log.sha256` does not change.** `ambientInputs()` keeps weather fixed clear. The app's Live and chosen weather reach the story shop as runtime `set_weather` commands, which the golden run does not send.
- **A third golden, `tests/sim/fixtures/weather-log.sha256`, is recorded once in M23** (its own commit): `ambientInputs()` with `weather: { mode: 'seasonal', season: 'summer_monsoon', horizonSec: 7200 }`, couple and rotation as in the story golden, seed 2026, 2 game hours. It guards the weather stream, the ramps, the patio, the restock and the drink mix.
- A change to any of the three files in any other step means **stop and ask Son**. M23's DoD runs the golden test before and after each step.

---

## 5. Weather in the render (M23 sky tint; M24 everything else)

### 5.1 Principles
- The render reads `snapshot.weather` (state, ramp, intensity, wetness, patio) through the bridge; it never sends weather back except the commands the HUD sends on the player's choice.
- A pure **`src/diorama/weather/look.ts`** `weatherLook(weather, sun, tier, reduced, flashes)` returns every number the effects need (sky tint, sun and hemi scale, fog colour and density, rain count and slant, wetness, puddle opacity, umbrella share, walker scale, traffic speed scale, headlights, steam scale, misters, fans, cloud/dust-wall/bolt visibility, shimmer). Unit-tested per state × tier × reduced motion; the effect modules only apply it.
- Everything the GPU needs exists from load: the fog object (`FogExp2`, density 0), the wet/fog shader chunks in the toon factory, the rain mesh, the puddle mesh and the umbrella `InstancedMesh` are created once and switched by uniforms or `visible`, never added or removed (no shader recompiles; the v5 light rule extended to fog).
- With weather `clear`, every new uniform is at its neutral value and the frame is pixel-identical to before; the existing visual baselines must not change in M23 or M24 (if a GPU rounding difference appears, re-baseline once with a note and side-by-side images).

### 5.2 Per state and tier

| Effect | Saver | Low | Medium | High | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Sky gradient + sun/hemi tint (`skyLookFor(sun, tint)`, palette tokens) | yes | yes | yes | yes | same (no animated clouds) |
| Fog (`FogExp2`, dust/cool/monsoon) | yes | yes | yes | yes | same |
| Wet ground (toon `uWet` darkening + sheen on up-facing surfaces below 0.5 m, outside the restaurant footprint) | yes | yes | yes | yes | same |
| Wet reflections at night (up to 8 light positions from `LIGHT_*` and the sign/neon, stretched toward the camera) | — | — | yes | yes | static (no shimmer) |
| Rain streaks (one GPU-animated mesh, §5.3) | — | 500 | 1 000 | 1 800 | frozen, 50 % count |
| Splashes (shared particle pool `splash`, ≤ 24) | — | — | — | yes | off |
| Puddles (`SM_puddles`, opacity from `wetness`) | — | yes | yes | yes | same |
| Lightning (§5.4) | sky glow only, soft | soft | soft / full | soft / full + bolt | never flashes |
| Dust motes (pool `dust`, ≤ 48) + dust wall at onset (`SM_haboob`) | — | — | motes + wall | motes + wall | static motes, no wall motion |
| Cloud puffs over the backdrop (`SM_clouds`) | — | — | yes | yes (slow drift) | no drift |
| Heat shimmer near the horizon (post pass) | — | — | — | yes | off |
| Patio misters (existing `mist` emitter) | — | yes | yes | yes | static puffs (existing rule) |
| Umbrellas on outdoor walkers (one `InstancedMesh` on the hand socket) | — | 6 | 12 | 16 | same, no sway |
| Walkers and passers outside (× `walkerScale`: hot midday 0.6, light rain 0.6, monsoon 0.2, dust 0.1) | 0 | × scale | × scale | × scale | same |
| Ambient traffic speed (rain 0.8, monsoon 0.7, dust 0.6) and headlights on in rain/dust/heavy cloud | lights only | yes | yes | yes | same |
| Wipers (played car and the lane-head car only) | — | — | yes | yes | static |
| Kitchen steam scale (cool/rain ×1.8, hot ×0.6) | — | yes | yes | yes | static puffs |
| Dining-room ceiling fans spinning in heat (`SM_fan_*`, interior and follow views only) | — | — | yes | yes | not spinning |
| Fogged shop glass in cool/rain (`M_glass` tint uniform) | yes | yes | yes | yes | same |

### 5.3 Rain
- `src/diorama/weather/rain.ts`: one `InstancedMesh` of a thin vertical quad (2 triangles), instance attribute = a fixed random point in a unit box (visual RNG, created once at the High count; lower tiers set `count`). The vertex shader maps the unit box onto the **visible volume** (orthographic overview: the ground rectangle the camera shows plus 10 %; perspective views: a 30 m box around the camera target), animates the fall with `fract(y0 − time × speed)` and slants by the wind. One time uniform per frame, no CPU per drop, **one draw call**, no shadows, depth-tested, not depth-written, cream at 30–45 % alpha.
- It never rains indoors: the shader discards drops inside the restaurant footprint box (uniform from the `SM_roof_cutaway` bounds) when the roof is cut away, and the interior view clamps the volume to outside the walls.

### 5.4 Lightning and flashes (accessibility first)
- `src/diorama/weather/lightning.ts` (pure, tested): a strike schedule from the visual RNG in **real** time (one strike every 8–25 s while `monsoon` with intensity ≥ 0.6; never two within 8 s), each with an envelope (rise ≥ 120 ms, decay 500–700 ms, at most one secondary flicker 180 ms later in `full`).
- Setting **Chớp sáng / Lightning flashes** (Cài đặt and the weather panel): `soft` (**default**: the sky gradient and the hemisphere light brighten by at most +25 % relative luminance with the slow envelope, no secondary flicker, no bolt on Low), `full` (up to +45 %, the bolt quad `SM_bolt` on the backdrop for one envelope on Medium/High), `off` (no luminance change at all; a static bolt glyph on the weather chip and the log line "Có sấm chớp" show the storm). **`prefers-reduced-motion` forces `off`.**
- In every mode: never more than one flash in any 4-second window (well under the WCAG 2.3.1 limit of three per second), the flash never covers the HUD or turns the screen white (only the sky gradient and the scene light change), no red flash.
- Thunder (§6) follows 0.8–3 s after each strike; with flashes off it still rumbles softly unless sound is off.

### 5.5 Dust storm, clouds, heat, cool
- **Dust:** fog colour from the palette (terracotta/ochre), density ramps 0 → 0.025 × intensity; sun ×0.35 tinted orange; `SM_haboob` (a curved wall quad on the far horizon, glow-free toon) rolls in from the south-east during the first 25 % of the ramp, then hides; motes in the pool; walkers almost gone; drive-thru cars keep their headlights on.
- **Cloudy:** `SM_clouds` (6–8 soft puffs, ≤ 1 000 triangles, `M_sail`-style soft material) above the backdrop; drift 0.3 m/s on High only.
- **Hot:** sun ×1.15 whiter, sky top paler; High: a gentle vertical-wobble post effect limited to the band above the horizon; misters on; staff idles add `wipe_brow` (existing clip) one in four times; drink cups gain a frost tint.
- **Cool:** ground haze (fog 0.004) until 12:00 game time; steam ×1.8 from soup pots, claypots and hot drinks; fogged glass.

### 5.6 The kitchen and the shop
- Steam (`shopFx` emitters) scales with `steamScale`; soup pots steam more in cool and rain (more phở is being cooked anyway).
- Heat: two ceiling fans in the dining room (`SM_fan_blades`, one node, spun by rotation, interior and follow views only), `wipe_brow` idles, the restock walk (§4.6).
- Rain and storms: the door mat darkens (wet uniform), guests stop under the awning before the door (`SPOT_door_shelter`, walk-in guests pause 1–2 s and fold their umbrella: the umbrella instance hides), the patio stands empty with tilted chairs (a static `SM_patio_closed` variant shown while the patio is closed; the sail stays).
- Every visible change has an activity-log line on the sim event that causes it ("Trời chuyển mưa — hiên ngoài tạm đóng, khách vào trong quán.").

### 5.7 Roads and the street
- Wet asphalt, sidewalks and parking (wet uniform), `SM_puddles` at layout positions `weather.puddles` (lane edges, crosswalks, parking stalls, the sidewalk in front of the stores), puddle opacity = `wetness`.
- Night reflections: neon, street lights, the sign and the city glows streak on the wet ground (Medium/High).
- Umbrellas (one `InstancedMesh`, generic two-tone canopies from the palette, no logos) on outdoor walkers and walk-in guests until they reach the door.
- Fewer people outside (`walkerScale`), ambient traffic slower, headlights on, wipers on the played and the lane-head car, tyre splashes on High.
- Dust: visibility drops with fog; the airport (§9) goes quiet.

### 5.8 Sky preview at night
The weather panel's **Xem ban đêm / Preview at night** toggle makes the render use a fixed 21:30 sun for the sky, lights and glows only (render-only override; the sim clock, the HUD clock and the event log are untouched; a small moon badge on the chip shows it is on). It resets when the panel's session ends or the toggle is switched off.

---

## 6. Audio (M24)
- `soundService` gains one method, **`setWeatherBed({ rain, wind, dust, heat })`** (0–1 each), and one cue, **`thunder`** (`Cue` union, `CUE_GAP_MS.thunder = 4000`). Everything is synthesised from the service's existing noise buffer and oscillators (no audio files, nothing new to license): rain = high-passed white-ish noise with a slow amplitude flutter; wind = band-passed brown noise with a sweeping centre; dust = wind plus a gritty high band; heat = a faint, slow two-tone shimmer at midday; thunder = a low brown-noise burst with a falling low-pass and a long tail, gain by distance.
- It follows the existing rules: muted until the person taps once, the existing mute and volume, silent above `MAX_CUE_SPEED`, nothing while the tab is hidden. The street bed (`startAmbience`) ducks by 30 % under heavy rain.
- `sceneAudio.ts`: `weather_changed` → no cue (the bed fades over the ramp); `restock_done` → `lidClink`.
- Sound off is always complete: every weather change and every strike also has a log line or a chip state.

---

## 7. HUD: the weather chip and panel (M23; the phone layout too)

### 7.1 Desktop and tablet
- **`Hud/WeatherChip.tsx`** in the clock bar (and the fullscreen top bar): lucide icon for the state (`Sun`, `ThermometerSun`, `Cloud`, `CloudDrizzle`, `CloudLightning`, `Wind`, `ThermometerSnowflake`; a moon badge at night or in preview), temperature, short label and a source badge — e.g. **☀ 41 °C · Nắng gắt · Thật** / **☀ 106 °F · Scorching · Live**. Units: °C when the UI is Vietnamese, °F in English (Cài đặt → **Đơn vị nhiệt độ**: tự động / °C / °F); the tooltip shows both. During a ramp the chip shows the destination with a small arrow ("→ Giông").
- It is a `<button>` with `aria-label` "Thời tiết: Nắng gắt, 41 độ C, dữ liệu thật" and opens **`Hud/WeatherPanel.tsx`** (popover, focus trapped, Escape closes):
  - **Chế độ / Mode:** **Trời quang / Clear** · **Thời tiết thật ở Phoenix / Live Phoenix weather** · **Một ngày theo mùa / A day of the season** (season select: Mùa mưa hè · Hè khô · Đông · Xuân) · **Chọn hiệu ứng / Pick a look** (a 4 × 2 grid of the seven states with icons). Each choice sends one `set_weather` command.
  - **Hôm nay ảnh hưởng gì / What it changes today:** 2–4 plain-language lines from the current modifiers ("Khách thích đồ uống đá", "Hiên ngoài tạm đóng vì mưa", "Ít khách đi bộ", "Nhiều xe vào làn hơn").
  - **Sắp tới / Coming up:** the next scheduled change ("15:40 · Bão bụi") when there is one.
  - **Chớp sáng** (soft / full / off; shows "Tắt vì giảm chuyển động" when reduced motion forces it), **Xem ban đêm** toggle, **Thử lại** when live data is unavailable.
  - Attribution line **"Dữ liệu thời tiết: Open-Meteo"** (the free tier requires it; also in the Credits panel).

### 7.2 Phone mode (minimal, v6 §11.4 rules)
- No text chip: a 24 px weather icon sits **inside** the existing top-right clock chip (`[☁ 12:05 · 8×]`), adding no new cluster and nothing in the central 60 % box (A32 still holds).
- Tap the icon (or ≡ → **Thời tiết**) → the panel as the **right drawer** (40 % width), same content, mode list first.
- A weather change shows no toast in phone mode: the icon gets a 2 s outline pulse (a static outline in reduced motion) and the log gets the line.

### 7.3 Log, prefs, rehearsal
- Activity-log lines (vi/en) for `weather_changed` ("Trời chuyển Giông mùa mưa"), `patio_closed` / `patio_opened`, `restock_*`, live fetch results ("Đã cập nhật thời tiết Phoenix: 104 °F, nắng gắt"), lightning when flashes are off ("Có sấm chớp").
- `Hud/prefs.ts` gains `weatherMode: 'clear' | 'live' | 'seasonal' | 'pick'` (**default `live`** for the story shop; §14.1 D3), `weatherPick: WeatherId` (default `monsoon` for the first pick), `weatherSeason: SeasonId` (default `summer_monsoon`), `tempUnit: 'auto' | 'C' | 'F'`, `flashes: 'soft' | 'full' | 'off'`. The night preview is not stored.
- Rehearsal form: **Thời tiết** select (Trời quang · each state · each season) feeding `inputs.weather`; the rehearsal report gains a **Thời tiết** block (timeline, patio-closed minutes, restocks, iced vs hot drinks, soups) with the English toggle. Rehearsal default: clear.

---

## 8. More stores on the street (M25)

### 8.1 How they fit a single-corner diorama
The camera looks north (yaw 0, pitch 50), so shop fronts that face **south** read in the overview, as the neighbours already do. Two short extensions of the north side of Main Street, both invented (not traced from any map; OSM stays the only real-data source and is not used for these blocks):

```
 north ↑                     (mountain backdrop, airport notch on the NE horizon §9)
   home casita (§2.3)        tire shop C            far bldg
   ┌──┐                       ┌────┐
   └──┘ ║ Side St ║   laundromat A   [ AS restaurant ]   boba B   ┊ EAST BLOCK (new, slab +18 m east)
 WEST  ║          ║               patio                          ┊ ┌jewelry┐┌phones┐┌──cinema──┐
 BLOCK ║          ║                                              ┊ └───────┘└──────┘└──marquee─┘
 [pub+patio]═══════════════════════ Main Street ════════════════════════════════════════════════
```

- **East block:** the ground slab, Main Street, its sidewalk and median extend east from x = 64 to **x = 82** (`slab.max[0]`, `streets.main.span[1]`); the pan limits follow the ground bounds automatically. Stores from west to east, fronts on Main Street's north sidewalk (sidewalk edge y = −27):
  - **Jewelry** — x 37–44, y −24…−12, h 3.6.
  - **Phone store** — x 45.5–55, y −24…−10, h 4.0.
  - **Cinema** — x 57–79, y −25…−6, h 8.0, a marquee over the entrance (x 61–75) and a vertical blade sign at the south-east corner.
- **West block:** west of Side Street (its west sidewalk ends at x = −53):
  - **Pub** — x −67…−58, y −24…−9, h 4.2, with a fenced **patio** on its east side (x −58…−53.5, y −24…−12: three tables, string lights, a heater).
- The layout file gains a `city` block (§8.5); the Blender agent checks fit in preview renders and may move things inside the same blocks.

### 8.2 The stores (fictional names; all text generated into the signs atlas)

| Id | vi / en (placeholders, §14.2 Q1) | Look | Light life | Hours (game time) |
| --- | --- | --- | --- | --- |
| `cinema` | **Rạp Hoàng Hôn / Sunset Cinema** | tall adobe box, stepped parapet, marquee with chasing bulbs, two poster cases, a ticket booth | showtime crowds (walkers to the door ±15 min around 13:00, 16:00, 19:00, 21:30), marquee lit at dusk; busier in heat and rain (people want air-conditioning) | 12:00–23:30 |
| `jewelry` | **Tiệm Kim Hoàn Ngọc Sa / Desert Pearl Jewelry** | cream stucco, deep window with a lit display case, small brass awning | a few glints in the window (shared particle pool), one browser now and then | 10:00–19:00 |
| `pub` | **Quán Bia Xương Rồng / Saguaro Pub** | timber front, warm windows, patio with string lights | patio patrons from 16:00 (seated ambient characters, cups and glasses without marks), louder at night; patio empty in rain, dust and storms | 15:00–01:00 |
| `phones` | **Hộp Sáng / Bright Box** — "Điện thoại & phụ kiện / Phones & gadgets" | an ordinary desert-palette shopfront like its neighbours: striped awning, two display windows with plain dark slabs and a glowing screen wall, an original sign glyph (a rounded square with a spark) | a couple of people looking at phones (`check_phone`), screen wall glow at night | 10:00–21:00 |

Closed stores turn their window glows off by intensity; open stores glow at dusk. Opening hours, showtimes, film titles and the store texts live in `src/content/city.json` (§8.5).

**Marquee films (fictional, placeholders):** "Mùa Mưa Sa Mạc / Desert Monsoon", "Bánh Mì Lúc Nửa Đêm / Midnight Bánh Mì", "Xương Rồng Biết Hát / The Cactus Who Sang", "Ngôi Sao Trên Hiên / Stars over the Patio". Titles are invented and contain no real film, studio or rating marks.

### 8.3 The "Apple store" request
The Apple name, the apple logo and the look of Apple's stores (glass-cube or all-glass façades, long pale-wood tables, a centred backlit logo) are trademarks and protected trade dress; they cannot appear in the game, in text, art or layout. The phone store is therefore the original **Hộp Sáng / Bright Box**: a generic phones-and-gadgets shop built from the same kit as the other neighbours, with plain unbranded devices. No shipped string, texture or node name contains "Apple" or "iPhone" (a build test greps the bundle, `public/models/*.json` and the generated sign texture list). Son may pick another name (§14.2 Q1).

### 8.4 Assets and Blender work (`tools/blender/city.py`, new; called from `build_corner.py`)
- **Two detail levels per store:**
  - **Base shell** (`zone: far`, no merge group): footprint box, parapet, roof units, sign band, door and window recesses; **merges into the existing static groups (+0 draw calls)**; ≤ 5 000 triangles for all four stores.
  - **Extra detail** (`zone: far`, `detail: extra`, `merge_group: city_east` / `city_west`): window frames, awnings, marquee frame and bulbs base, poster cases, display case, screen wall frame, patio fence, tables and heater, planters, a bike rack, two street lamps; ≤ 25 000 triangles for both blocks; receive shadows only (no casting).
- **Signs:** store names, the marquee titles and the poster art are drawn by `textures.py` into the existing signs atlas (DejaVu Sans, diacritics test string checked) and placed as quads in the **existing `SM_neighbor_signs` node** (+0).
- **Glows:** window glows, the jewelry case light, the screen wall and the pub string lights go into the **existing `SM_glow_street` node** (+0, follows the night amount); the cinema's chasing bulbs are a separate **`SM_glow_marquee`** (Medium/High only, night only).
- **Markers** (exported to `spots.json`, listed in `required_names.json`): `SPOT_city_cinema`, `SPOT_city_jewelry`, `SPOT_city_pub`, `SPOT_city_phones` (hotspots, at the sign), `SPOT_city_door_<id>` (walker destinations), `SPOT_city_pub_seat_1…4` (seated patrons, `area: patio`), `SPOT_cam_city` (camera framing anchor, see §8.6). Paths `PATH_city_east` and `PATH_city_west` (sidewalk walker lanes) in `paths.json`.
- **Street furniture:** two extra streetlights (`LIGHT_` markers are **not** added — no new point lights; their glow heads join `SM_glow_street`), a crosswalk at the cinema, bus-stop bench (reuse `props.py` kit).
- **Rules:** original geometry only, palette swatches, chunky bevels, ink outlines (v4 §2). No logos, no brand marks, no traced storefronts, no real chain names. `validate_names.py` checks the new markers and that every `detail: extra` mesh has a `merge_group`.
- **Budgets (Blender report):** `env_corner.glb` ≤ +120 KB optimised for the city; plain twin ≤ +0.5 MB; base shell triangles ≤ 5k, extra ≤ 25k.

### 8.5 Content: `src/content/city.json`

```json
{
  "version": 1,
  "note": "Fictional stores and flights around the corner (v6.1 8, 9). Names, hours, films and flights are placeholders Son may edit. No real brands.",
  "stores": [
    { "id": "cinema", "vi": "Rạp Hoàng Hôn", "en": "Sunset Cinema", "kind": { "vi": "Rạp chiếu phim", "en": "Cinema" },
      "hours": [720, 1410], "spot": "SPOT_city_cinema", "door": "SPOT_city_door_cinema",
      "showtimes": [780, 960, 1140, 1290], "films": [{ "vi": "Mùa Mưa Sa Mạc", "en": "Desert Monsoon" }],
      "weatherBias": { "hot": 1.6, "light_rain": 1.5, "monsoon": 1.3, "dust": 0.5 } }
  ],
  "walkers": { "perStoreWeight": { "cinema": 3, "pub": 2, "phones": 1.5, "jewelry": 1 }, "enterSec": [20, 90] },
  "flights": [
    { "id": "f1", "to": "SGN", "vi": "TP. Hồ Chí Minh", "en": "Ho Chi Minh City", "via": "LAX", "dep": 785, "gate": "B3", "home": "vn" }
  ]
}
```

`hours`, `showtimes` and `dep` are minutes since local midnight. `src/story/city.ts` (pure, tested) parses it (`parseCity`, errors name the path) and answers `storeOpen(store, gameSec)`, `walkerWeights(stores, gameSec, weather)`, `departures(flights, gameSec, weather)` (§9.3).

### 8.6 Store life in the render
- **Walkers:** the ambient passer system (`crowd.ts`) gains destinations: a walker picks an open store by `walkerWeights`, walks `PATH_city_*`, "enters" (fades out at the door marker), and others leave the same way after `enterSec`. Counts come from the tier (`maxPassers` + the new `cityWalkers`: Saver 0, Low 0, Medium 2, High 4) × the weather `walkerScale`.
- **Pub patio patrons:** up to `cityWalkers` seated characters at `SPOT_city_pub_seat_*` from 16:00 while the pub's patio is open (it closes with the same weather rule as the AS patio); `sit` and `drink` clips; glasses without marks.
- **Night:** window glows by opening hours and the night amount; the marquee chases on Medium/High (static lit bulbs on Low and Saver and in reduced motion).
- **Jewelry glints:** ≤ 8 `glint` points in the shared particle pool, Medium/High, every 2–5 s; static in reduced motion.
- **Hotspots and info cards:** tapping a store opens a small DOM card (`Hud/StoreCard.tsx`; phone: right drawer) with its name, kind, open/closed and hours, and for the cinema today's showtimes and films, for the pub "Giờ vui vẻ 17:00–19:00" and the patio state. `HotspotId` gains `cinema | jewelry | pub | phones`; every one also appears in the hot-spot list ("Phố / Street" group) and the phone ≡ menu.
- **Camera:** a preset **"Thành phố / City"** (orthographic, frames the AS lot plus both blocks and the airport notch, from `SPOT_cam_city` bounds) joins the camera bar and the phone camera cycle; the default framing is unchanged.
- **LOD and culling:** the two `merge_group` meshes are separate objects with their own bounds, so the frustum culls them when off screen; they are hidden on Saver and Low (`QualitySettings.cityDetail: 'base' | 'extra'`). The base shells are always drawn as part of the existing merged groups.

---

## 9. The Phoenix airport (M26)

### 9.1 Placement (fictionalized)
Phoenix Sky Harbor is a few kilometres east of downtown; in the diorama it sits on the **north-east horizon** so the default camera can see it — a stylised placement, not a map. The nearest mountain backdrop layer (y = 62) gets a low notch over x 34–90 (height ≤ 4 m) and the airport fills it at y 64–72:
- a runway strip along x 36–90 at y 66 with edge lights (glow quads in `SM_glow_street`, +0), a taxiway, apron;
- a low terminal (x 44–60, y 68–72, h 6) with a curved roof and three gates, a control tower (x 64, y 69, h 16) with a lit cab at night, two hangars;
- three parked planes at the gates (static, merged);
- a text label on the terminal roof edge: **"PHOENIX SKY HARBOR"** in the signs atlas (place name as plain text; no airport logo or real signage), and the HUD calls it **"Sân bay Phoenix (Sky Harbor)" / "Phoenix airport (Sky Harbor)"**.
All of it is `zone: far` and merges into the existing groups (+0 draw calls), ≤ 4 000 triangles. Marker **`SPOT_airport`** (the hotspot), curves **`PATH_flight_takeoff`** and **`PATH_flight_landing`** (3D, with altitude: the takeoff rolls east and climbs north-east out of frame; landings come in from the west) in `paths.json`.

### 9.2 Planes
- One plane model (`SM_plane`, ≤ 600 triangles, generic narrow-body: cream fuselage, terracotta tail band, no airline name, logo or livery) in `props.glb`. Moving planes are **one `InstancedMesh`**: Saver 0, Low 1, Medium 2, High 3 at once (+1 draw call from Low up).
- Schedule: every flight in `city.json` takes off at its `dep` (game time, plus its weather delay), and ambient arrivals/departures fill gaps every 20–40 game-min (visual RNG). Takeoff = 12 s roll + climb along `PATH_flight_takeoff`, scaled with game speed but never faster than 4 s total (above that, planes are skipped). High: a blinking beacon point (pool `beacon`).
- **Weather:** `monsoon` and `dust` hold all departures (a ground stop: planes wait at the runway end, the board shows **Hoãn · thời tiết**); heavy cloud hides planes above 40 m; rain streaks pass in front.
- Reduced motion: no moving planes; one plane shown frozen in the climb while a departure is "now", others parked.

### 9.3 Departures board
- Tap the airport (or the hot-spot list entry **Sân bay**, or ≡ → **Bảng giờ bay**) → **`Hud/DeparturesBoard.tsx`**: a flip-board-styled DOM panel (desktop popover; phone right drawer; no flip animation in reduced motion) titled **"Khởi hành · Departures"**, showing the next 6 departures from `departures(flights, gameSec, weather)`: time, destination (vi/en + IATA city code), via, gate, status.
- Shipped fictional schedule (placeholders; connections are shown because there are no direct flights from Phoenix to Vietnam or Australia; no airline names or flight numbers):

| Time | Destination | Via | Gate | `home` |
| --- | --- | --- | --- | --- |
| 13:05 | TP. Hồ Chí Minh (SGN) / Ho Chi Minh City | LAX | B3 | `vn` |
| 15:30 | Hà Nội (HAN) / Hanoi | SFO | B5 | `vn` |
| 21:10 | Sydney (SYD) | LAX | B1 | `syd` |
| 23:40 | TP. Hồ Chí Minh (SGN) / Ho Chi Minh City | LAX | B3 | `vn` |
| 12:20 · 14:45 · 16:10 · 17:35 · 18:50 · 20:05 | Los Angeles (LAX) · Las Vegas (LAS) · San Francisco (SFO) · Denver (DEN) · Seattle (SEA) · Dallas (DFW) | — | A2–A8 | — |

- Status by game time: **Đúng giờ / On time** → **Đang lên máy bay / Boarding** (−30…−10 min) → **Đóng cửa / Gate closed** (−10…0) → **Đã cất cánh / Departed** (after takeoff) → row leaves the board 20 min later; **Hoãn · thời tiết / Delayed · weather** (+45 min, repeated while the hold lasts) during `monsoon` or `dust`. Pure and tested.

### 9.4 "Về Việt Nam" and "Bay đi Sydney" (a small UI-only moment)
- Rows with `home: 'vn'` carry a button **✈ Về Việt Nam**; rows with `home: 'syd'` carry **✈ Bay đi Sydney**. A tap opens `Hud/FlyCard.tsx`: an inline-SVG card (a plane over a stylised sun and sea, original line art, no map shapes) with **"Chuyến bay về Việt Nam đã cất cánh! Hẹn ngày về nhà." / "The flight home to Vietnam just took off! See you soon, home."** (Sydney: **"Bay đi Sydney thôi! Hẹn gặp lại." / "Off to Sydney! See you there."**), and a **bonus takeoff**: the render sends a plane down the runway now (reduced motion: the frozen climb plane appears). It also adds a log line.
- It is **UI and render only**: no `SimCommand`, nothing in the event log, the couple do not leave the shop. Texts are in `city.json` (`flyMoments`), original, generic, editable by Son (§14.2 Q3).

---

## 10. Performance budgets (additions to v6 §12)

Measured references (`tools/perf/results/smoke.json`, software GL, 390 × 844, 30 guests + 12 cars): **Low overview 93 draw calls, 308.5k triangles (shadow pass included)**. v5 baseline (`6b30259`): 77 / 99 / 105 draw calls (Low / Medium / High) at 11 characters. Caps stay those of v5 §12; v6 may add +2 to the overview. Headroom on Low ≈ 140 − 93 − 2 = 45.

| Item (overview, worst case: monsoon at night with the city and the airport in view) | Saver | Low | Medium | High |
| --- | --- | --- | --- | --- |
| Draw-call caps (unchanged) | ≤ 140 | ≤ 140 | ≤ 150 | ≤ 150 |
| …v6.1 weather may add (rain 1, puddles 1, umbrellas 1, one sky prop: clouds / dust wall / bolt 1, shimmer pass 1 on High) | +0 | +3 | +4 | +5 |
| …v6.1 city may add (`city_east` + `city_west` extra detail 2–4, marquee 1 at night) | +0 | +0 | +5 | +5 |
| …v6.1 airport may add (planes 1) | +0 | +1 | +1 | +1 |
| **v6.1 total** | **+0** | **+4** | **+10** | **+11** |
| Follow camera / interior: v6.1 may add (rain 1, puddles 1, umbrellas 1, fans 1 inside, wipers 1 for a played car) | +0 | +3 | +5 | +5 |
| Rain drops | 0 | 500 | 1 000 | 1 800 |
| Umbrellas / city walkers / moving planes | 0 / 0 / 0 | 6 / 0 / 1 | 12 / 2 / 2 | 16 / 4 / 3 |
| Particle pool (steam, mist, splash, dust, glint, beacon) | 192 | 192 | 192 | 256 |
| Colour-pass triangles added | ≤ +6k | ≤ +8k | ≤ +35k | ≤ +36k |
| FPS on the phone profiles (4× CPU; 390 × 844, A73 915 × 412, iPhone 17 874 × 402) in every view, worst weather, night | ≥ 30 (capped) | ≥ 30 (capped) | ≥ 30 (capped) | — |
| Added download | `env_corner.glb` ≤ +160 KB (city, airport, home, puddles, clouds), `props.glb` ≤ +20 KB (plane, fans), `chars_base.glb` ≤ +8 KB (umbrella, crate, `hug`, `cheek_kiss`); content JSON ≤ +25 KB raw; first interactive ≤ 6 MB (unchanged) | | | |
| Main thread | weather look + effects ≤ 0.3 ms/frame (only uniforms and `count` change); rain: one time uniform; walkers within the passer budget; departures and store cards render only on snapshot or input | | | |
| Sim | tick time ≤ +5 % vs the M22 default scenario (weather is a handful of multiplies per tick); snapshot < 16 KB with weather | | | |

Adaptive quality keeps working: the new `QualitySettings` fields (`weatherFx: 'min' | 'low' | 'full'`, `rainDrops`, `umbrellas`, `cityDetail`, `cityWalkers`, `planes`, `particlePool`) step down with the tier, so a phone that slows in a storm drops rain, city detail and planes first. `tools/perf/perf.mjs` gains `--weather <id>` and `--night`, and the cells "monsoon night overview", "dust overview", "city preset" on the phone viewports.

---

## 11. Accessibility
- **Flashes:** §5.4 (soft default, ≤ 1 flash per 4 s, sky-only, no red; reduced motion forces off; an explicit setting).
- **Reduced motion:** rain frozen at half count, no splashes, motes, drifting clouds, shimmer, fan spin, marquee chase, flip animation or plane motion; the closing beat and the bonus takeoff become cuts (§2.2, §9.4); the chip pulse becomes a static outline.
- **Equivalents:** every new scene interaction has a button or list entry: weather (chip and ≡ → Thời tiết), stores (hot-spot list "Phố" group), the airport (hot-spot list and ≡ → Bảng giờ bay), the closing beat (the closing card and the dock button **Về nhà**), restock (cashier card and dock).
- **Screen readers:** the chip's `aria-label` has state, temperature and source; weather changes, patio state, restocks, departures and fly moments are log lines (polite, throttled 2 s); the departures board is a real `<table>` with a caption.
- **Sound off:** every weather and city event has a visual and a log line.
- **Contrast:** chip, panel, board and cards ≥ 4.5:1 (Cream on Night ink, Night ink on Cream; the board's amber digits on Night ink checked).
- **Language:** new UI strings in `Hud/text.ts` (vi + en); content strings in `weather.json`, `city.json`, `menu.json`, `couple.json`, `roles.json`. The diacritics test string "Cơm niêu cháy giòn · Đơn đầu tiên · Ngon quá!" is checked on the weather chip, the panel, the store card, the departures board, the fly card and the day-end card.

## 12. Privacy, licensing, CSP
- **Weather data:** only the existing anonymous open-meteo request for the shop's fixed coordinates; no player location, no new hosts, `connect-src` unchanged. The observation enters the command log (memory only). The attribution "Open-Meteo" is shown in the weather panel and the Credits panel (`CREDITS.md` gains the line for the data source).
- **No real brands:** no Apple, iPhone, airline, cinema chain, jewelry, beer or wine brand in text, textures, node names or layout; no copied trade dress; planes have no liveries; films and stores are invented. Place names (Phoenix, Sky Harbor, SGN, HAN, SYD, LAX…) appear as plain text only.
- **No map products:** the new blocks, the airport and the home are invented; no Google Maps, Street View, 3D Tiles or satellite imagery as geometry, texture, tracing or positions.
- **Couple and day-end texts:** generic, original, nothing from the private letter; agents never open `src/config/giftLetter.ts`.
- **localStorage keys** (amends v6 §15): the v6 prefs plus `weatherMode`, `weatherPick`, `weatherSeason`, `tempUnit`, `flashes` in `mini_phoenix_prefs_v1`. The weather service keeps its own cache key, unchanged.
- **Strict CSP:** everything works without WebAssembly and without a Worker; when the CSP blocks open-meteo the §3.4 fallback applies. `build.spec.ts` (A20) gains: CSP build, Live mode, blocked fetch → chip shows the fallback, the sim runs clear, no uncaught error.
- Git LFS stays empty; all textures are generated by committed scripts; no audio files are added.

## 13. Risks

| Risk | Mitigation |
| --- | --- |
| A weather helper changes floating-point order and the default golden drifts | Identity short-circuit; zero-weight items never last in a list; golden test run after every M23 step; stop-and-ask rule |
| Rain overdraw is expensive on phone GPUs | Thin quads, alpha ≤ 45 %, no depth writes, tier counts, adaptive step-down drops rain first, measured in the "monsoon night" perf cell |
| Fog or wet uniforms force shader recompiles mid-game | Fog and shader chunks created at load with neutral values; only uniforms change |
| Lightning harms photosensitive players | Soft default, ≤ 1 flash / 4 s, sky-only, reduced motion forces off, explicit Off setting, tested envelope |
| Live weather flips between states every refresh | Hysteresis on hot/cool, dedupe of identical observations, 300 s ramps, 15-minute cadence |
| open-meteo has no dust code, so live haboobs are rare | Wind/humidity heuristic, documented; the player can pick Dust or a monsoon season day |
| CSP or offline breaks the chip | Cached → unavailable chain from the existing service; e2e in the CSP build |
| The city grows the triangle and draw-call bill | Base shells merged (+0), extras in two cullable groups hidden on Saver/Low, glows merged, signs merged, perf cells for the city preset |
| Brand or trade-dress problems ("apple store", airlines, cinema chains) | Original generic stores, a build grep for "Apple"/"iPhone", no liveries, Son reviews the names |
| The closing beat feels too much or too long | ≤ 20 s, Skip link, no zoom on the kiss, reduced-motion cuts, lines reviewable |
| Visual walkers or planes drift from the game clock at high speeds | Planes skipped above the speed limit; walkers are presentation only and never feed the sim |
| Scope creep into interiors of the new stores | Non-goal; info cards only |

## 14. Decisions and open questions

### 14.1 Decisions taken here (Son may override in review; nothing blocks the work)
1. **Weather is a sim input.** Seven states; night is a render look; `clear` is the identity default; live data and player choices arrive as recorded `set_weather` commands; season days come from a new `weather` stream.
2. **The three goldens:** default and story goldens unchanged; a new `weather-log.sha256` from M23.
3. **Story shop default weather = Live** (falls back to Clear when unavailable); rehearsal default = Clear.
4. **Demand effects** as in §4.4 (arrivals, channels, indoor preference, patio closure in rain/storm/dust, menu tags, drink chance); weather never changes how a finished order is judged.
5. **Two hot drinks** join the game menu (Cà phê sữa nóng $5.25, Trà nóng $2.00, placeholders), chosen by AI guests only through weather weights.
6. **A cooler-restock task** in the heat, done by the AI or the played cashier.
7. **Flashes default to soft**; reduced motion forces off.
8. **Units:** °C in Vietnamese, °F in English, switchable.
9. **Audio is synthesised** in `soundService` (one new method, one new cue); no files.
10. **Stores:** an east block (slab +18 m east: jewelry, phone store, cinema) and a west block (pub with patio), fronts facing the camera; base shells merged, extra detail cullable and off on Saver/Low; fictional names.
11. **The "apple store" is an original phone store**, "Hộp Sáng / Bright Box"; no Apple name, logo or store look.
12. **The airport sits on the north-east horizon** (a stylised placement), with planes as one instanced mesh, a fictional departures board with connections via LAX/SFO, and UI-only "Về Việt Nam" / "Bay đi Sydney" moments.
13. **The closing beat** (§2.2): AI partner opens when one of them is played; tap to accept with no time limit; ≤ 20 s at 1×; walk side by side (no hand-holding clip); a casita north-west across Side Street; a day-end card with New day / Report / Stay for the night street.
14. **Signature bánh mì** first on the board and the panel with a star; `bm-bbq-pork` shows as "Bánh Mì Thịt Nướng Than" in the game only (the kiosk keeps its name).

### 14.2 Open questions for Son
1. **Store names:** Rạp Hoàng Hôn / Sunset Cinema, Tiệm Kim Hoàn Ngọc Sa / Desert Pearl Jewelry, Quán Bia Xương Rồng / Saguaro Pub, Hộp Sáng / Bright Box — fine, or other names? (The Apple name, logo and store look cannot be used, §8.3.)
2. **Airport text:** may the HUD and the terminal say "Phoenix Sky Harbor" (a real place name as plain text, no logo)? (Placeholder: yes.) Should the board show connections ("via LAX") or playful direct flights? (Placeholder: connections.)
3. **"Về Việt Nam" moment:** are the card texts right, and should Loan Anh and Sơn appear in it (for example waving from the patio)? (Placeholder: card only, the couple stay in the shop.) Why Sydney matters may deserve its own line — Son's call.
4. **Default weather in the story shop:** Live (placeholder) or Clear?
5. **Temperature:** °C in Vietnamese and °F in English (placeholder), or always both?
6. **Hot drinks:** add Cà phê sữa nóng and Trà nóng at the placeholder prices?
7. **Marquee films:** keep the invented titles or suggest your own?
8. **Cached weather:** the weather service's cache keeps only a clock time, so the chip cannot tell how old it is. May a later task add a date to the cache (a weather-service change), or is "Đã lưu {time}" enough? (Placeholder: enough; no service change.) Same for adding `wind_gusts_10m` to the request to detect haboobs better.
9. **Home:** a small casita across Side Street (placeholder) or an apartment block? Walking side by side (placeholder) or holding hands?
10. Still open from v6 §17.2: Q1 menu prices, Q3a đặc biệt contents, Q4a couple-line review, Q6 phone chooser, Q7 generic chapters.

## 15. Acceptance criteria (A1–A23 of v5 and A30–A55 of v6 still hold)

| # | Exercise | Expected result | How |
| --- | --- | --- | --- |
| A56 | Closing beat (M21): story shop to closing, nobody played; then as Loan Anh, then as Sơn; reduced motion; phone landscape | `couple_moment{kind:'closing', effect:'walk_home'}`, AI reply, `went_home{staff:[anh,son]}`; render: hug → cheek kiss → shop glows to 0 → walk along `PATH_walk_home` → porch light → fade → day-end card in ≤ 20 s; played: closing card waits indefinitely, **Ôm & về nhà** proceeds, **Ở lại thêm chút** closes it and re-offers after 600 game-s; reduced motion: four cuts, no tween; log lines for each step | `couple.test.ts` + `moments.spec.ts` |
| A57 | Default and story goldens after every v6.1 milestone | `default-log.sha256` and `story-log.sha256` unchanged; `weather-log.sha256` added in its own M23 commit and unchanged after | `engine.test.ts` + git log check in M27 |
| A58 | `fromObservation` mapping | Every row of §3.3 (incl. hysteresis at 97/100 °F and 60/63 °F, the dust heuristic, unknown codes → clear) | `weather.test.ts` |
| A59 | Replay with weather: a session with a live observation, a player pick, a seasonal command and a restock by the played cashier, 3 seeds × 3 runs | Byte-identical event logs; seasonal generation consumes exactly `template.draws` from `weather` | `replay.test.ts` |
| A60 | Demand per state over 500 AI guests (story inputs, seed 2026, fixed state) | vs clear: monsoon drive-thru share ≥ +10 pts, zero new patio seatings while closed, soup + hot-drink share ≥ 2×; hot: iced + juice share ≥ 1.4×, indoor share ≥ +15 pts; dust: walk-up + dine-in arrivals ≤ 50 %; cool: soup ≥ 1.3× | `weather.test.ts` / `engine.test.ts` |
| A61 | Hot day, AI and played cashier | One restock task per 8 iced/juice/beer drinks, at most one open; AI does it at lowest priority; the played cashier gets the prompt, `nothing_to_restock` when none; no stall in any role over 2 game hours | `engine.test.ts` + `assist.test.ts` |
| A62 | Live fallback | Live → chip **Thật**; cached → **Đã lưu**; unavailable (CSP-blocked or offline) → no command, chip fallback text, sim stays clear, no uncaught error; identical observations send nothing | `liveWeather.test.ts` + `weather.spec.ts` + `build.spec.ts` (CSP) |
| A63 | Weather looks per state × tier | Clear frame identical to the baseline; each state renders (screenshot per state, day and night, Low and Medium); Saver adds 0 draw calls; rain never inside the roof footprint | `weather.spec.ts` + `look.test.ts` |
| A64 | Lightning policy | `off` and reduced motion: no luminance step > 2 % in the sampled sky; `soft`: ≤ +25 %, rise ≥ 120 ms, ≤ 1 flash per 4 s over 2 minutes of storm; `full`: ≤ +45 %, same rate | `lightning.test.ts` + `weather.spec.ts` (sampled sky colour) |
| A65 | Weather HUD | Desktop chip label, panel modes each send one `set_weather`; phone: icon inside the clock chip, panel as right drawer, nothing in the central 60 % box; aria-label; diacritics string | `weather.spec.ts` + `phone.spec.ts` + `text.spec.ts` |
| A66 | Audio | Weather beds start only after the unlock tap, follow mute/volume, thunder after a strike; sound off: every weather event still in the log | `sceneAudio.test.ts` + manual check |
| A67 | Stores | Four stores with fictional names in signs and cards; no "Apple"/"iPhone" anywhere in the build or textures list; opening-hour lights at night; marquee chase only on Medium/High and not in reduced motion; store hotspots and list entries open the cards; city preset frames them | `city.test.ts` + `city.spec.ts` + `build.spec.ts` |
| A68 | Airport | Departures from `city.json`: statuses by game time, weather delays during monsoon/dust, planes held; **Về Việt Nam** opens the fly card, a bonus takeoff, a log line, **no sim command and an unchanged event log**; reduced motion: no moving planes | `city.test.ts` + `airport.spec.ts` |
| A69 | Budgets (§10) | Draw calls, triangles and fps within the table on the phone profiles in the monsoon-night, dust and city-preset cells; adaptive step-down drops weather and city extras first | `perf.mjs` + manual A73 / iPhone check in the M27 report |
| A70 | Reduced motion sweep | Everything in §11 holds (static rain, no chase, no planes, cuts) | `weather.spec.ts` + `city.spec.ts` (reduced) |
| A71 | Son's answers in the content | No shown "big bread"/"bánh lớn"; "Ổ lớn / Large loaf" everywhere; `g-bia-lon` and `g-bia-tuoi` only; signature star on the two bánh mì; `bm-bbq-pork` shows "Bánh Mì Thịt Nướng Than" in the game and its `menuData.ts` name in the kiosk | `menu.test.ts` + `text.spec.ts` |
| A72 | Public build audit (v6.1) | No letter words, no likeness files, no brand logos or names, Open-Meteo attribution present, OSM credit present, LFS empty, `CREDITS.md` complete | `build.spec.ts` + gift-build checks |

## 16. Milestones

| Milestone | Scope | Agents | Leaves the app shippable because… |
| --- | --- | --- | --- |
| **M23** | Weather in the sim and the HUD: `weather.json`, `src/sim/weather.ts`, `set_weather`, `weather` stream, demand/menu/seating/patio effects, two hot drinks, restock beat, wetness, events/snapshot/report, live mapping and fallback (UI), chip + panel (desktop and phone), prefs, rehearsal, sky tint; **third golden** | Sim + UI | Default weather is clear and identical; weather changes are visible (sky tint, chip, log) and felt (orders, seating) |
| **M24** | Weather looks and sound: quality fields, `weather/look.ts`, fog/wet hooks, rain, puddles, lightning with the flash policy, dust, clouds, heat, cool, kitchen and road changes, umbrellas, wipers, night reflections, night preview, audio beds and thunder; Blender: puddles, clouds, dust wall, bolt, fans, umbrella and crate props, door shelter spot, patio-closed variant | Render + Blender + UI | Every effect is tiered and off on Saver; clear frames unchanged |
| **M25** | The city: slab east extension, east block (jewelry, phone store, cinema) and west block (pub with patio), `city.json` stores, signs, glows, marquee, merge groups and LOD, store walkers and pub patrons, opening hours, store cards and list entries, city camera preset | Blender + Render + UI | Base shells cost +0 draw calls; extras off on low tiers; cards are optional |
| **M26** | The airport: backdrop notch, runway, terminal, tower, parked planes, `SM_plane`, flight paths, planes `InstancedMesh`, flight schedule and weather holds, departures board, "Về Việt Nam" / "Bay đi Sydney" fly cards | Blender + Render + UI | Scenery plus a UI-only board; no sim change |
| **M27** | v6.1 acceptance, performance and docs: A56–A72, perf table incl. monsoon night and the city preset on the phone profiles, real-device checks, README sections, §14.2 answers | QA + All | Closes v6.1 |

M23 depends on M22. M24 depends on M23. M25's Blender steps may start in parallel with M24 (different files; both touch `corner.layout.json` in separate blocks — merge carefully), its render steps after M24. M26 depends on M25 (slab and backdrop). M27 closes.

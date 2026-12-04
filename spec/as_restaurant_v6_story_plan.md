# AS restaurant | v6 plan addendum: story guidance, tap to move, the bánh mì bench, a bigger menu, Loan Anh & Sơn moments, curly hair, phone mode

**Audience:** the coding agents (Sonnet, mid effort) that build milestones M16–M22, and Son, who reviews them.
**Precedence:** **this file supersedes `as_restaurant_v5_roles_plan.md` wherever the two conflict**, and v5 still supersedes v4. Everything in v5 that this file does not change still applies: names and labels (v5 §2, §8.3 as amended by the perf pass), rotation (§4), full screen (§5), dining room (§6, §7), role play (§8, §9), budgets (§12, including the perf-pass tiers), strict CSP (§13), privacy (§14). v2 still governs privacy (the letter), allergies, live ordering, prep sheet and weather.
**Sections of v5 this file amends:** §1.2 non-goals ("free movement" and "one dish per guest" are relaxed, §1.2 below), §7.4 service steps (ID check, drinks), §8.1 step 5 (tapping a character while playing, §7.2 below), §8.2 cook and cashier (bánh mì bench, drinks tab, order options), §8.7 role HUDs (phone layout, objective chip, hints), §9.1 streams (`banhmi`, `drinks`, `couple`), §9.2 scope table (cashier gets drinks; roaming), §9.3 commands and reject reasons, §9.4 events, §9.5 snapshot, §10 content, §12 budgets (v6 additions), §16 acceptance (A30+ added, A1–A23 still hold).
**Task files:** `spec/tasks/M16.md` … `spec/tasks/M22.md`.
**Son's answers (2026-12-05):** the §17.2 answers on beer names, the signature bánh mì and "Ổ lớn", the closing hug, cheek kiss and walk home, and the curly hair are folded into this file and the task files (marked "v6.1"); details in `spec/as_restaurant_v6_1_weather_city_addendum.md` §2, which wins where the two differ.
**State of `main` this plan was written against:** `13306e6` (v5 fully built: M9–M15 plus the perf pass: four quality tiers with Battery saver, phones capped at 30 fps, name-only labels outside role play). Golden fixture `tests/sim/fixtures/default-log.sha256` = `100cde48…35cc4f` (the M13 value).

---

## 0. What Son asked for, in one table

Son's message (verbatim): *"trong quá trình nhập vai thì người chơi sẽ được gợi ý theo cốt truyện, nếu người chơi không muốn thì có thể tự nhấn tới vị trí khác nhau trên màn hình để di chuyển tới đó, hiển thị gợi ý nếu người đó chưa biết làm gì, đầu tư kĩ vụ làm bánh mì cho tao, khách thích pate không, big bread, gà xé or thịt nướng, hay bánh mì đặc biệt, rau, cải chua, ớt...., các loại bia rượu, cafe, nước ép nếu khách thích, các món VN ngoài bánh mì. thêm cảnh cảm xúc nói chuyện hay hỗ trợ lẫn nhau giữa Anh và Sơn vì tao và cô ấy là vợ chồng: để anh cho, em nghỉ xíu đi, thương ghê. tao tóc quăn đấy nhé, do có lẽ dùng đt khi chơi nên khi vào trò chơi, bổ sung chế độ điện thoại, user sẽ tự chọn và nó sẽ quay ngang vào game, trong chế độ điện thoại thì không nên hiện nhiều thông tin nha, vì nó che hết giao diện chơi game"*

| # | Request (Son's words, translated) | Where in this plan | Milestone |
| --- | --- | --- | --- |
| 1a | While role-playing, the player is guided by the story ("gợi ý theo cốt truyện") | §6 (objective graph per role, beats, chip) | M20 |
| 1b | If they don't want to follow it, they tap anywhere on screen and walk there ("tự nhấn tới vị trí khác nhau… để di chuyển tới đó") | §7 (tap intent, `move_to`, roaming, Đi tới list) | M20 |
| 1c | Show a hint when the player doesn't know what to do ("hiển thị gợi ý nếu người đó chưa biết làm gì") | §6.4–§6.6 (stuck signals, hint ladder, assist timing) | M20 |
| 2 | Invest seriously in bánh mì making: pate or not, big bread, gà xé or thịt nướng, đặc biệt, rau, cải chua (đồ chua), ớt… | §2 (menu), §3 (options, guest preferences, cashier entry, bench, accuracy, reactions) | M17 (art), M18 (sim), M19 (bench) |
| 3a | Beer and liquor, coffee, juice "if the guest wants" ("nếu khách thích") | §4 (drink wants, companion tickets, bar, ID check) | M17, M18, M19 |
| 3b | Vietnamese dishes beyond bánh mì | §2.3 (recipes for the whole cookable menu + phở, bún bò Huế, cơm tấm) | M17, M18 |
| 4 | Emotional moments where Loan Anh and Sơn talk and help each other, as husband and wife: "để anh cho", "em nghỉ xíu đi", "thương ghê" | §8 (six moment kinds, effects, rate limits, role-play replies, lines, animations) | M21 |
| 5 | Sơn has curly hair ("tao tóc quăn đấy nhé") | §9 (procedural `curly_short` hair in the bpy pipeline, hat fit) | M17 |
| 6a | Phone mode the user chooses on entering the game; it turns landscape ("quay ngang vào game") | §11.1–§11.3 (chooser, fullscreen + orientation lock, iOS fallbacks) | M16 |
| 6b | In phone mode show little information, because it covers the game ("không nên hiện nhiều thông tin… che hết giao diện") | §11.4–§11.6 (minimal HUD per view and role, drawers, toasts) | M16, then each later milestone adds its phone layout |

Decisions Son already made (do not re-ask): the five roles, hands-on play with AI auto-assist, Loan Anh is the owner, names only from content, the v5 label rule, phones capped at 30 fps with adaptive quality, deterministic sim with a command log.

Decisions this plan takes on Son's behalf are listed in §17.1; he may override any of them in review, none blocks the work.

---

## 1. Goals and non-goals

### 1.1 Goals
1. **A guided story per role.** Each role has a short chapter ("Ca bếp trưa", "Quầy thu ngân", …) of objectives with narration beats. A one-line objective chip says what to do next; the target glows. Players who ignore it lose nothing.
2. **Tap to move.** In role play the player can tap the ground (or the floor inside) and the played character walks there. Taps on things (a pot, a tray, a guest, a table) do the matching action instead. Wandering never stalls the shop.
3. **Hints when stuck.** Idle or confused players get a quiet ladder of hints (glow → one-line toast → a gentle note) that always arrives before the AI auto-assist acts.
4. **A real bánh mì bench.** Every bánh mì order has a filling (thịt nướng, gà xé, đặc biệt, heo quay, chay), a bread size (thường / **ổ lớn**; v6.1: "big bread" is not used) and toppings (pate, bơ, dưa leo, đồ chua, rau ngò, ớt, nước tương, trứng ốp la). Guests say what they like in their own words; the cashier writes it down; the cook builds it layer by layer; the guest reacts to how close it is.
5. **A fuller menu.** All cookable dishes of the real menu plus phở, bún bò Huế and cơm tấm; coffees, teas, juices, beer and wine as optional add-ons; alcohol only for eat-in guests and only after an ID check.
6. **Loan Anh & Sơn moments.** Six kinds of short, warm moments between husband and wife that also happen while the player plays one of them, rate-limited so they stay special.
7. **Sơn has curly hair**, built procedurally like every other character part.
8. **Phone mode.** A chosen, landscape, full-screen layout with a minimal HUD for every view and role, safe-area aware, with fallbacks for iPhone Safari.
9. **Determinism and budgets kept.** New randomness has its own streams; the golden log changes once, on purpose (§5.9); draw-call budgets of v5 §12 still hold.

### 1.2 Non-goals (v6)
- Joystick/WASD walking or free camera control in role play. Tap to move picks a destination; the character walks the existing routes (waypoints indoors, navmesh or straight legs outside).
- Multi-dish tickets beyond **one main + at most one drink** per party. Combos (`ref-signature-combo`) stay off the game menu.
- Adding game-only items to the real kiosk menu (`src/data/menuData.ts`), the kitchen queue, order service or prep calculator. The kiosk keeps selling exactly what it sells today.
- More than one alcoholic drink per guest, drinking games, drunk characters, bar crawls, any alcohol for drive-thru or take-away guests. No character is shown as underage near alcohol.
- Voice lines, new sound files (the existing `soundService` cues are reused, untouched).
- Romance beyond warm, everyday affection: the only kiss is the closing kiss on the cheek (Son, v6.1); no other kissing, no innuendo. The tone is "cozy couple who run a shop together".
- Saving a role-play session or the story state of the sim across reloads (story *progress* — which objectives were done — is saved as a convenience, §6.7).
- Any copying from Hotpot Story or another game (layouts, icons, text, flow diagrams). We keep the feel only.

---

## 2. The menu (M17 content, M18 sim and UI)

### 2.1 Where menu items live (decision)
The kiosk, kitchen queue, order service and prep calculator all read `src/data/menuData.ts`. Adding phở or beer there would put them on the real pickup kiosk (and alcohol on a Square checkout). So:

- **`src/data/menuData.ts` is unchanged.** Its items keep their ids, names and prices; the game uses them as they are.
- **New file `src/content/menu.json`** is the **game menu**: it lists which existing `menuData` items appear in the game, adds **game-only items** (ids start with `g-`), and carries game data (kind, class, alcohol, portions, board flag). Prices of `menuData` items are never copied into `menu.json`; they are read from `menuData.ts`.
- Rule change (AGENTS.md, `sim-purity.md`): *dish IDs come from `src/data/menuData.ts` or `src/content/menu.json` (`g-` prefix). Game-only items never go into `menuData.ts`.*
- `src/sim/recipes.ts` `buildRecipeBook` validates recipe ids against the union (`MENU_DISH_IDS ∪ gameOnlyIds`). New `src/sim/menu.ts` (pure) exposes `gameMenu(content)`: `{ id, nameVi, nameEn, priceUsd, kind, class, alcohol, portions, builder, board }[]`, merging `menuData` fields for existing ids.

### 2.2 `src/content/menu.json` schema

```json
{
  "version": 1,
  "note": "Game menu (v6 2). Prices of g- items are placeholders the owner edits here; prices of other items come from src/data/menuData.ts. Never add g- items to menuData.ts (the kiosk reads it).",
  "currency": "USD",
  "classes": {
    "banh_mi":  { "vi": "Bánh mì",        "en": "Bánh mì" },
    "com":      { "vi": "Cơm",            "en": "Rice" },
    "bun_pho":  { "vi": "Phở & bún",      "en": "Phở & noodles" },
    "small":    { "vi": "Món nhỏ",        "en": "Small plates" },
    "coffee":   { "vi": "Cà phê",         "en": "Coffee" },
    "tea_juice":{ "vi": "Trà & nước ép",  "en": "Tea & juice" },
    "beer_wine":{ "vi": "Bia & rượu",     "en": "Beer & wine" }
  },
  "items": [
    { "id": "bm-bbq-pork", "kind": "main", "class": "banh_mi", "builder": "banh_mi", "filling": "thit_nuong", "signature": true,
      "nameVi": "Bánh Mì Thịt Nướng Than", "nameEn": "Charcoal-grilled Pork Bánh Mì",
      "portions": ["baguettes", "porkPortions"], "board": true, "mix": 0.18 },
    { "id": "g-bm-ga-xe", "kind": "main", "class": "banh_mi", "builder": "banh_mi", "filling": "ga_xe", "signature": true,
      "nameVi": "Bánh Mì Gà Xé", "nameEn": "Shredded Chicken Bánh Mì", "priceUsd": 10.0, "placeholder": true,
      "portions": ["baguettes", "chickenPortions"], "board": true, "mix": 0.16 },
    { "id": "g-bia-lon", "kind": "drink", "class": "beer_wine", "alcohol": true,
      "nameVi": "Bia lon", "nameEn": "Beer (can)", "priceUsd": 5.0, "placeholder": true,
      "portions": ["barUnits"], "board": false, "weight": 1 }
  ]
}
```

Field rules (validated by `parseMenu` in `src/sim/content.ts`; errors name the path):
- `id` exists in `menuData.ts` **or** starts with `g-` and then needs `nameVi`, `nameEn`, `priceUsd` (> 0, two decimals), `placeholder: true`. For a `menuData` id, `nameVi` / `nameEn` are optional **game display overrides** (v6.1: `bm-bbq-pork` shows as "Bánh Mì Thịt Nướng Than"); prices are never copied and `menuData.ts` and the kiosk keep their own names.
- `signature: true` (v6.1) marks the shop's two signature products, `bm-bbq-pork` and `g-bm-ga-xe` (exactly two; test): listed first with a star under **"Món đặc trưng" / "House specials"** on the Thực đơn panel and the indoor board.
- `kind`: `main` | `drink`. `class`: a key of `classes`. `builder`: `banh_mi` (only for bánh mì mains) or absent. `filling`: a key of `banhmi.json` `fillings` when `builder` is set.
- `alcohol: true` only with `class: beer_wine`. `portions`: keys of `Inventory` (§5.6). `board`: shown on the painted indoor menu board (≤ 12 items, §10.4). `mix`: default weight in the story/rehearsal dish mix (mains only). `weight`: weight inside its class when a guest picks a drink (drinks only).
- Every `main` and `drink` must have a recipe in `recipes.json` (test).

### 2.3 The v6 game menu (prices in USD; **g- items are placeholders the owner edits in `menu.json`**)

| Class | Item (vi / en) | Id | Price | Source | Recipe (stations) |
| --- | --- | --- | --- | --- | --- |
| Bánh mì | Bánh Mì Đặc Biệt / Saigon Classic | `bm-saigon-classic` | 10.50 | menuData | toast (oven) → assemble (board) |
| Bánh mì | ★ **Bánh Mì Thịt Nướng Than / Charcoal-grilled Pork** (game display name; kiosk keeps "Bánh Mì Thịt Nướng") | `bm-bbq-pork` | 10.50 | menuData, **signature** | grill → toast → assemble |
| Bánh mì | Bánh Mì Heo Quay / Crispy Pork Belly | `bm-crispy-pork-belly` | 11.50 | menuData | toast → assemble |
| Bánh mì | Bánh Mì Chay / Lemongrass Tofu | `bm-lemongrass-tofu` | 9.50 | menuData | sear tofu (grill) → toast → assemble |
| Bánh mì | ★ **Bánh Mì Gà Xé / Shredded Chicken** | `g-bm-ga-xe` | 10.00 | new, **signature** | toast → assemble |
| Bánh mì add-on | **Ổ lớn / Large loaf** (v6.1: never "big bread") | option | +2.00 | `banhmi.json` | toast 120 s instead of 90 s |
| Bánh mì add-on | **Thêm trứng ốp la / Fried egg** | option | +1.50 | `banhmi.json` | egg (grill) before build |
| Cơm | Cơm Niêu Thịt Kho Trứng | `cn-thit-kho` | 15.50 | menuData | as today |
| Cơm | Cơm Niêu Bò Lúc Lắc | `cn-shaking-beef` | 17.00 | menuData | claypot + sear (grill) |
| Cơm | Cơm Niêu Cá Kho Tộ | `cn-ca-kho-to` | 16.50 | menuData | claypot pattern |
| Cơm | Cơm Niêu Nấm Đậu Chay | `cn-mushroom-tofu` | 14.50 | menuData | claypot pattern |
| Cơm | **Cơm Tấm Sườn Nướng / Broken rice, grilled pork chop** | `g-com-tam` | 14.50 | new | grill → plate |
| Phở & bún | **Phở Bò / Beef phở** | `g-pho-bo` | 15.50 | new | blanch (soup) → bowl |
| Phở & bún | **Bún Bò Huế / Spicy Huế beef noodle soup** | `g-bun-bo-hue` | 16.00 | new | blanch (soup) → bowl |
| Phở & bún | Bún Thịt Nướng | `fav-bun-thit-nuong` | 13.50 | menuData | grill → bowl |
| Món nhỏ | Gỏi Cuốn | `fav-goi-cuon` | 7.50 | menuData | as today |
| Món nhỏ | Chả Giò | `fav-cha-gio` | 8.00 | menuData | fry (fryer) → plate |
| Món nhỏ | Bò Lá Lốt | `fav-bo-la-lot` | 9.50 | menuData | grill → plate |
| Cà phê | Cà Phê Sữa Đá | `ref-ca-phe-sua-da` | 5.50 | menuData | as today (drinks) |
| Cà phê | **Cà Phê Đen Đá / Black iced coffee** | `g-ca-phe-den-da` | 4.75 | new | brew → finish (drinks) |
| Cà phê | **Bạc Xỉu / Milky iced coffee** | `g-bac-xiu` | 5.75 | new | brew → finish |
| Cà phê | **Cà Phê Muối / Salted-cream coffee** | `g-ca-phe-muoi` | 6.25 | new | brew → finish |
| Trà & nước ép | **Trà Đá / Iced tea** | `g-tra-da` | 1.00 | new | pour (drinks) |
| Trà & nước ép | **Trà Tắc / Kumquat tea** | `g-tra-tac` | 4.50 | new | mix (drinks) |
| Trà & nước ép | **Nước Ép Cam / Orange juice** | `g-nuoc-ep-cam` | 5.50 | new | juice (drinks) |
| Trà & nước ép | **Nước Ép Thơm / Pineapple juice** | `g-nuoc-ep-thom` | 5.50 | new | juice (drinks) |
| Trà & nước ép | **Nước Mía / Sugarcane juice** | `g-nuoc-mia` | 5.25 | new | pour (bar fridge) |
| Trà & nước ép | **Sinh Tố Bơ / Avocado smoothie** | `g-sinh-to-bo` | 6.50 | new | blend (drinks) |
| Bia & rượu | **Bia lon / Beer (can)** | `g-bia-lon` | 5.00 | new, alcohol | pour (bar) |
| Bia & rượu | **Bia tươi / Draft beer (glass)** | `g-bia-tuoi` | 6.50 | new, alcohol | tap (bar) |
| Bia & rượu | **Vang đỏ (ly) / Red wine (glass)** | `g-vang-do` | 9.00 | new, alcohol | pour (bar) |
| Bia & rượu | **Rượu mơ (ly nhỏ) / Plum wine (small glass)** | `g-ruou-mo` | 7.00 | new, alcohol | pour (bar) |

`ref-signature-combo` stays off the game menu (non-goal). Prices of new items are set to sit in the same band as the real menu (bánh mì $9.50–11.50, rice and noodle plates $13.50–17, small plates $7.50–9.50, coffee $4.75–6.25). **Beer and wine use generic names only** ("Bia" / "Beer", "Vang đỏ", "Rượu mơ"; Son, v6.1): no brand on any item, can, glass, board or line. v6.1 §4.5 later adds two hot drinks (`g-ca-phe-sua-nong`, `g-tra-nong`) for the weather; they are not part of M17/M18.

### 2.4 Stations and recipes (`recipes.json`, all numbers editable)
New `StationId`s: **`oven`** (bánh mì toaster oven, capacity 2, slot `SPOT_oven`), **`soup`** (two stockpots for phở / bún bò, capacity 2, slot `SPOT_soup`), **`fryer`** (tabletop fryer, capacity 1, slot `SPOT_fryer`), **`bar`** (drink fridge + beer tower in the cashier zone, capacity 2, slot `SPOT_bar`). `DEFAULT_STATION_CAPACITY`, `SLOT_FOR_STATION`, `STATIONS` in `content.ts` and the rehearsal capacity fields gain them.

| Dish | Steps (`name`: role, station, handsSec, stationSec, label vi) |
| --- | --- |
| bánh mì, every filling | [`grill`: cook, grill, 60, 240, "Nướng thịt than" — thịt nướng only] [`sear`: cook, grill, 40, 120, "Áp chảo đậu hũ" — chay only] → `toast`: cook, oven, 10, 90 ("Nướng bánh"; **120 for ổ lớn**) → [`egg`: cook, grill, 15, 90, "Chiên trứng" — when ordered] → `assemble`: cook, banh_mi_board, 70, 0, "Kẹp bánh mì" (the **builder step**, `"builder": true`; the step keeps its v5 name) |
| claypots (thịt kho, cá kho, nấm đậu) | `prep` 60/0 board → `cook` 30/720 burner → `crisp` 30/180 burner → `plate` 60/0 board (as today) |
| cơm niêu bò lúc lắc | as claypots, plus `sear`: cook, grill, 45, 90 before `plate` |
| cơm tấm | `grill`: cook, grill, 45, 240 → `plate`: cook, board, 45 |
| phở bò, bún bò Huế | `blanch`: cook, soup, 20, 60 ("Trụng bánh phở" / "Trụng bún") → `bowl`: cook, board, 40 ("Chan nước dùng") |
| bún thịt nướng | `grill` 60/240 → `bowl` 50 |
| bò lá lốt | `grill` 60/300 → `plate` 30 |
| chả giò | `fry`: cook, fryer, 20, 240 → `plate` 20 |
| coffees | `brew`: any, drinks, 30, 240 → `finish`: any, drinks, 30 (as cà phê sữa đá) |
| trà đá, nước mía | `pour`: any, bar, 10, 0 |
| trà tắc, juices, sinh tố | `mix` / `juice` / `blend`: any, drinks, 45, 30 |
| beer, wine, rượu mơ | `pour` (cans, wine) any, bar, 10, 0; `tap` (draft) any, bar, 20, 0 |

Optional steps come from the order, not the dish: `recipes.json` gains `"extras": { "egg": [step], "bigBread": { "toastSec": 120 } }` and each bánh mì recipe marks its `assemble` step with `"builder": true`. `stepsForDish(book, dishId, channel, order)` takes the order options (§3) and inserts `egg` before the builder step and sets the toast `stationSec`. With no options it returns exactly the recipe. (v6.1: code keys such as `big` and `bigBread` are never shown and may stay; if M17/M18 already renamed them to `large` / `largeLoaf`, keep that. No shown string says "big bread" or "bánh lớn".)

### 2.5 Menu in the UI
- **Thực đơn panel** (`Hud/MenuPanel.tsx`): tabs by `classes` (Bánh mì · Cơm · Phở & bún · Món nhỏ · Cà phê · Trà & nước ép · Bia & rượu), each item with icon, vi + en name, price, a "giá tạm" (placeholder price) badge for `placeholder` items, alcohol items marked "Chỉ phục vụ tại quán · cần xem ID" / "Dine-in only · ID required". A short "Bánh mì theo ý bạn" block lists the options with surcharges.
- **`Roles/OrderTray.tsx`** replaces `MenuPicker.tsx` (kept as a thin wrapper for one milestone): class tabs as a horizontal chip row, item grid (2 columns at 390 px, 4 on desktop), the bánh mì options row (§3.4) when a builder item is picked, a **+ Nước / + Drink** row (classes coffee, tea_juice, beer_wine; beer_wine hidden for cars and take-away), payment. Used by the cashier, the walk-in guest and the car guest (cars: no alcohol tab).
- Dish icons: `diorama/feedback/icons.ts` gains generic doodles per class (baguette, claypot, bowl, roll, cup, can, glass); never per-item art from anywhere else.

---

## 3. The bánh mì bench (M18 data and AI, M19 player bench and cashier entry)

### 3.1 Options model (`src/content/banhmi.json`)

```json
{
  "version": 1,
  "note": "Bánh mì options, guest preference profiles, spoken phrases and scoring (v6 3). All editable.",
  "breads": {
    "regular": { "vi": "Bánh thường", "en": "Regular", "priceAdd": 0 },
    "big":     { "vi": "Ổ lớn", "en": "Large loaf", "priceAdd": 2.0 }
  },
  "fillings": {
    "thit_nuong": { "vi": "Thịt nướng than", "en": "Charcoal-grilled pork", "tray": "tray_thit_nuong" },
    "ga_xe":      { "vi": "Gà xé",      "en": "Shredded chicken","tray": "tray_ga_xe" },
    "dac_biet":   { "vi": "Đặc biệt (chả lụa, thịt nguội, xá xíu)", "en": "Special (pork roll, ham, char siu)", "tray": "tray_dac_biet" },
    "heo_quay":   { "vi": "Heo quay",   "en": "Crispy pork belly","tray": "tray_heo_quay" },
    "chay":       { "vi": "Đậu hũ sả",  "en": "Lemongrass tofu", "tray": "tray_chay", "vegan": true }
  },
  "parts": [
    { "id": "bread",    "type": "choice", "values": ["regular", "big"], "default": "regular", "step": 1 },
    { "id": "pate",     "type": "bool", "vi": "Pate", "en": "Pâté", "step": 2, "defaultBy": { "dac_biet": true, "*": false }, "notFor": ["chay"] },
    { "id": "mayo",     "type": "bool", "vi": "Bơ (sốt trứng)", "en": "Egg butter (mayo)", "step": 2, "default": true, "veganLabel": { "vi": "Sốt chay", "en": "Vegan spread" } },
    { "id": "filling",  "type": "filling", "step": 3 },
    { "id": "egg",      "type": "bool", "vi": "Trứng ốp la", "en": "Fried egg", "step": 3, "default": false, "priceAdd": 1.5, "notFor": ["chay"] },
    { "id": "cucumber", "type": "bool", "vi": "Dưa leo", "en": "Cucumber", "step": 4, "default": true },
    { "id": "pickles",  "type": "bool", "vi": "Đồ chua (cải chua)", "en": "Pickled carrot & daikon", "step": 4, "default": true },
    { "id": "herbs",    "type": "bool", "vi": "Rau ngò", "en": "Cilantro", "step": 4, "default": true },
    { "id": "chili",    "type": "level", "values": [0, 1, 2], "vi": ["Không ớt", "Ít ớt", "Nhiều ớt"], "en": ["No chili", "A little chili", "Extra chili"], "step": 5, "default": 1 },
    { "id": "soy",      "type": "bool", "vi": "Nước tương", "en": "Soy drizzle", "step": 6, "default": true }
  ],
  "steps": [
    { "n": 1, "vi": "Chọn bánh & nướng", "en": "Bread & toast" },
    { "n": 2, "vi": "Phết pate, bơ",     "en": "Pâté & butter" },
    { "n": 3, "vi": "Cho nhân",          "en": "Filling" },
    { "n": 4, "vi": "Rau & đồ chua",     "en": "Veg & pickles" },
    { "n": 5, "vi": "Ớt",                "en": "Chili" },
    { "n": 6, "vi": "Nước tương",        "en": "Soy" },
    { "n": 7, "vi": "Gói lại",           "en": "Wrap it" }
  ],
  "prefs": {
    "default": { "big": 0.2, "pateFlip": 0.25, "mayoOff": 0.08, "egg": 0.12, "cucumberOff": 0.08, "picklesOff": 0.1, "herbsOff": 0.15, "chili": [0.25, 0.45, 0.3], "soyOff": 0.1 },
    "byArchetype": {
      "AZ Spice Lover": { "chili": [0.02, 0.18, 0.8] },
      "Snowbird":       { "chili": [0.6, 0.35, 0.05], "herbsOff": 0.3 },
      "Vietnamese Expat": { "pateFlip": 0.1, "chili": [0.1, 0.4, 0.5] },
      "construction-worker": { "big": 0.6, "egg": 0.35 }
    }
  },
  "phrases": {
    "big":       { "vi": "ổ lớn", "en": "large loaf", "mix": "ổ lớn" },
    "pate:true": { "vi": "thêm pate", "en": "with pâté", "mix": "thêm pate" },
    "pate:false":{ "vi": "không pate", "en": "no pâté", "mix": "no pate nha" },
    "chili:0":   { "vi": "không ớt", "en": "no chili", "mix": "no chili" },
    "chili:2":   { "vi": "nhiều ớt", "en": "extra chili", "mix": "nhiều ớt" },
    "herbs:false": { "vi": "không ngò", "en": "no cilantro", "mix": "no ngò" },
    "pickles:false": { "vi": "không đồ chua", "en": "no pickles", "mix": "no đồ chua" },
    "cucumber:false": { "vi": "không dưa leo", "en": "no cucumber", "mix": "no dưa leo" },
    "mayo:false": { "vi": "không bơ", "en": "no mayo", "mix": "no mayo" },
    "soy:false":  { "vi": "không nước tương", "en": "no soy", "mix": "no soy sauce" },
    "egg:true":   { "vi": "thêm trứng", "en": "add an egg", "mix": "thêm trứng" }
  },
  "scoring": { "perfectBonus": 5, "perPart": 6, "wrongFilling": 20, "wrongBread": 8, "maxPenalty": 30, "minBuildSec": 20, "perLayerSec": 4 }
}
```

- `BanhMiSpec` (sim type) = `{ bread: 'regular' | 'big'; filling: FillingId; pate: boolean; mayo: boolean; egg: boolean; cucumber: boolean; pickles: boolean; herbs: boolean; chili: 0 | 1 | 2; soy: boolean }`. The filling follows the dish (`menu.json` `filling`); the other parts start at the dish defaults (`default` / `defaultBy`) and differ by the guest's preferences.
- `notFor` parts are fixed to `false` for that filling and hidden in the UI (no pâté or egg on the vegan bánh mì).
- `parseBanhMi` validates that `parts` covers every key of `BanhMiSpec` exactly once, probabilities are in 0..1, chili weights have 3 entries, and every non-default value has a phrase in all three languages.

### 3.2 Guest preferences (new RNG stream `banhmi`)
- `createGuest` draws **exactly 10 numbers** from the `banhmi` stream for **every** AI guest, whatever the dish or channel (big, pateFlip, mayoOff, egg, cucumberOff, picklesOff, herbsOff, chili, soyOff, spare), so the stream stays aligned. `src/sim/banhmi.ts` `prefsFromDraws(draws, profile, filling): BanhMiSpec` turns them into a spec (profile = `prefs.default` merged with `prefs.byArchetype[archetype]`). For a non-bánh-mì dish the spec is computed but unused.
- Player guests draw nothing (v5 9.1: player guests only use the `player` stream): their spec is what they choose; the auto-assist choice uses `assistRolls` (gains `spec: number` from the `player` stream at creation, mapped through the default profile).
- `GuestRecord` gains `order: { dishId; spec: BanhMiSpec | null; drinkId: string | null; alcoholFallback: string | null } ` and `idCheck: 'none' | 'needed' | 'ok' | 'forgot'` (§4).

### 3.3 What the guest says (dialogue)
- The order bubble names only what differs from the dish default, plus the large loaf and egg: "Cho em một bánh mì thịt nướng than, ổ lớn, không pate, nhiều ớt nha." / "Could I get the charcoal-grilled pork bánh mì, large loaf, no pâté, extra chili?" / "Cho mình một bánh mì gà xé, ổ lớn, no ngò nha." Built in `src/diorama/feedback/orderPhrase.ts` (pure, tested) from `banhmi.json` phrases: vi joins with ", ", en with ", " and " and " before the last, mix uses the mix phrases. If nothing differs: the v5 line ("Cho em một {dish} nha chị").
- New `dialogue.json` triggers (min 3 vi + 2 en + 2 mix each): `order_counter_prefs` / `order_speaker_prefs` with `{dish}` and `{prefs}`; `order_with_drink` with `{drink}` ("…, thêm một ly {drink} nha."); `order_option_correction` with `{fix}` ("Dạ không, {fix} nha em." / "Sorry, {fix}, please."); `banhmi_perfect` ("Đúng ý luôn! Bánh giòn quá." / "Exactly how I like it!"), `banhmi_minor` with `{miss}` ("Hơi {miss} xíu, mà vẫn ngon." / "A little {miss}, still great."), `banhmi_wrong` with `{miss}` ("Ủa, mình dặn {miss} mà…" / "Oh, I asked for {miss}…"); `id_check_ask`, `id_check_show`, `id_forgot`, `drink_served`.
- The snapshot exposes a guest's order to the HUD **only after it is spoken** (`SnapshotGuest.order` is null until the greeting for on-foot guests, until the car reaches the speaker for cars), so the cashier has to listen (v5 §8.2 rule kept).

### 3.4 The cashier writes it down (M19)
- After **Chào**, the order tray opens with the dish pre-filtered to its class tab (the guest named it) but **not** pre-selected, and a pinned **"Khách nói" / "Guest said"** chip repeating the bubble text. Picking a bánh mì shows the options row preset to the dish defaults: Bánh thường / **Ổ lớn**, Pate ✓/✗, Bơ ✓/✗, Trứng +, Dưa leo, Đồ chua, Rau ngò (toggles), Ớt 0/1/2 (segmented), Nước tương. The price updates live ("$12.50").
- **Gửi đơn** (`take_order`) with `options` and `drinkId`. Validation: wrong dish → `wrong_dish` (v5: the guest corrects, `mistakePenaltySec` 8). Right dish but an option differs from what the guest said → new reject **`wrong_option`**: the guest corrects the **first** wrong part ("Dạ không pate nha em", `order_option_correction`), cost `mistakePenaltySec / 2` (4 s), the tray keeps the entries so the player fixes one toggle. Drinks the same way (`wrong_option` with part `drink`). So every ticket that leaves the cashier carries exactly what the guest wanted.
- Leniency for older callers: `take_order` without `options` (v5 HUD, tests) fills the guest's spec silently. The M19 HUD always sends options.
- AI cashier: writes the spec exactly (no mistakes), as today.

### 3.5 The bench: building layer by layer (sim, M18 for the AI path, M19 for the player)
- The builder step of a bánh mì (`assemble`, `"builder": true`) is **player-paced** when the cook is played:
  - `build_start { ticketId }` (also what `cook_step` on a builder step does): validation as `cook_step` (control, role cook, current step is the builder step, cook idle, a free `banh_mi_board` unit). Starts a job with **open end** (`finishAt = null`), holds the board unit, `ticket.progress = emptyBuild(bread from the toast step)`, emits `step_started` (as AI) and `build_opened`.
  - `build_add { ticketId, part, value }`: sets one part (`value` typed per part: `bread` is fixed at toast time and rejects here; booleans; chili 0–2; `filling` a filling id). Idempotent; un-ticking is `value: false`. Emits `banh_mi_layer { ticketId, part, value }` (the board shows layers, §3.7). Rejects: `not_building` (no open build for this ticket), `invalid_part`.
  - `build_done { ticketId }`: closes the build: `handsSec = max(scoring.minBuildSec, now − startedAt)`; the job's `finishAt = now` (plus nothing), the step is done, the board unit is freed, emits `banh_mi_built { ticketId, by: 'player', spec, mismatches, accuracy }`.
  - `toast` for a played cook: `cook_step { ticketId, bread? }` — the player picks the bread on the toast card; default = the ticket's bread. Choosing the wrong bread is allowed (it is a mismatch later).
- **Auto-assist inside a build:** while a build is open, the cook counts as *busy* for scheduling but the build has its own idle timer: no `build_add` for `assistAfterSec` → the AI finishes it (sets every remaining part to the ticket's spec, keeps the parts the player set, even wrong ones), emits `auto_assist{task:'build'}` and `banh_mi_built{by:'assist'}`. `release_control` mid-build does the same at once.
- **AI cook:** builds exactly to the ticket in `assemble.handsSec + perLayerSec × (non-default parts)` hands seconds (70 + 4 per part by default), emits `banh_mi_built { by: 'ai', mismatches: [], accuracy: 1 }`.
- **Accuracy** (`src/sim/banhmi.ts`, pure): `mismatches(ticketSpec, built): BanhMiPart[]`; penalty = `wrongFilling` if the filling differs, `wrongBread` for bread, `perPart` for every other part, capped at `maxPenalty`; `accuracy = 1 − penalty / maxPenalty`. `perfectBonus` applies only to **player-built** perfect sandwiches ("Đúng ý!"), so AI-only runs keep v5's satisfaction levels.
- **Satisfaction** at hand-off: `satisfactionScore(wait, quote, crispy) + buildDelta` clamped 0–100, where `buildDelta = perfectBonus` (player perfect) or `−penalty`. Emitted as **`guest_reacted { guestId, ticketId, verdict: 'perfect' | 'minor' | 'wrong', mismatches, delta }`** on every bánh mì hand-off (`minor` = one non-filling part, `wrong` = filling or ≥ 2 parts). The director bubbles `banhmi_perfect` / `banhmi_minor` / `banhmi_wrong` with `{miss}` = the phrase of the first mismatch.

### 3.6 Bench UX (M19)

**Desktop and tablet (≥ 640 px wide, not phone mode):** `Roles/BanhMiBench.tsx` opens as a card over the lower 55 % of the scene when the cook starts a build (or taps the board in the scene).
- Top: **phiếu** strip with the ticket number and the spec as chips ("Thịt nướng than · Ổ lớn · Không pate · Nhiều ớt · Không ngò"), the guest's words in small italics.
- Left: a 2D cross-section of the sandwich (inline SVG, layers drawn in canonical order: bread, pâté, butter, filling, egg, cucumber, pickles, herbs, chili, soy) that grows as parts are added; no external art.
- Right: the **7-step stepper** (`banhmi.json` steps) with the suggested next step highlighted, and the trays for that step as 64 px buttons: step 2 Pate / Bơ; step 3 the five filling trays (only one is right) and Trứng; step 4 Dưa leo, Đồ chua, Rau ngò; step 5 ớt 0/1/2; step 6 Nước tương; step 7 **Gói xong** (`build_done`). Any tray can be toggled at any time (the stepper is a guide, not a lock).
- Keyboard: digits 1–9 = trays of the current step, ←/→ = previous/next step, Enter = Gói xong, Escape = close the card (the build stays open; the card reopens from the board card). Every tray is a `<button aria-pressed>` with the vi/en name; the stepper is an ordered list; each add is announced in the log ("Thêm đồ chua").
- Feedback: a pop on the sandwich per layer (none in reduced motion), the existing `sizzle` cue for the egg and the `bell` cue on Gói xong.

**Phone mode (landscape, §11):** the bench is a **right-side panel, 46 % of the width**, full height inside the safe area; the left half keeps the 3D view of the cook at the board (follow camera). Panel layout top to bottom: phiếu chips (one scrollable line, 28 px), the SVG sandwich (88 px tall), the current step's trays as one row of 56 px round buttons (horizontal scroll if needed), a bottom bar with ← step, step dots, → step and **Gói xong** (56 px). No log, no guest words (tap the phiếu to expand them for 4 s).

**Portrait phone without phone mode:** the bench is a bottom sheet (max 60 % height) with the same parts stacked.

### 3.7 The bench in 3D (M17 art, M19 render)
- Static ingredient trays along `SPOT_banhmi_board` (pâté tub, butter, five filling pans, cucumber, pickles, herbs, chili, soy bottle) are part of the merged kitchen statics (+0 draw calls).
- `src/diorama/actors/banhMiLayers.ts`: **one `InstancedMesh`** of a unit slab (atlas UVs per layer colour via instance colour on the shared toon material) placed on the board; at most 12 instances (two bread halves + 10 layers). Shown only while a build is open and the cook is within 12 m of the camera; hidden on the Battery saver tier. Layers appear on `banh_mi_layer`, the wrapped bánh mì (`SM_prop_banhmi_wrapped`) replaces them on `banh_mi_built`. Reduced motion: no drop animation.
- The AI cook plays `assemble_banh_mi` as today; no layers are shown for AI builds (saves draw time).

---

## 4. Drinks and the ID check (M18 sim, M19 player)

### 4.1 Who wants a drink (new RNG stream `drinks`)
- `createGuest` draws **exactly 4 numbers** from `drinks` for every AI guest: `wants`, `class`, `item`, `forgotId`.
- `wants < drinkChance` where `drinkChance` comes from the archetype (`guests.json` gains optional `drinkChance`, default `0.45`) and is `0` when the main dish is itself a drink.
- The class is weighted by `guests.json` `drinkMix` (default `{ coffee: 0.4, tea_juice: 0.35, beer_wine: 0.25 }`); **`beer_wine` weight is set to 0 for `drive_thru` and `walk_up` guests** (dine-in only). The item inside the class is weighted by `menu.json` `weight`.
- `forgotId < 0.12` (`SimInputs.drinks.forgotIdShare`) marks an alcohol order whose guest forgot their ID; `alcoholFallback` is a non-alcoholic drink picked deterministically from the same draw (`item` reused over `tea_juice`).
- Inputs: `SimInputs.drinks = { enabled: boolean; addOnScale: number; forgotIdShare: number }`. `addOnScale` multiplies every `drinkChance` (rehearsal slider "Khách gọi thêm nước" 0–2×). `DEFAULT_SIM_INPUTS.drinks = { enabled: true, addOnScale: 1, forgotIdShare: 0.12 }`.

### 4.2 Companion tickets
- A drink add-on is a **companion ticket**: `TicketRec.companionOf: string | null`, `companions: string[]`. It has only the drink's cook-phase steps (no pack / hand-off / run). The main ticket's first service step is eligible only when every companion is `ready`; then pack / hand-off / run carry both (one bag, one tray).
- Ticket ids stay sequential (`T015` main, `T016` its drink); the HUD shows them as "T015 + nước". A cancelled main cancels its companions.
- The cashier role's scope gains drink steps (§5.3): the player cashier makes drinks on a **Pha nước / Drinks** tab; the cook never makes drinks; the owner's drinks are AI.

### 4.3 The ID check (a light beat at the cashier)
- New service step `checkId` (`recipes.json` `service.checkId`: `check_id`, window, hands 6, label "Xem ID / Check ID").
- **AI cashier:** for an order with alcohol, runs `check_id` right before `take_order` (same job, hands 6 + 40). Emits `id_checked { guestId, staff, ok }`. `ok = false` when the guest forgot their ID: the guest says `id_forgot` ("Ủa, quên ví ở xe rồi… thôi cho mình {drink} nha.") and the drink becomes `alcoholFallback`.
- **Player cashier (M19):** an alcohol order shows a **Xem ID** card first. `check_id { guestId }` (hands 6) → the guest plays `show_id` with the `SM_prop_id_card` prop and says `id_check_show` ("Đây nè!" / "Here you go."), or `id_forgot`. `take_order` with an alcoholic `drinkId` and no passed check → reject **`id_needed`** ("Xem ID của khách trước nhé." / "Check the guest's ID first."). Alcohol for a car or take-away guest → reject **`no_alcohol`** ("Bia rượu chỉ phục vụ tại quán." / "Beer and wine are for dine-in only.").
- Guests who play (walk-in) choose alcohol only after **Ăn tại quán**; the cashier (AI or player) then checks their ID; a player guest always has their ID.
- Tone: the check is quick and friendly, everyone shown is an adult guest, one alcoholic drink per party, no refills, no "drunk" states, emotes or lines. Drinks show as a cup, can or glass on the table or in the hand (`drink` clip, existing) once.

### 4.4 Lines
`id_check_ask` (cashier): "Cho em xem ID xíu nha anh/chị." · "Can I see an ID, please?" · "ID xíu nha, thank you!". `id_check_show` (guest): "Đây nè!" · "Sure, here." · "Here nè!". `id_forgot`: "Ủa, quên ví ở xe rồi… thôi cho mình {drink} nha." · "Oh no, left my ID in the car. I'll just have the {drink}." · "Quên ID rồi, {drink} thôi nha." `drink_served`: "{drink} của anh/chị đây ạ." · "Here's your {drink}." · "{drink} nè, enjoy nha!". All original lines, reviewable by Son and Loan Anh (v4 §14.6 still open).

---

## 5. Simulation changes (complete list)

### 5.1 Types (`src/sim/types.ts`)

```ts
export type StationId = /* v5 */ 'burner' | 'grill' | 'banh_mi_board' | 'rolls' | 'drinks' | 'pack' | 'window' | 'counter'
  | /* v6 */ 'oven' | 'soup' | 'fryer' | 'bar';
export type FillingId = 'thit_nuong' | 'ga_xe' | 'dac_biet' | 'heo_quay' | 'chay';
export type BanhMiPart = 'bread' | 'pate' | 'mayo' | 'filling' | 'egg' | 'cucumber' | 'pickles' | 'herbs' | 'chili' | 'soy';
export interface BanhMiSpec { bread: 'regular' | 'big'; filling: FillingId; pate: boolean; mayo: boolean; egg: boolean;
  cucumber: boolean; pickles: boolean; herbs: boolean; chili: 0 | 1 | 2; soy: boolean }
export interface OrderSpec { dishId: string; spec: BanhMiSpec | null; drinkId: string | null }
export type WalkZone = 'kitchen' | 'front' | 'floor' | 'patio' | 'street';
export interface RoamTarget { zone: WalkZone; x: number; z: number }   // x, z: metres, rounded to 0.05; opaque to the sim
export type CoupleKind = 'help' | 'rest' | 'handoff' | 'quiet' | 'compliment' | 'closing';

export interface SimInputs { /* v5 fields … */
  drinks: { enabled: boolean; addOnScale: number; forgotIdShare: number };
  /** Tap to move (v6 7.3). */
  roam: { holdSec: number; returnSec: { same: number; near: number; far: number } };   // default 20, {0, 4, 10}
  /** Loan Anh & Sơn moments (v6 8). DEFAULT_SIM_INPUTS: enabled false; story shop and rehearsal default: true. */
  couple: CouplePolicy;
}
```

`Inventory` gains `chickenPortions` (40), `noodlePortions` (40), `barUnits` (48); `portionsFor(dishId)` reads `menu.json` `portions` for every game item (v5 category rule stays the fallback for `menuData` ids without a `menu.json` entry).

### 5.2 Commands and player actions

```ts
export type PlayerAction = /* v5 kinds, with two widened: */
  | { kind: 'cook_step'; ticketId: string; bread?: 'regular' | 'big' }       // bread only on a toast step
  | { kind: 'take_order'; guestId: string; dishId: string; payment: Payment; options?: Omit<BanhMiSpec, 'filling'>; drinkId?: string | null }
  | { kind: 'choose_order'; dishId: string; dineIn: boolean; payment: Payment | null; options?: Omit<BanhMiSpec, 'filling'>; drinkId?: string | null }
  /* v6 */
  | { kind: 'drink_step'; ticketId: string }                                  // cashier: a drink ticket's current step
  | { kind: 'check_id'; guestId: string }                                     // cashier
  | { kind: 'build_start'; ticketId: string }                                 // cook
  | { kind: 'build_add'; ticketId: string; part: BanhMiPart; value: boolean | number | string }
  | { kind: 'build_done'; ticketId: string }
  | { kind: 'move_to'; target: RoamTarget }                                   // every role except guest_car
  | { kind: 'couple_say'; momentId: string; lineId: string }                  // cook, cashier, owner (§8.5)
  | { kind: 'help_partner' };                                                 // cook, cashier, owner (§8.5)

export type RejectReason = /* v5 */ … | /* v6 */ 'wrong_option' | 'id_needed' | 'no_alcohol' | 'not_building' | 'invalid_part'
  | 'not_walkable' | 'no_moment' | 'nothing_to_help';
```

`ACTION_ROLES` additions: `drink_step`, `check_id` → cashier; `build_*` → cook; `move_to` → cook, cashier, owner, guest_walk; `couple_say`, `help_partner` → cook, cashier, owner. `roles.json` `reject` gains vi/en text for every new reason (test).

### 5.3 Scope (amends v5 §9.2)

| Role | v6 player scope additions | Still AI |
| --- | --- | --- |
| cook | toast (`cook_step` with bread), egg, the **build** (player-paced) | drinks |
| cashier | `check_id`, **drink steps** (`drink_step`, drinks and bar stations) | seat, run, check, bus (unchanged) |
| owner | — | drinks, ID check with take_order |
| guest_walk | options and drink in `choose_order`; `move_to` while `arriving` or (take-away) `waiting_food` | — |
| guest_car | options and drink (never alcohol) in `choose_order` | — |

### 5.4 New and extended events

```ts
| { type: 'order_placed'; …v5; spec?: BanhMiSpec; drinkId?: string; companionId?: string; priceUsd: number }
| { type: 'order_mistake'; …v5; part?: BanhMiPart | 'drink' }              // part set: an option mistake (wrong_option)
| { type: 'id_checked'; guestId: string; staff: StaffId; ok: boolean; drinkId: string }
| { type: 'build_opened'; ticketId: string; staff: StaffId }
| { type: 'banh_mi_layer'; ticketId: string; part: BanhMiPart; value: boolean | number | string }
| { type: 'banh_mi_built'; ticketId: string; by: 'ai' | 'player' | 'assist'; spec: BanhMiSpec; mismatches: BanhMiPart[]; accuracy: number }
| { type: 'guest_reacted'; guestId: string; ticketId: string; verdict: 'perfect' | 'minor' | 'wrong'; mismatches: BanhMiPart[]; delta: number }
| { type: 'player_moved'; target: ControlTarget; to: RoamTarget }
| { type: 'roam_ended'; target: ControlTarget; reason: 'player' | 'work' | 'phase' }
| { type: 'couple_moment'; id: string; kind: CoupleKind; speaker: StaffId; to: StaffId; lineId: string; lang: Lang; effect: 'none' | 'help' | 'rest' | 'share_drink' | 'walk_home'; awaitPlayer: boolean }
| { type: 'went_home'; staff: StaffId[] }                                  // v6.1: end of the closing walk
| { type: 'couple_reply'; id: string; speaker: StaffId; lineId: string; lang: Lang; by: 'ai' | 'player'; accept: boolean | null }
| { type: 'couple_help'; id: string; helper: StaffId; helped: StaffId; task: string; ticketId: string | null }
| { type: 'staff_break_started'; staff: StaffId; reason?: 'couple' }      // reason omitted for scheduled breaks (keeps old logs)
```

Optional fields are omitted (not `undefined`) when absent so JSON of untouched events is byte-identical.

### 5.5 Snapshot additions

```ts
SnapshotTicket += { companionOf: string | null; spec: BanhMiSpec | null; drinkId: string | null; priceUsd: number;
                    build: { open: boolean; parts: Partial<BanhMiSpec>; since: number } | null }
SnapshotGuest  += { order: OrderSpec | null /* null until spoken */; idCheck: 'none' | 'needed' | 'ok' | 'forgot'; roam: RoamTarget | null; reaction: 'perfect' | 'minor' | 'wrong' | null }
SnapshotStaff  += { roam: RoamTarget | null; building: string | null; resting: boolean; home: boolean /* v6.1: after went_home */ }
SimSnapshot    += { couple: { open: { id: string; kind: CoupleKind; speaker: StaffId; to: StaffId; awaitPlayer: boolean; until: number | null /* null: closing, no reply window */ } | null; count: number } }
PlayerPrompt.kind gains 'drink_step' | 'check_id' | 'build_start' | 'couple_say' | 'help_partner'
```

Message size with a played cook mid-build, 30 guests and 12 cars stays < 16 KB (test logs it).

### 5.6 Report additions (`SimReport`)

```ts
menu: { byDish: Record<string, number>; drinks: number; alcohol: number; idChecks: number; idForgot: number; salesUsd: number; avgTicketUsd: number };
banhMi: { built: number; byPlayer: number; perfect: number; playerPerfect: number; mismatchByPart: Partial<Record<BanhMiPart, number>>;
          reactions: { perfect: number; minor: number; wrong: number } };
couple: { moments: number; byKind: Partial<Record<CoupleKind, number>>; helps: number; rests: number };
player: /* v5 */ … & { moves: number; builds: number; buildAccuracy: number | null };
```

Report UI: a "Thực đơn" block (top 5 dishes, drinks sold, "Doanh thu (giá tạm)" / "Sales (placeholder prices)"), a "Bánh mì" block (built, đúng ý %, most-missed part), a "Khoảnh khắc" block (count by kind). Limiting resources gain `oven`, `soup`, `fryer`, `bar` texts ("Lò nướng bánh", "Nồi nước dùng", "Bếp chiên", "Quầy bia & nước").

### 5.7 RNG streams (amends v5 §9.1; `rng.ts` `STREAM_NAMES`)

| Stream | Used for | Draws |
| --- | --- | --- |
| `arrivals`, `orders`, `patience`, `dialogue`, `seating`, `player` | unchanged | unchanged |
| **`banhmi`** (new) | bánh mì preferences of AI guests | exactly 10 per AI guest, every guest |
| **`drinks`** (new) | drink wants, class, item, forgotten ID of AI guests | exactly 4 per AI guest, every guest |
| **`couple`** (new) | which moment line, language (vi/mix), the AI partner's reply and accept/decline, quiet-moment speaker | only when a moment fires; never consumed by anything else |

Streams are forked by name, so adding them shifts no existing draw. Tap to move uses no randomness. The `player` stream gains one draw per player guest (`assistRolls.spec`).

### 5.8 Scoring summary
- Satisfaction: v5 formula + `buildDelta` (§3.5) for bánh mì; drinks and the ID check do not change satisfaction; `checkTableBonus` unchanged.
- Cashier mistakes: wrong dish 8 s, wrong option or drink 4 s (no satisfaction loss: the guest corrected it in time).
- Player stats: `builds`, `buildAccuracy` (mean over player builds), `moves`.

### 5.9 Golden hash: status and the one regeneration
- **It must change, once.** M18 changes the default scenario on purpose: bánh mì tickets get the `toast` step and the `spec` field, guests may add a drink (companion tickets, `drinks.enabled: true` in `DEFAULT_SIM_INPUTS`), dine-in alcohol triggers the AI ID check, `order_placed` carries `priceUsd`. `DEFAULT_SIM_INPUTS.dishMix` keeps the four v5 dishes so dish choice is unchanged (zero-weight dishes never win `weighted`).
- **M18 step "Regenerate the golden"** is the only step that writes `tests/sim/fixtures/default-log.sha256`. The commit message and the M18 report give the old hash (`100cde48…35cc4f`), the new hash and the reasons above, and attach a 20-line diff summary of the first changed events.
- **No other milestone may change it.** M16 and M17 do not touch the sim. M19 adds player-only actions. M20's `move_to` is player-only. M21 keeps `couple.enabled: false` in `DEFAULT_SIM_INPUTS` (as v5 kept rotation `off`). A golden diff anywhere else means stop and ask Son.
- A **second golden** `tests/sim/fixtures/story-log.sha256` is recorded in M21 (after couple moments land) for the story-shop inputs (`ambientInputs()`, seed 2026, 2 game hours) so the v6 features are guarded too. Later milestones must not change it either.

---

## 6. Story guidance and hints (M20)

### 6.1 Principles
- **UI-only.** Objectives, beats and hints live in `src/story/objectives.ts` and `src/story/hints.ts` (pure, node-tested) and read sim snapshots and events through the bridge. They never send commands of their own and never change the event log. Determinism is untouched.
- **Guidance modes** (Cài đặt → **Gợi ý / Guidance**, also on the try-role dialog): **Theo cốt truyện / Story** (objective chip + beats + hints), **Chỉ khi bí / Only when stuck** (no chip, hint levels 2–3 only), **Tắt / Off** (nothing; auto-assist still works). Default: Story for a role the player has never finished, Only-when-stuck after its chapter is done.
- **Story mode slows the shop.** The role-play speed default is **4** game-s per real s in Story mode (8 otherwise, v5); the player can still choose 4/8/15/pause.

### 6.2 `src/content/story.json` schema

```json
{
  "version": 1,
  "hints": { "pulseMs": [3000, 8000], "toastMs": [5000, 18000], "pulseShare": 0.35, "toastShare": 0.7, "idleNoteMs": 35000,
             "minToastGapMs": 12000, "rejectBurst": { "count": 2, "withinMs": 10000 }, "maxPerObjective": 3, "toastShowMs": 3500 },
  "places": [
    { "id": "board",   "marker": "SPOT_banhmi_board", "roles": ["cook"], "vi": "Quầy bánh mì", "en": "Bánh mì bench" },
    { "id": "stove",   "marker": "SPOT_stove", "roles": ["cook"], "vi": "Bếp niêu", "en": "Claypot stove" },
    { "id": "counter", "marker": "SPOT_counter_staff", "roles": ["cashier", "owner"], "vi": "Quầy thu ngân", "en": "Cashier counter" },
    { "id": "bar",     "marker": "SPOT_bar", "roles": ["cashier", "owner"], "vi": "Quầy nước", "en": "Drinks bar" },
    { "id": "host",    "marker": "SPOT_host", "roles": ["owner", "cashier"], "vi": "Cửa đón khách", "en": "Host stand" },
    { "id": "door",    "marker": "SPOT_way_door_out", "roles": ["guest_walk"], "vi": "Cửa quán", "en": "Front door" },
    { "id": "patio",   "marker": "SPOT_patio", "roles": ["owner", "guest_walk"], "vi": "Hiên ngoài", "en": "Patio" }
  ],
  "roles": {
    "cook": {
      "title": { "vi": "Ca bếp trưa", "en": "The lunch shift in the kitchen" },
      "intro": { "vi": "11:00 · Quán vừa mở. Bạn vào bếp, Loan Anh ra quầy.", "en": "11:00 · The shop just opened. You take the kitchen; Loan Anh takes the front." },
      "objectives": [
        { "id": "cook.walk", "optional": true, "after": [],
          "text": { "vi": "Nhấn vào quầy bánh mì để đi tới đó", "en": "Tap the bánh mì bench to walk there" },
          "hints": [{ "vi": "Nhấn thẳng vào quầy gỗ có khay rau.", "en": "Tap the wooden bench with the herb trays." }],
          "target": { "kind": "spot", "marker": "SPOT_banhmi_board" },
          "done": { "any": [{ "event": "player_moved" }, { "event": "player_action" }] } }
      ]
    }
  }
}
```

Predicates are a **closed registry** in `objectives.ts` (unknown keys fail `parseStory`): `{ event: SimEventType, where?: Record<path, value>, by?: 'player' }` (by player = the event follows an accepted `player_action` of the played character in the same tick, or carries `by: 'player'`), `{ count: n, of: predicate }` (counted after the objective became active), `{ has: 'prompt', kind, step? }`, `{ zone: WalkZone }` (played character's zone), `{ ui: 'bench_open' | 'order_tray_open' | 'drawer_open' }`, `{ all: [...] }`, `{ any: [...] }`, `{ not: predicate }`. Targets: `{ kind: 'prompt', prompt, step? }` (card or dock button), `{ kind: 'spot', marker }` (ground ring + edge arrow), `{ kind: 'actor', who: 'partner' | 'queue_head' | 'my_guest' | 'seat_party' }` (label pulse), `{ kind: 'hud', id }` (a bench tray, the payment row…).

### 6.3 Objective graphs per role (shipped content; all text editable)

**Đầu bếp — "Ca bếp trưa"**

| Id | After | Objective (vi) | Done when | Target |
| --- | --- | --- | --- | --- |
| `cook.walk` (optional) | — | Nhấn vào quầy bánh mì để đi tới đó | `player_moved` or any action | spot `SPOT_banhmi_board` |
| `cook.first` | — | Có phiếu mới! Nhấn **Làm** trên phiếu đầu tiên | `player_action` cook_step / build_start | prompt `cook_step` |
| `cook.toast` | first | Nướng bánh: phiếu ghi bánh thường hay ổ lớn? | `step_started{name:toast}` by player | prompt `cook_step` step toast |
| `cook.build` | toast | Kẹp bánh mì đúng như phiếu (xem chip trên phiếu) | `banh_mi_built{by:player, accuracy:1}` | prompt `build_start`, then hud bench |
| `cook.crisp` | first; available while a crisp prompt exists | Nhấc nắp niêu đúng lúc để cơm cháy giòn | crisp step by player with `crispy:true` | prompt `cook_step` urgent |
| `cook.soup` (optional) | first; available when a phở/bún bò ticket exists | Trụng bánh phở rồi chan nước dùng | `step_done{name:bowl}` by player | prompt `cook_step` step blanch |
| `cook.moment` (optional, M21) | build | Loan Anh đang nói với bạn: trả lời cô ấy | `couple_reply{by:player}` | actor partner |
| `cook.rush` | build, crisp | Qua giờ cao điểm: 5 phiếu do bạn làm, khách hài lòng | count 5 `handed_off` of player-cooked tickets with satisfaction ≥ 70 | — |
| `cook.free` | rush | Xong ca! Giờ tự do: nhấn chỗ khác để đi dạo, hoặc thử vai khác | (end beat) | — |

**Thu ngân — "Quầy thu ngân"**: `cash.greet` (Chào khách bằng đúng ngôn ngữ: `guest_greeted{matched:true}` by player) → `cash.listen` (Nghe khách dặn và ghi đúng món, đúng ý: `order_placed` by player with no `order_mistake` for that guest) → `cash.drink` (Khách muốn uống gì? Thêm nước: `order_placed{drinkId}` by player) → `cash.id` (available when an alcohol order is at the counter: Khách gọi bia: xem ID trước: `id_checked` by player) → `cash.make` (Pha ly nước cho khách: `drink_step` done by player) → `cash.handoff` (Đóng túi và giao món: `handed_off` by player) → `cash.moment` (optional, M21: Loan Anh bận quá, giúp một tay: `couple_help` by player) → `cash.free`.

**Chủ quán — "Phòng ăn của Loan Anh"**: `owner.greet` (Chào khách ở cửa) → `owner.seat` (Xếp nhóm khách vào bàn vừa đủ chỗ: `guest_seated` by player, table seats ≥ party and ≤ party + 2) → `owner.run` (Bưng món ra bàn) → `owner.check` (Hỏi thăm một bàn) → `owner.bus` (Dọn một bàn) → `owner.moment` (optional, M21: Sơn có vẻ mệt, mời anh nghỉ xíu: `couple_moment{kind:rest}` started by player) → `owner.free`.

**Khách · đi bộ — "Một bữa trưa ở AS"**: `walk.door` (Nhấn vào cửa quán để đi vào: guest reaches the queue; teaches tap to move) → `walk.order` (Gọi bánh mì theo ý bạn: thêm pate? ổ lớn? nhiều ớt?: `choose_order` with a bánh mì and ≥ 1 non-default part) → `walk.drink` (optional: Gọi thêm một ly nước) → `walk.eat` (Ăn và khen món nếu thích: `guest_said` or eating ≥ 50 %) → `walk.leave` (Ra về).

**Khách · ô tô — "Ghé làn xe"**: `car.speaker` (Lái tới loa gọi món) → `car.order` (Gọi món ở loa) → `car.pay` (Trả tiền ở cửa sổ) → `car.leave` (Lái đi).

Each role chapter shows its **intro beat** as a 2-line card (phone: a toast-sized banner) when the role starts, and a short beat when an objective activates (e.g. "Phiếu T015: bánh mì thịt nướng, khách dặn không pate."), at most one beat per 20 real seconds.

### 6.4 When the player seems stuck (signals)
`hints.ts` keeps a tiny state machine per played session, fed by: player input (tap, click, key on the scene or HUD), snapshots (prompts with `assistAt`, `urgentUntil`), events (`player_action`, `player_action_rejected`, `player_moved`), the bench state and the real clock (`performance.now()` in the UI, paused while the game speed is 0 or a dialog is open).

| Signal | Condition | Response |
| --- | --- | --- |
| Idle with work | no input for T while the active objective has a live target, or any prompt exists | hint ladder §6.5 |
| Reject burst | ≥ 2 `player_action_rejected` within 10 s | immediate level-2 toast with the reason-specific text (e.g. after `station_busy`: "Lò đang bận, thử phiếu khác trước nhé") |
| Wandering | ≥ 3 `player_moved` in a row with no work action while a prompt is older than half its assist time | level-2 toast "Có 2 việc đang chờ ở bếp" + edge arrow to the oldest prompt's place |
| Urgent | a prompt with `urgentUntil` and < 50 % of the grace left, no input since it appeared | immediate pulse + toast (also in Only-when-stuck mode): "Nhấc nắp ngay!" |
| Bench dwell | bench open, no `build_add` for 6 s | the next tray that differs from the phiếu pulses (Story) or a toast "Xem phiếu: khách dặn không pate" (Only-when-stuck) |
| Nothing to do | no prompt for 35 s (`idleNoteMs`) | one note: "Đang vắng khách — đi dạo, ghé thăm Loan Anh, hoặc thử vai khác" |

### 6.5 Hint ladder and timing against auto-assist
- Let `A` = real milliseconds until the oldest relevant prompt's `assistAt` at the current speed (`(assistAt − now) / speed × 1000`), or 30 000 when no assist is pending.
- **Level 1 — glow:** at `clamp(pulseShare × A, 3 s, 8 s)` after the last input: the target pulses (card/dock button outline, ground ring at the marker, actor label). No text. Reduced motion: a static 3 px outline instead of a pulse.
- **Level 2 — toast:** at `clamp(toastShare × A, 5 s, 18 s)`: one-line toast with the objective's next hint (`hints[i]`, cycling), shown for 3.5 s.
- **Level 3 — note:** shortly before assist acts (`A − 1.5 s`, only if ≥ 2 s): "AI sẽ làm giúp việc này" / "The AI will do this one for you" so the help never feels like a theft.
- Rules: at most one toast visible; at least 12 s between toasts; at most `maxPerObjective` (3) toasts per objective occurrence; none while a dialog, the bench, a moment card or the drawer is open (they have their own guidance); every toast is also an activity-log line (`aria-live=polite`, throttled to one per 2 s).
- With the default assist (90 game-s) at the Story speed 4×, `A ≈ 22 s`: glow at 7.7 s, toast at 15.4 s, note at 20.5 s. At 8×: glow 3.9 s, toast 7.9 s, note 9.8 s. The ladder always fits before assist.
- An objective done by **auto-assist** does not count ("by player" predicates) and stays active for the next occurrence; its hint text switches to "Lần sau thử tự làm nhé" for one toast.

### 6.6 Objective chip and beats (UI)
- `Story/ObjectiveChip.tsx`: one line, top centre (desktop: under the role top bar; phone: §11.5), icon + text, a small "1/6" progress; tap → expands to 2 lines and a **Bỏ qua / Skip** link for optional objectives; `aria-live=polite` announces a new objective once.
- `Story/HintToast.tsx`: the single toast slot used by hints (and beats on phones).
- Scene targets: `diorama/feedback/targetRing.ts` draws one DOM ring at a marker (projected by `views.activeCamera`) and one edge arrow when it is off screen (aria-hidden, zero draw calls).

### 6.7 Persistence
`Hud/prefs.ts` gains `guidance: 'story' | 'stuck' | 'off' | 'auto'` (auto = per role as §6.1) and `storyDone: Partial<Record<RoleId, string[]>>` (objective ids only). Cài đặt gets **Chơi lại cốt truyện / Replay the story** (clears `storyDone`). Nothing else is stored; v5 §14's localStorage rule is amended accordingly (§15).

---

## 7. Tap to move (M20)

### 7.1 Tap intent (render, pure: `src/diorama/tapIntent.ts`)
A tap or click on the canvas while role-playing resolves, in this order:
1. **An actor** (proxy hit, v5 §8.5). If the played role has a prompt aimed at that actor (cashier → the queue head: greet / take the order; owner → a waiting party: start seating; walk-in → the cashier: order when it is your turn), open that action's card. **Amends v5 §8.1 step 5:** only when no such action exists does the tap open the try-role dialog. The Thử vai list is unchanged.
2. **A hotspot or station** (claypot, bench, oven, soup pots, bar, a table, the door). If a prompt matches that station or table, do it (cook: `cook_step` / `build_start`; owner: the table for the pending seat; bar: `drink_step`). Otherwise walk there (`move_to` with the station's marker position).
3. **The ground / floor.** Raycast against the floor plane (interior floor height inside the restaurant footprint, ground elsewhere), round to 0.05 m, classify with `walkZoneAt(x, z, spots)` (§7.2) and send `move_to`. A tap ring (DOM) marks the spot at once; a rejected move turns it into a small cross and a toast ("Không vào được chỗ này" / "You can't go there").
4. **Car guest:** no free movement; a tap on the lane ahead of the car = **Lái tới** when a gate is waiting.

Drag still orbits/pans the camera; a tap is ≤ 250 ms and ≤ 8 px of movement (pointer down→up), so camera drags never send moves.

### 7.2 Zones (`src/diorama/walkZones.ts`, pure)
- `walkZoneAt(x, z, spots)`: kitchen and cashier zones from the waypoint extras (M17 adds `zone` to every `SPOT_way_*` and station `SPOT_`), indoor floor = inside the restaurant footprint and not kitchen/front, patio = inside the hull of the patio seats + 1.5 m, street = the sidewalk band around the spawn markers and the front path; anything else (lane, road, parking, neighbours) = not walkable.
- Allowed per role (sim validates, render pre-checks): cook, cashier, owner → `kitchen`, `front`, `floor`, `patio`; guest_walk → `floor`, `patio`, `street` (never behind the counter or into the kitchen).
- Strict CSP (no wasm): guests walk with the straight nav plus the door routing of v5 §7.5; the target is clamped into the zone's box so nobody walks through a wall. Staff always use the waypoint nav (`staffNav`): route to the nearest waypoint, then a straight final leg.

### 7.3 Sim rules for `move_to` (`src/sim/roam.ts`, pure, used by `engine.ts`)
- Validation: control exists → role allows `move_to` → zone allowed for the role (`not_walkable`) → finite coordinates → state:
  - staff: not on break, not reserved or swapping (`rotating`), not in an open build (`busy`); a staff member busy with a job may queue the move — it starts when the job ends (only the latest queued move is kept);
  - guest_walk: phase `arriving` (outside, before joining the line) or a take-away guest in `waiting_food`; otherwise `not_ready` ("Bạn đang xếp hàng, rời hàng sẽ mất chỗ").
- Effect: the character is **roaming**: `staff.roam` / `guest.roam = target`, emits `player_moved`. The sim does not model the walk time itself (as v5: walking is presentation), but it models the **way back**:
  - The scheduler gives a roaming staff member no AI work (out-of-scope tasks for the same person are **held**). A held task waits at most `roam.holdSec` (20 game-s); then the character is called back: `roam_ended{reason:'work'}`, the HUD toasts "Sơn quay lại làm việc" / "Back to work", the AI task starts.
  - In-scope prompts keep their normal assist timers. **`move_to` never resets `idleSince`**: walking around is idle for assist purposes, so a player who only wanders can never stall the shop.
  - Any work action (or assist) ends roaming (`roam_ended{reason:'player'}`) and adds `returnSec` hands time to that first task: `same` zone 0 s, `near` 4 s (kitchen–front, front–floor, floor–patio, floor–street, patio–street), `far` 10 s.
  - Guests: an `arriving` player guest who roams stays outside (patience does not drain while `arriving`) and does **not** join the line until they move into the `floor` zone (tap the door or inside); the sim then joins them to the cashier line after `returnSec.near` (4 s), and the line position is decided by the sim, never by the walker. Auto-assist still applies: an idle roaming guest is walked into the line after `assistAfterSec`. A take-away guest who roams while `waiting_food` is called back `holdSec` after the bag is ready (`roam_ended{reason:'phase'}`), and the hand-off waits for them. The render never reports positions back to the sim.
- Snapshot: `roam` points let the render walk the character to the exact tapped point; replay reproduces it (the point is in the command).

### 7.4 Accessible equivalent: **Đi tới… / Go to…**
A list (in the role sheet / phone drawer) of the role's `story.json` `places` plus "Bàn 1…11" for owner and walk-in; each entry sends `move_to` with its marker position. Keyboard: `G` opens it. The list is the screen-reader path; the scene tap is the visual path.

### 7.5 Render
- `MiniPhoenix` API: `tapIntent` is computed in the view (it needs the active camera, pick proxies and the snapshot); `onTap?(intent)` replaces the role-play use of `onPick` (hot spots outside role play keep `onPick`).
- Walkers: on a snapshot whose `roam` changed, the played actor's walker gets the point as its goal (`idle` clip on arrival, facing the camera's forward); reduced motion snaps. The follow camera follows as usual; its collision handles the patio and the dining room.
- Perf: one DOM ring + one arrow; no new meshes.

---

## 8. Loan Anh & Sơn moments (M21)

### 8.1 Tone and rules
- They are husband and wife running a shop together: warm, everyday, a little playful. Sơn speaks as **anh** and calls her **em**; Loan Anh speaks as **em** and calls him **anh**. They use pronouns rather than names (so the role-only labels while playing are never contradicted); a line may use `{to}` (the partner's `staff.json` address) at most in one line per moment kind.
- Physical: shoulder pat, a hand on the arm, sharing a cup, and at closing a short hug and one kiss on the cheek before they walk home together (Son, v6.1; v6.1 §2.2). Heart emotes. Nothing more.
- Moments never interrupt a guest who is being served (the speaker must be idle), never happen during a swap or a scheduled break, and are short (one line + one reply).

### 8.2 The six kinds (content `src/content/couple.json`, logic `src/sim/couple.ts`)

| Kind | Trigger (game time, sim state) | Speaker → to | Effect | Animation / emote |
| --- | --- | --- | --- | --- |
| `help` | one post has ≥ `backlog` (4) eligible, not-running tasks for ≥ `busySec` (60) **and** the other person has been idle ≥ `idleSec` (20) | the idle one → the busy one | **help**: the helper takes the oldest eligible task of the other post once, without the cross-cover penalty (skill still applies); emits `couple_help` | helper `pat_shoulder` on arrival, heart over the helped |
| `rest` | a busy stretch ends: a person was hands-busy ≥ 75 % of the last `busyStretchSec` (1500) and the shop backlog dropped to ≤ 1 | the less tired → the more tired | **rest**: offer a `breakSec` (120) break; accepted by the AI with `acceptShare` 0.7 (couple stream) only if the speaker is present and not on break; the break is `staff_break_started{reason:'couple'}` and the speaker covers by the existing solo rule | speaker `pat_shoulder`; the resting one `drink` with a cup at `SPOT_handoff` |
| `handoff` | `staff_rotated`, with `chance` 0.5 | the outgoing cook → the incoming cook | none (replaces the generic `rotation_handoff` line that time) | both `nod`, then `high_five` (existing clip) |
| `quiet` | open, no guest in the shop and no open ticket for `emptySec` (300) | alternates (couple stream) | **share_drink**: both get a `couple` job of `shareSec` (20) at `SPOT_handoff` (the scheduler treats them as busy, like a swap; a guest arriving waits at most 20 s) | `cheers_cup` (new) with `SM_prop_cup`; hearts |
| `compliment` | a guest's `compliment` event about a cook's dish, `chance` 0.5 | the front person → the cook | none | heart over the cook |
| `closing` | after `close_shop`, the shop becomes idle; once per day | alternates (the AI partner when one of them is played) | **walk_home** (v6.1): both get a `couple` job of `walkHomeSec` (60), then `went_home` | `hug` (both) then `cheek_kiss` (the speaker), two hearts; shop lights off; walk side by side along `PATH_walk_home` to `SPOT_home`; fade; day-end card (v6.1 §2.2) |

Rate limits (all in `couple.json` `policy`, game seconds): global `minGapSec` 600 between moments; per-kind `cooldownSec` (help 900, rest 2700, quiet 1800, compliment 1200, handoff and closing 0 but once per swap / per day); `maxPerDay` 8. The director adds a **real-time** guard: at most one moment bubble per 45 real seconds; a moment that arrives sooner shows only its emote and a log line. Moments never play in reduced motion with animation (snap poses, emotes static) but always appear in the log.

### 8.3 `couple.json` schema

```json
{
  "version": 1,
  "note": "Loan Anh & Sơn moments (v6 8). speaker/to are staff code keys, never shown. Lines are original; Son and Loan Anh may rewrite any.",
  "policy": { "minGapSec": 600, "maxPerDay": 8, "replyWindowSec": 20, "replyDelaySec": 3, "langWeights": { "vi": 0.7, "mix": 0.3 } },
  "moments": {
    "help":       { "cooldownSec": 900,  "backlog": 4, "busySec": 60, "idleSec": 20, "effect": "help", "clip": "pat_shoulder", "emote": "heart" },
    "rest":       { "cooldownSec": 2700, "busyStretchSec": 1500, "busyShare": 0.75, "backlogMax": 1, "breakSec": 120, "acceptShare": 0.7, "effect": "rest", "clip": "pat_shoulder", "emote": "heart" },
    "handoff":    { "cooldownSec": 0, "chance": 0.5, "effect": "none", "clip": "high_five", "emote": "heart" },
    "quiet":      { "cooldownSec": 1800, "emptySec": 300, "shareSec": 20, "effect": "share_drink", "clip": "cheers_cup", "emote": "cup" },
    "compliment": { "cooldownSec": 1200, "chance": 0.5, "effect": "none", "emote": "heart" },
    "closing":    { "cooldownSec": 0, "effect": "walk_home", "clips": ["hug", "cheek_kiss"], "emote": "heart", "walkHomeSec": 60, "reofferSec": 600, "noReplyWindow": true }
  },
  "lines": [
    { "id": "help-son-open-1", "moment": "help", "part": "open", "speaker": "son",
      "vi": "Để anh cho, em nghỉ tay xíu.", "en": "Let me take this one, love.", "mix": "Để anh cho, em relax xíu nha." },
    { "id": "help-anh-reply-1", "moment": "help", "part": "reply", "speaker": "anh", "accept": true,
      "vi": "Thương ghê!", "en": "Aww, you're the best.", "mix": "Thương ghê, thank you nha!" }
  ]
}
```

- `part`: `open` (the first line), `reply` (the answer), `decline` (rest only: "Không sao, em làm tiếp được"). Each line has all three languages; the sim picks the language from `langWeights` (they talk to each other in Vietnamese or mixed, never English-only); the bubble shows the chosen text and, when the UI language is English, the `en` text as a small subtitle (`lang="en"`). The log line uses the UI language.
- `parseCouple` validates: every kind has ≥ 3 `open` lines per speaker and ≥ 3 `reply` lines per speaker; `rest` has ≥ 2 `decline` lines per speaker; ids unique; speakers are `anh`/`son`.

### 8.4 Shipped lines (minimum set; more variants in the file)

| Kind | Sơn (anh → em) | Loan Anh (em → anh) |
| --- | --- | --- |
| help · open | "Để anh cho, em nghỉ tay xíu." · "Đưa anh, em lo bên kia đi." · "Để anh phụ một tay nè." | "Để em phụ anh một tay!" · "Đưa em làm cho, anh lo niêu đi." · "Em làm phần này cho anh nha." |
| help · reply | "Có em đỡ ghê." · "Thương em ghê." · "Cảm ơn vợ nha." | "Thương ghê!" · "Anh giỏi quá à." · "Có anh là yên tâm." |
| rest · open | "Em nghỉ xíu đi, để anh lo." · "Ngồi uống miếng nước đi em." · "Mệt rồi phải không, nghỉ chút nha." | "Anh nghỉ xíu đi, uống nước nè." · "Anh ngồi chút đi, em trông cho." · "Đứng bếp lâu rồi, anh nghỉ chút nha." |
| rest · reply (accept) | "Ừ, anh nghỉ chút xíu thôi." · "Thương em ghê." | "Dạ, em nghỉ chút xíu thôi." · "Thương anh ghê." |
| rest · decline | "Không sao, anh còn khoẻ mà." · "Xong mẻ này anh nghỉ nha." | "Không sao, em làm tiếp được." · "Còn khách, chút em nghỉ nha." |
| handoff | "Bếp giao em nè, nóng lắm, nhớ uống nước." | "Ra quầy cười nhiều lên nha anh." |
| quiet | "Ly cà phê này anh pha cho em nè." · "Vắng khách, ngồi với anh xíu." | "Anh ơi, cà phê nè, uống chung nha." · "Nghỉ tay chút, em pha rồi nè." |
| compliment | (front → cook) "Khách khen bánh mì em làm kìa!" | "Khách khen cơm cháy của anh kìa!" |
| compliment · reply | "Nhờ em chọn bánh ngon đó." | "Nhờ anh dạy em đó." |
| closing · open | "Hôm nay vất vả rồi, mình về nhà thôi em." · "Đóng cửa rồi, về với anh nha." · "Mai mình lại mở cửa, giờ về nghỉ thôi em." | "Về nhà thôi anh, hôm nay vui ghê." · "Tắt đèn rồi, mình về nha anh." · "Hôm nay anh giỏi lắm. Về thôi." |
| closing · reply | "Ừ, về thôi." · "Thương em ghê." · "Về nhà với em." | "Dạ, về nhà thôi." · "Thương anh ghê." · "Mình về thôi anh." |

English and mixed variants follow the same meaning ("Let me take this one, love." · "Take a little break, I've got it." · "Thương ghê, thank you nha!"). No line mentions anything from the private letter.

### 8.5 During role play
- **The partner speaks to the player.** When the moment's `to` is the played staff member, the speaker (AI) says the open line; the role HUD shows a **moment card** (`Roles/MomentCard.tsx`; phone: a speech chip above the dock) with 2–3 reply buttons from the played character's `reply` (and `decline` for rest) lines in the UI language, e.g. as Loan Anh: **"Thương ghê!"** · **"Có anh là yên tâm."**; as Sơn offered a rest: **"Ừ, anh nghỉ chút"** · **"Không sao, anh còn khoẻ"**. A reply sends `couple_say { momentId, lineId }` → `couple_reply{by:'player', accept}`; accepting a rest starts the 2-minute break for the played character (the HUD shows "Đang nghỉ xíu · 1:52" with a heart; control stays; prompts wait; assist pauses while resting). No reply within `replyWindowSec` → the card closes quietly; for `rest` that is a decline; **the played character never speaks on its own**.
- **The player starts a moment.** When the partner is overloaded (the `help` trigger with the roles reversed), the HUD offers a card **"Loan Anh đang bận quá — Giúp một tay?"** → `help_partner` (`nothing_to_help` if the condition passed) → the played character says a `help·open` line, takes the task (it becomes an accepted action: the character walks there and works; on the other post's station the HUD shows a temporary card), the partner replies. A **Mời nghỉ / Offer a rest** card appears under the `rest` trigger when the *partner* is the tired one (`couple_say` with a `rest·open` line, then the AI accepts or declines from the couple stream).
- **The closing beat (v6.1 §2.2) is tap to accept.** When the player is Loan Anh or Sơn, the partner always opens; the HUD shows a **closing card** ("Hết ca rồi" / "Shift's over"; phone: the speech chip) with **Ôm & về nhà** (an accepting `couple_say` → hug, cheek kiss, lights off, walk home, fade, day-end card) and **Ở lại thêm chút** (closes the card; a dock button **Về nhà 🏠** stays; the partner offers again after `reofferSec` 600 game-s). The closing card has **no reply window**: nothing happens until the player taps.
- Guests' roles: moments between the two AI staff still happen and are visible (bubbles, emotes, log); no cards.
- Labels stay role-only while playing (v5 rule). The moment card's title uses the partner's role and name only in the choosing style ("Loan Anh · Chủ quán"), like the role chip.
- Story: `cook.moment`, `cash.moment`, `owner.moment` (§6.3) point at the partner; they are optional.

### 8.6 Sim (`src/sim/couple.ts`, pure)
- `CouplePolicy` = parsed `couple.json` policy + kinds + `enabled`. `ambientInputs()` and the rehearsal form default set `enabled: true`; `DEFAULT_SIM_INPUTS.couple.enabled = false` (§5.9). Rehearsal form: checkbox **Khoảnh khắc Loan Anh & Sơn** (default on).
- Tick order (amends v5 §4.3): (1) jobs, (2) breaks, (3) rotation, (4) arrivals, (5) lane, (6) seating/patience, (7) dispatch, **(8) couple update**, (9) samples. `detect(state, now)` returns at most one proposal per tick, in kind order closing > help > rest > compliment > handoff > quiet; the engine applies it (emits `couple_moment`, starts the effect), then schedules the AI reply `replyDelaySec` later (unless `awaitPlayer`).
- `help` grants a one-task token honoured by the *next* dispatch; if nothing is assigned within 10 s the moment is dropped (no event), so a `couple_moment{help}` always comes with a `couple_help`.
- Report counts (`couple` block) and `rest` breaks show in the break section with "(nghỉ xíu)".

### 8.7 Render
- Director: bubbles with `kind: 'couple'` get priority over ambient guest lines (max 4 bubbles still applies), emote `heart` / new `cup` (`feedback/emotes.ts` gains `cup`), clips `pat_shoulder`, `cheers_cup`, `hug`, `cheek_kiss` (M17 adds them; v6.1 replaced `side_hug`), both actors face each other (yaw toward the partner) for the duration; reduced motion: no clip blending, a held pose and static emotes.
- Walks: for `quiet`, `rest` and `closing` the staff walk to `SPOT_handoff` (existing) using the waypoint nav; for `help` the helper walks to the task's station as usual.
- **Closing (v6.1 §2.2):** the beat runs at 1× (the view restores the speed after), ≤ 20 real seconds, with a **Bỏ qua / Skip** link: hug → cheek kiss → the restaurant's glow nodes fade to 0 by intensity and the flip sign shows Đóng cửa → both leave by the back door and walk side by side (0.45 m apart) along `PATH_walk_home` → the porch light `SM_glow_home` turns on → fade to Night ink → `Story/DayEndCard.tsx` (**Ngày mới**, **Xem báo cáo**, **Ở lại ngắm phố đêm**). The camera never zooms in on the hug or the kiss. Reduced motion: four cuts with held poses (hug, cheek kiss, dark shop, lit porch), no tween or fade animation, then the card over a static dim.

---

## 9. Sơn's curly hair (M17, Blender)

- **New hair style `curly_short`** in `tools/blender/characters.py` `hair_part`, added to `HAIR_STYLES`; `looks.py` `HEROES['son']` changes `'sidepart'` → `'curly_short'` (note updated: "Stand-in for Sơn: short curly hair…"). The guest style `curly` (big soft curls) stays as it is.
- **Construction (procedural, original, deterministic):**
  1. A base cap like `crop` (`build_head(mb, B, 0.012, skip=…)`), slightly fuller at the crown (inflate 0.012 → 0.016 above z 1.12), tapered at the sides and nape (skip below z 1.0 at the sides).
  2. **Curl clumps**: 34–40 small blobs (`blob(mb, centre, r, r, r·0.9, channel, 6, 3)`, r 0.032–0.048) placed on the cap surface with a Fibonacci-sphere distribution restricted to the top and upper back (z ≥ 1.06; front hairline y < −0.10 only above z 1.10), radius and outward offset varied with `random.Random(1994)` (seeded, so every export is identical). Channels alternate `CH_HAIR.base` / `.light` / `.dark` by a fixed pattern so the toon shading reads as separate curls.
  3. A **fringe** of 5 curls along the front hairline, slightly forward (−0.02 y) so the curly silhouette shows from the default high camera.
  4. Hull outline on (`hull=True`, default), so the bumpy silhouette gets the ink outline.
- **Budget:** ≤ 1 800 triangles for `SK_hair_curly_short` (curls 6×3 segments); one more skinned part in `chars_base.glb` (`SK_hair_curly_short`), same atlas material, so **+0 draw calls** at runtime (hair is merged with the character's parts as today). `chars_base.glb` ≤ +12 KB for the hair.
- **Hats:** the cook toque (`SM_prop_hat_cook`) and the front cap (`SM_prop_cap_front`) must sit on the curls without the curls poking through the hat's sides. `looks.py` hero entries gain an optional `hatFit: { scale: 1.08, lift: 0.015 }` that `characters.py` writes into the hat attach extras for Sơn; `character.ts` applies it when attaching hats (read from the look, never hard-coded). Under a hat, curls below the hat band still show (sides and fringe).
- **Checks:** `preview_chars.py` renders Sơn front, ¾ and back, bare-headed, with the toque and with the cap, at the default overview zoom and at follow-camera distance; the M17 report attaches them. Readability goal: at default overview zoom on a 390 px screen the head outline reads "curly" (bumpy) next to Loan Anh's smooth bun.
- **Privacy:** this is stand-in art (no likeness, no photo reference). The private gift build may still swap in a likeness via the same scripts (v5 §14 unchanged).

---

## 10. Art and markers for v6 (M17)

### 10.1 Layout (`tools/osm/corner.layout.json`)
New block `lot.stations_v6` (starting values; the Blender agent checks fit in preview renders and may adjust within the same zones):

```json
"stations_v6": {
  "_comment": "v6 10.1: bánh mì oven on the board's back shelf, soup pots and fryer on the prep island, drinks bar in the cashier zone.",
  "oven":  { "anchor": "banhmi_board", "dx": 1.0, "shelf": true },
  "soup":  { "island": "west", "pots": 2 },
  "fryer": { "island": "east" },
  "bar":   { "zone": "cashier", "fridge": { "x": 7.2, "y": 9.6, "w": 0.7 }, "tower": { "x": 5.6, "y": 9.9 } }
}
```

### 10.2 Markers (exported to `spots.json`, added to `required_names.json`)

| Marker | Meaning | Extras |
| --- | --- | --- |
| `SPOT_oven` | toaster oven (staff stands here to toast) | `zone: kitchen` |
| `SPOT_soup` | stockpots on the island | `zone: kitchen` |
| `SPOT_fryer` | fryer on the island | `zone: kitchen` |
| `SPOT_bar` | drinks bar in the cashier zone (staff side) | `zone: front` |
| every `SPOT_way_*` | waypoints gain a zone | `zone: kitchen / front / floor / patio / street` |
| station spots (`SPOT_burner_*`, `SPOT_grill`, `SPOT_banhmi_board`, `SPOT_rolls`, `SPOT_drinks`, `SPOT_pack`, `SPOT_counter_staff`, `SPOT_window`) | zone for tap intent | `zone` |
| `SPOT_home` (v6.1) | the couple's casita porch, end of the closing walk | `hint: "home porch"`, `face_deg` |
| `PATH_walk_home` (v6.1, `paths.json`) | back door → across the lane and Side Street → the casita | — |
| `SM_home`, `SM_glow_home` (v6.1, meshes) | the casita (merged static, `zone: far`, ≤ 1 500 tris) and its porch light (kept separate, glow material) | — |

The `home` block of `corner.layout.json`, the crosswalk at y = 30 and the casita are specified in v6.1 §2.3.

`export_all.py` writes the new `zone` extra; `markers.ts` reads it. AGENTS.md "Marker extras" gains `zone`.

### 10.3 Props (`tools/blender/props.py`, `interior.py`, `restaurant.py`)
- Kitchen statics (merged, zone `building`, +0 draw calls): `props.toaster_oven` (2-slot countertop oven), `props.ingredient_trays` (pâté tub, butter, five filling pans with distinct colours from the palette, cucumber, pickles in a jar, herb bunches, chili dish, soy bottle), `props.stockpot` ×2 with lids and a ladle, `props.fryer` (basket), `props.noodle_baskets`.
- Bar (cashier zone, merged): `props.drink_fridge` (glass-door fridge: body merged; the glass door uses the existing `SM_frontwall_glass` material, so it merges into that group, +0), `props.beer_tower` (2 taps, generic, no brand marks), a fruit basket (oranges, pineapple), a sugarcane bundle, a blender, a wine rack with 4 unlabeled bottles, a glass rack.
- The fridge's inner light: one emissive quad merged into `SM_glow_lanterns` (shared glow material; on at all times inside the interior view, at night outside) → +0 draw calls.
- Hand / table props in `chars_base.glb` (`PROP_NAMES` += `bottle`, `can`, `glass_wine`, `glass_beer`, `juice_cup`, `id_card`, `banhmi_wrapped`, `soup_bowl`): ≤ 150 triangles each, atlas material. Shown at most 6 at once (Low 2, Saver 0), pooled.
- Labels and signs: no brand logos; beer cans show a plain colour band; the board text never shows a trademark logo (names only, as text).

### 10.4 Menu board v6 (`textures.py`)
- The painted board reads `menu.json` items with `board: true` (≤ 12) and their names/prices (from `menu.json` for `g-` items, from `menuData.ts` otherwise; never typed in the script): three columns **Bánh mì · Cơm & Phở · Nước** (the two signature bánh mì first, with a star and "Món đặc trưng"), a line "Ổ lớn +$2 · Thêm trứng +$1.5", small doodles per class. DejaVu Sans; check the diacritics test string on the texture.
- The outdoor drive-thru menu board (`SPOT_menuboard`) shows only non-alcoholic items (same script, filter `alcohol != true`).

### 10.5 Animations (`anims.py`)
New clips: `pat_shoulder` (24 frames, one arm reaches to the partner's shoulder height, returns), `cheers_cup` (30 frames, raises a cup to chest height, small nod), **`hug`** (v6.1, replaces `side_hug`: 40 frames, both arms around the partner at shoulder-blade height, heads beside each other, both stay upright; paired by facing at 0.55 m, no physics), **`cheek_kiss`** (v6.1: 24 frames, lean in 8°, head tilts toward the partner's cheek height, back; one-sided), `show_id` (20 frames, hand forward at chest height), `ladle_soup` (loop, for the soup station), `fry_basket` (loop, for the fryer). Station clips: `oven`/`toast` reuses `assemble_banh_mi`'s reach; `bar` reuses `pour_coffee`. Clip names are added to plan v4 §4.2's list in this section (they are the only new names). `chars_base.glb` ≤ +10 KB for clips.

### 10.6 Budgets (Blender report per glb)
`restaurant.glb` ≤ +12k triangles and ≤ +180 KB optimised; plain twin ≤ +0.6 MB; static draw calls +0 (merged). `chars_base.glb` ≤ +40 KB total (hair, props, clips). Report the numbers as the blender rule requires.

---

## 11. Phone mode (M16)

### 11.1 Target devices and facts
- **Galaxy A73** (Android, Chrome / Samsung Internet): 412 × 915 CSS px portrait, DPR ≈ 2.6. Fullscreen API: yes. `screen.orientation.lock('landscape')`: yes, but only while in fullscreen.
- **iPhone 17** (iOS Safari): about 402 × 874 CSS px portrait, DPR 3, a Dynamic Island (landscape: ~59 px inset on one side, ~21 px home indicator at the bottom). Element Fullscreen API: **no** on iPhone (v5 fill mode is used). `screen.orientation.lock`: **not supported** (rejects or is missing). The user may also have the iOS portrait orientation lock switched on.
- Both are phone-like by `quality.ts` `isPhoneLike` → start on Low, ceiling Medium, 30 fps cap (perf pass; unchanged).

### 11.2 Entry: the user chooses
- **On the first visit of the simulator on a phone-like device** (and whenever `prefs.phoneMode` is `null`), before the opening, a small chooser card (`Hud/PhoneChooser.tsx`, in-tree, focus trapped): title **"Chơi trên điện thoại?" / "Playing on a phone?"**, two big buttons **📱 Chế độ điện thoại — xoay ngang / Phone mode — landscape** (primary) and **Giữ như cũ / Keep the normal view**, and the note "Bạn đổi lại được trong Cài đặt." The choice is saved (`prefs.phoneMode: 'on' | 'off'`).
- A **📱** toggle is always available: in the scene header (normal layout), in the ≡ menu (phone mode) and in Cài đặt ("Chế độ điện thoại"). On desktop it is offered only in Cài đặt (useful for testing, labelled "Giả lập điện thoại").
- Phone mode entered from a saved preference on a later visit does **not** auto-enter fullscreen (that needs a user gesture); the first tap on the scene ("Chạm để vào game / Tap to play" overlay, one line) does it.

### 11.3 Turning landscape (`src/components/Simulator/phone/phoneMode.ts`, pure with injected deps)

```ts
export interface PhoneModeResult { fullscreen: FullscreenMode; locked: boolean; layout: 'landscape' | 'rotate_prompt' | 'css_rotated' | 'portrait' }
/** Call synchronously inside the click handler (user activation), like enterFullscreen. Never throws. */
export async function enterPhoneMode(root: HTMLElement, deps?: PhoneDeps): Promise<PhoneModeResult>;
export async function exitPhoneMode(state: PhoneModeResult, deps?: PhoneDeps): Promise<void>;
export function watchOrientation(cb: (landscape: boolean) => void, deps?: PhoneDeps): () => void;
```

1. `enterFullscreen(root)` (v5 helper) → `'native'` or `'fill'`.
2. If `'native'` and `screen.orientation?.lock` exists: `await screen.orientation.lock('landscape')` inside try/catch → `locked`.
3. Layout: landscape already (or locked) → `'landscape'`. Otherwise (iPhone, or lock refused) → **`'rotate_prompt'`**: a non-blocking overlay `Hud/RotatePrompt.tsx` with a rotate icon (static in reduced motion), **"Xoay ngang điện thoại để chơi" / "Turn your phone sideways"**, and two buttons: **Xoay giúp tôi / Rotate it for me** (→ `'css_rotated'`, for phones with the system rotation lock on) and **Chơi dọc / Play upright** (→ `'portrait'`, minimal HUD in portrait). Turning the phone to landscape hides the prompt automatically (`matchMedia('(orientation: landscape)')` + `visualViewport.resize`).
4. **CSS-rotated landscape** (`data-phone="rotated"` on the root): the root is `position: fixed; width: 100dvh; height: 100dvw; transform-origin: 0 0; transform: rotate(90deg) translateY(-100%)`. The canvas size comes from the root's untransformed size (`offsetWidth/offsetHeight`; the existing `ResizeObserver` content box is pre-transform). Safe-area padding maps through CSS variables (`--sa-l: env(safe-area-inset-bottom)` etc. when rotated). **All canvas pointer math** (tap, drag, pinch, pick, tap-to-move) goes through one helper `phone/rotate.ts` `toLocal(clientX, clientY, rect, rotation)` that inverts the rotation; DOM buttons need nothing (transforms apply to hit testing). If the user then physically turns the phone to landscape, the CSS rotation switches off.
5. **Exit** (≡ menu → **Thoát chế độ điện thoại**): `screen.orientation.unlock?.()`, `exitFullscreen`, restore the normal layout. Leaving fullscreen with the system back gesture keeps phone mode in fill layout and shows the rotate prompt if the phone is upright.

### 11.4 Minimal HUD principles (phone mode)
- **The scene first:** at most four small clusters in the corners and one line at the top centre; nothing covers the middle 60 % of the screen except a drawer the player opened, the bench or a dialog.
- Touch targets stay ≥ 44 × 44 px but draw as 40 px round icon buttons with `aria-label`s (the hit area includes the margin).
- **Hidden in phone mode** (still reachable from the ≡ menu, still mounted for screen readers): the activity log (the `role="log"` element stays mounted, visually hidden), ticket rail, story controls, camera bar, rehearsal banner (becomes a small "Diễn tập" chip), journal, credits.
- **Bubbles:** max 3 at once, 12 px text, one line + ellipsis (tap a bubble for the full line, 4 s); the English subtitle of couple lines only on tap. **Labels:** at most 6 full labels (Saver 4), 11 px, dots for the rest.
- **Toasts:** one at a time, one line, 13 px, top centre under the objective chip, 2.5–3.5 s.
- **Safe areas:** the HUD layer has `padding: max(8px, env(safe-area-inset-*))` on all sides; the canvas stays full-bleed behind the notch. In CSS-rotated mode the insets are remapped (§11.3).
- **Drawers instead of sheets:** the v5 bottom sheet (max 45 % height) would eat a 402 px-tall landscape screen, so in phone mode the role sheet becomes a **right drawer** (40 % width, full height inside the safe area), closed by default, opened by the ≡ việc button; swipe right or the ✕ closes it.

### 11.5 Phone HUD layout per view and role (landscape)

```
┌────────────────────────────────────────────────────────────┐
│ [≡][⟵]      ( objective chip · one line )       [12:05 · 8×]│  ← top: 40 px row, safe-area padded
│                                                              │
│                         3D scene                             │
│                                                              │
│ [dock 1][dock 2][dock 3]                         [ctx][ctx] │  ← bottom: 56 px row
└────────────────────────────────────────────────────────────┘
```

| View / role | Top-left | Top-centre | Top-right | Bottom-left (thumb dock) | Bottom-right |
| --- | --- | --- | --- | --- | --- |
| Overview (not playing) | ≡ menu | — | clock · open/closed dot | **Thử vai** | camera button (tap cycles Toàn cảnh → Bếp → Làn xe; long-press = list), **Vào trong quán** |
| Interior view | ≡ | — | clock | **Thử vai** | **Ra ngoài** |
| Cook | ≡, ⟵ (Về toàn cảnh) | objective chip (Story) | clock · speed (tap cycles 4/8/15, long-press = pause) | up to 3 next-action buttons from the cook cards (icon + 1 word: "Nướng", "Kẹp", "Nhấc nắp!" in lantern yellow with a countdown ring when urgent) | **Phiếu (n)** → drawer; burner rings stay in the scene |
| Cashier | ≡, ⟵ | objective chip | clock · speed | **Chào** (language chip cycles VI/EN/Song ngữ), **Gọi món** (opens the order tray as a bottom tray 55 % height with the "Khách nói" chip), **Xem ID** when needed | **Giao (n)**, **Nước (n)** → drawer tabs |
| Owner | ≡, ⟵ | objective chip | clock · speed | up to 3 of **Chào · Xếp bàn · Bưng · Hỏi thăm · Dọn** (only those with prompts) | **Bàn** → drawer with the mini floor plan; tapping a table in the scene works directly while seating |
| Walk-in guest | ≡, ⟵ | 6 dots for the checklist (current one filled) instead of the chip; chip text on tap | clock | context: **Gọi món** / **Khen món** / **Ra về** | — |
| Car guest | ≡, ⟵ | "Xe thứ 3" chip | clock | **Trả tiền** at the window | big **Lái tới ▶** (72 px, right thumb) |
| Bench open (cook) | — | — | — | bench panel takes the right 46 % (§3.6) | — |
| Moment card (M21) | — | — | — | a speech chip above the dock with 2–3 reply buttons | — |
| Dialogs (try role, phone chooser) | centred card, max 88 % width × 86 % height, scrollable | | | | |

Portrait with phone mode on (**Chơi dọc**): the same clusters, with the drawer becoming a bottom drawer (max 50 % height) and the dock above the home indicator.

### 11.6 Implementation notes
- `MiniPhoenixView.tsx` (1 268 lines) is split again first: `Hud/PhoneHud.tsx` (layout shell), `Hud/PhoneDock.tsx`, `Hud/PhoneMenu.tsx` (≡ sheet with every hidden control), `Hud/PhoneChooser.tsx`, `Hud/RotatePrompt.tsx`; role HUDs receive `layout: 'desktop' | 'phone'` and render their dock buttons through a `dockActions(cards)` helper in `roleModel.ts` (pure, tested).
- The root carries `data-phone="off | landscape | rotated | portrait"`; CSS keys on it (as v5 keys on `data-fullscreen`).
- Quality: phone mode does not change the tier logic; it lowers `maxLabels` to `min(tier cap, 6)` and bubbles to 3 through the existing setters.

---

## 12. Performance budgets (v6 additions to v5 §12 and the perf pass)

| Item | Saver | Low | Medium | High |
| --- | --- | --- | --- | --- |
| Draw calls, overview (v5 caps unchanged) | ≤ 140 | ≤ 140 | ≤ 150 | ≤ 150 |
| …of which v6 may add | +0 | +2 | +2 | +2 |
| Draw calls, follow camera (v5 caps unchanged) | ≤ 130 | ≤ 130 | ≤ 140 | ≤ 150 |
| …of which v6 may add (bánh mì layers 1, drink props ≤ 2, wrapped bánh mì 1) | +0 | +3 | +4 | +4 |
| Draw calls, interior view (v5 caps unchanged) | ≤ 120 | ≤ 120 | ≤ 135 | ≤ 140 |
| Bánh mì layer instances (one InstancedMesh) | 0 | 12 | 12 | 12 |
| Drink / table props visible | 0 | 2 | 6 | 6 |
| Full labels (phone mode) | 4 | 6 | 6 | 6 |
| Bubbles (phone mode / normal) | 2 / 3 | 3 / 4 | 3 / 4 | 3 / 4 |
| FPS, phone profile (4× CPU, 915 × 412 landscape and 390 × 844 portrait), every view incl. the bench open | ≥ 30 (capped) | ≥ 30 (capped) | ≥ 30 (capped) | — |
| Added download | `restaurant.glb` ≤ +180 KB, `chars_base.glb` ≤ +40 KB, content JSON ≤ +60 KB raw; no new files in `public/` except regenerated models and `spots.json` | | | |
| Main thread | hints + objectives ≤ 0.5 ms per snapshot (≤ 4 snapshots/s), tap intent ≤ 1 ms per tap, label placement unchanged (≤ 2 ms), phone HUD renders only on snapshot or input | | | |
| Sim | tick time ≤ +15 % vs `13306e6` on the default scenario (couple detection, roam checks, companion tickets); snapshot < 16 KB | | | |

`tools/perf/perf.mjs` gains the landscape phone viewport (915 × 412, DPR 2.625, touch) and a "bench open" cell; M22 reports the table.

---

## 13. Accessibility and i18n (additions)
- Every new scene interaction has a list/button equivalent: tap to move → **Đi tới…** list; bench trays → buttons; bar / soup / fryer / oven → cook or cashier cards; moment replies → card buttons; the objective target → the card it points at.
- Keyboard: `G` Đi tới list; bench digits/arrows/Enter (§3.6); `H` repeats the current hint (also for screen readers); `M` opens the moment card when one is waiting; phone mode does not remove any shortcut.
- Screen readers: the objective chip and hints go through the activity log (polite, throttled 2 s); bench adds are announced; moment lines are logged with both speakers ("Sơn: Để anh cho, em nghỉ tay xíu. — Loan Anh: Thương ghê!") using display names from `staff.json` (the log is not a label, so names are fine there).
- Reduced motion: hint pulses → static outlines; tap ring → static dot; no layer drops on the bench; couple clips → held poses; rotate prompt icon static; CSS-rotated mode itself is not motion.
- Sound off: every hint, moment and bench action has a visual and a log line.
- Contrast ≥ 4.5:1 for the chip, toasts, dock buttons and the bench chips (Cream on Night ink, Night ink on Cream, lantern yellow only with Night ink text).
- Language: all new UI strings in `Hud/text.ts` / `Roles/roleText.ts` (vi + en), content strings in `menu.json`, `banhmi.json`, `couple.json`, `story.json`, `roles.json`, `dialogue.json`. Diacritics test string checked on: the objective chip, a hint toast, the bench phiếu chips, the order tray, the moment card, the phone dock, the rotate prompt and the v6 menu board texture.

## 14. Strict CSP, sandboxed iframe, fallbacks (must keep working)
- **No WebAssembly:** tap to move uses the straight nav + door routing + zone clamping (§7.2). **No Worker:** all new commands go through the same `WorkerIn`/`WorkerOut` path on the main thread. **Fullscreen refused:** phone mode uses fill mode and the rotate prompt / CSS rotation. **No orientation API:** same.
- **No new dependencies.** Everything uses React, three.js, the Fullscreen and Screen Orientation APIs (feature-detected), and existing libs.
- `build.spec.ts` CSP variant (A20) is extended: play the cook through one bánh mì build and one tap-to-move in the CSP build.

## 15. Privacy (unchanged rules, v6 notes)
- The private letter never enters any committed file, bundle, log, screenshot or fixture. Agents never open, copy or quote `src/config/giftLetter.ts`. Couple lines are generic, original, and say nothing from the letter.
- No Google Maps data; no Hotpot Story (or any game's) art, UI, text or flow; no brand logos on props. Beer and wine have generic names only (v6.1).
- Sơn's curly hair is stand-in art; likenesses stay private-build only. No photo of Son or Loan Anh is used as a modelling reference in public assets.
- Git LFS stays empty for public assets (`git lfs ls-files` lists nothing new); new textures are generated by scripts.
- `localStorage` keys allowed (amends v5 §14): the v5 prefs plus `phoneMode`, `guidance`, `storyDone` (objective ids) in `Hud/prefs.ts` (`mini_phoenix_prefs_v1`, sanitised). Command logs, story state of a session and moment history stay in memory.

## 16. Risks

| Risk | Mitigation |
| --- | --- |
| The bánh mì bench is fiddly on a phone and slows the kitchen | Player-paced build with `minBuildSec` 20; Story speed 4×; bench assist after the normal idle time; trays limited to the current step on phones |
| Companion drink tickets and the open-ended build break scheduler invariants (no deadlock) | `assist.test.ts` extended: idle cook with open builds, idle cashier with drinks and ID checks; every ticket reaches `closed`/abandon; open build always closes on release or assist |
| Golden log churn across milestones | One regeneration step (M18); defaults keep couple moments off; a second golden for the story shop from M21 |
| Tap to move fights auto-assist or rotation | Move never resets `idleSince`; roaming holds AI work ≤ 20 s; moves rejected while reserved for a swap |
| CSS-rotated layout breaks picking and camera drags | One `toLocal` helper used by every canvas handler, unit tests for 0/90/270°, e2e with a forced rotation |
| iOS Safari: no fullscreen, URL bar, notch | fill mode + `100dvh` + `visualViewport`; safe-area variables; manual iPhone check in M16 and M22 |
| Couple moments feel spammy or cheesy | Game-time cooldowns + `minGapSec` + `maxPerDay` + a 45 s real-time guard; lines reviewable; per-kind toggles in `couple.json` |
| Alcohol content in a gift | Dine-in only, ID check, one drink, no drunk states, generic names (Son kept alcohol, Q2 resolved); Son can still switch the whole class off (`menu.json` items removed or `drinks.enabled` false) |
| More menu = more recipes = longer AI tickets in the story shop | Story-shop `dishMix` weights favour quick dishes; rehearsal shows the cost; capacities editable |
| MiniPhoenixView keeps growing | M16 splits the phone HUD out first; role HUDs get a `layout` prop instead of new branches in the view |
| Hint ladder too chatty | Max 1 toast / 12 s, 3 per objective, Only-when-stuck default after a chapter, Off available |

## 17. Decisions and open questions

### 17.1 Decisions taken here (Son may override in review; nothing blocks the work)
1. **Game-only menu** in `src/content/menu.json` (`g-` ids); `menuData.ts` and the kiosk stay unchanged; prices of new items are placeholders in the same band as the real menu.
2. **Alcohol** only for eat-in guests, one per party, after an ID check at the cashier; never for drive-thru or take-away; a guest who forgot their ID switches to a non-alcoholic drink.
3. **Drinks are companion tickets** (one main + at most one drink); the cashier makes drinks when played; the cook never does.
4. **Bánh mì accuracy is tested in the kitchen, not at the cashier:** cashier option mistakes are corrected by the guest at once (4 s), so tickets are always right; the cook's build is compared with the ticket and the guest reacts. The AI is always exact; only a player's perfect build earns the +5 bonus.
5. **The bench is player-paced in the sim** (`build_start` / `build_add` / `build_done` commands), so replays reproduce every layer.
6. **Tap to move is a sim command** with a zone and an opaque point; walking time is presentation, the way back costs 0/4/10 s; roaming holds AI work at most 20 s and never resets the assist timer.
7. **Tapping a character while playing** does the contextual action first (amends v5 §8.1 step 5); the try-role dialog opens only when there is none.
8. **Story and hints are UI-only**, real-time, always scheduled before auto-assist; Story mode defaults the role speed to 4×; progress is saved locally as objective ids.
9. **Couple moments live in the sim** (`couple` stream, six kinds, game-time rate limits) so they replay, can have effects (help, rest, share a drink) and show in reports; off in `DEFAULT_SIM_INPUTS`, on in the story shop and rehearsal; the played character never speaks without the player's tap.
10. **Phone mode is offered on phone-like devices** at first entry, uses fullscreen + orientation lock where possible, otherwise a rotate prompt with an optional CSS-rotated layout; the role sheet becomes a right drawer.
11. **Sơn's hair** becomes a new procedural `curly_short` style (short, dense, tapered sides, black); hats get a per-look fit.
12. **Golden hash** changes once, in M18, on purpose; a second golden guards the story shop from M21.
13. (v6.1, from Son's answers) **Signature bánh mì:** `bm-bbq-pork` and `g-bm-ga-xe` carry `signature: true`, come first with a star, and `bm-bbq-pork` shows as "Bánh Mì Thịt Nướng Than" in the game only (the kiosk keeps its name). The larger loaf is "Ổ lớn / Large loaf" in every shown string.
14. (v6.1) **The closing beat:** the AI partner opens when one of them is played; tap to accept with no time limit; the pair walk side by side (no hand-holding clip) to a small casita north-west across Side Street; ≤ 20 s at 1×; a day-end card follows.

### 17.2 Open questions for Son
**Answered on 2026-12-05 (v6.1 §0.1):** Q2 → keep alcohol, **generic names only** ("Bia" / "Beer"); Q3 (second half) → the signature products are **Bánh mì gà xé** and **Bánh mì thịt nướng than**, "big bread" is not used, the larger loaf is **"Ổ lớn" / "Large loaf"**; Q4 (second half) → at closing they **hug and kiss on the cheek, then walk home together** (tap to accept when played, reduced-motion version); Q5 → **curly, as planned**. The questions below keep their original text with the status marked.

1. **Menu and prices:** are the new items and placeholder prices right (phở $15.50, bún bò Huế $16, cơm tấm $14.50, gà xé $10, ổ lớn +$2, egg +$1.50, drinks $1–9)? Should any of them also go on the real kiosk menu later? (Placeholder: game only.) — **open**
2. **Beer and wine:** keep alcohol in the gift at all? If yes, real names or generic ones? — **resolved: keep, generic names only** (`g-bia-lon` "Bia lon / Beer (can)", `g-bia-tuoi` "Bia tươi / Draft beer"; `g-bia-saigon` and `g-bia-333` are dropped).
3. **Bánh mì đặc biệt:** what goes in it at AS (pâté + chả lụa + thịt nguội + xá xíu is the placeholder)? — **open**. The menu word — **resolved: "Ổ lớn" / "Large loaf"; signature products gà xé and thịt nướng than.**
4. **Couple lines:** may Son and Loan Anh review and rewrite the lines in `couple.json`? — **open**. The closing gesture — **resolved: hug, cheek kiss, walk home together** (v6.1 §2.2).
5. **Curly hair:** how curly? — **resolved: curly as planned** (short, dense, tight-ish curls, black).
6. **Phone mode:** offer the chooser automatically on phones (placeholder: yes), and is the "Xoay giúp tôi" CSS rotation acceptable for iPhones with rotation lock on? — **open**
7. **Story:** should the story chapters mention the real shop history or stay generic (placeholder: generic "Ca bếp trưa", no personal facts)? — **open**

## 18. Acceptance criteria (A1–A23 of v5 still hold)

| # | Exercise | Expected result | How |
| --- | --- | --- | --- |
| A30 | Phone-like device (A73 viewport, touch), first visit | Phone chooser appears; **Chế độ điện thoại** → root `data-phone="landscape"` (lock stubbed to resolve) and fullscreen element is the root | `phone.spec.ts` |
| A31 | Same with orientation lock rejected and portrait viewport (iPhone 17 profile, fullscreen stubbed to reject) | Fill mode + rotate prompt; **Xoay giúp tôi** → `data-phone="rotated"`, a tap on a staff member at its rotated screen position opens the try-role dialog for that person | `phone.spec.ts` + `rotate.test.ts` |
| A32 | Phone mode, overview and each role | Only the clusters of §11.5 are visible; no HUD element intersects the central 60 % box; every control ≥ 44 px hit area; safe-area variables applied | `phone.spec.ts` (bounding boxes) |
| A33 | Phone mode, role drawer and bench | Drawer opens/closes, focus moves into it and back; the bench panel takes ≤ 48 % width; the log element is still in the DOM and live | `phone.spec.ts` |
| A34 | Guest orders a bánh mì with preferences (seeded) | The order bubble names exactly the non-default parts in the guest's language; `SnapshotGuest.order` is null before the greeting | `orderPhrase.test.ts` + `engine.test.ts` |
| A35 | Play the cashier: enter the order with one wrong option, then fix it | `order_mistake{part}`, correction bubble, 4 s busy; then `order_placed{spec}` equals the guest's preferences | `player.test.ts` + `roles.spec.ts` |
| A36 | Play the cook: toast with the right bread, build a perfect bánh mì | `banh_mi_built{by:'player', accuracy:1}`, `guest_reacted{verdict:'perfect', delta:+5}`, "Đúng ý!" bubble | `player.test.ts` + `bench.spec.ts` |
| A37 | Play the cook: build with pâté on a "không pate" ticket and the wrong filling | `mismatches` = [pate, filling], verdict `wrong`, satisfaction lowered by min(26, 30) | `banhmi.test.ts` |
| A38 | Idle cook with an open build | After `assistAfterSec` the AI finishes the build (`by:'assist'`), keeps the player's parts; the shop never stalls | `assist.test.ts` |
| A39 | Dine-in guest wants beer; AI cashier | `id_checked` before `order_placed`; forgot-ID guests get the fallback drink; no alcohol ever on a drive-thru or take-away ticket over 500 guests | `drinks.test.ts` |
| A40 | Play the cashier: alcohol without ID, then with ID; alcohol for a car | `id_needed`, then accepted; `no_alcohol` for the car | `player.test.ts` |
| A41 | Drink add-on | Companion ticket finishes before the main's pack/hand-off; one bag/tray; a cancelled main cancels its drink | `engine.test.ts` |
| A42 | New dishes (phở, bún bò Huế, cơm tấm, chả giò, bún thịt nướng, bò lá lốt, the claypots) in the story shop | Each is ordered, cooked on its station and served at least once in 2 game hours (seed 2026) | `engine.test.ts` |
| A43 | Story mode, play the cook from the start | Objective chip shows `cook.first`; doing it advances; `cook.build` completes only on a player-perfect build; progress saved; **Chơi lại cốt truyện** resets | `story.spec.ts` + `objectives.test.ts` |
| A44 | Story mode, do nothing with a prompt waiting (speed 4×, assist 90) | Glow before the toast, toast before the note, note before `auto_assist`; at most one toast | `hints.test.ts` (fake clock) + `story.spec.ts` |
| A45 | Two rejected actions within 10 s | A reason-specific toast at once | `hints.test.ts` |
| A46 | Tap the patio floor as the owner, then the kitchen as a walk-in guest | Owner: `player_moved{zone:'patio'}`, walks there (fill and CSP builds); guest: `not_walkable`, red cross + toast | `tap.spec.ts` + `tapIntent.test.ts` |
| A47 | Roam as the cashier while an out-of-scope task waits | Task held ≤ 20 game-s, then `roam_ended{reason:'work'}`; first task after roaming has +returnSec; `idleSince` unchanged by moves; assist still fires | `roam.test.ts` |
| A48 | Replay a session with moves, a bench build, an ID check and a couple reply, 3 seeds × 3 runs | Byte-identical event logs | `replay.test.ts` |
| A49 | Story shop 2 game hours, couple on (seed 2026) | ≥ 3 moments of ≥ 2 kinds; gaps ≥ `minGapSec`; ≤ `maxPerDay`; each `help` has a `couple_help`; each accepted `rest` has a `staff_break_started{reason:'couple'}` | `couple.test.ts` |
| A50 | Play Loan Anh; Sơn offers a rest | Moment card with reply buttons; **Thương anh ghê** accepts: break 120 s, prompts wait, assist paused; no reply → no break and the character says nothing | `couple.test.ts` + `moments.spec.ts` |
| A51 | Golden fixtures | `default-log.sha256` changed only in the M18 regeneration commit; `story-log.sha256` exists from M21 and is unchanged after | `engine.test.ts` + git log check in M22 |
| A52 | Sơn's hair | `SK_hair_curly_short` exists, ≤ 1 800 tris, hero look uses it, hats sit on top without clipping in preview renders; `validate_names.py` passes | Blender report + `actors.test.ts` (look → part names) |
| A53 | Draw calls and fps (§12) incl. the bench open, phone landscape | Within budgets; Saver shows no layers/props | `perf.mjs` + manual phone check (A73, iPhone) in the M22 report |
| A54 | Diacritics test string on the chip, toast, bench chips, order tray, moment card, dock, rotate prompt, v6 menu board | Renders correctly | `text.spec.ts` (extended) + board screenshot |
| A55 | Public build audit | No letter words; no likeness files; no logos; LFS empty; OSM credit present | `build.spec.ts` + gift-build checks |

v6.1 adds **A56** (the closing hug, cheek kiss and walk home, built in M21) and **A71** (Son's names: no "big bread", "Ổ lớn", generic beer, signature star, built in M17–M19); both are defined in `spec/as_restaurant_v6_1_weather_city_addendum.md` §15 and are part of the v6 acceptance run in M22.

## 19. Milestones

| Milestone | Scope | Agents | Leaves the app shippable because… |
| --- | --- | --- | --- |
| **M16** | Phone mode: chooser, fullscreen + lock, rotate prompt, CSS rotation with pointer mapping, minimal HUD for the overview and the five v5 roles, safe areas, label/bubble caps | UI + Render | UI-only; normal layout unchanged; off by default on desktop |
| **M17** | Art and content groundwork: Sơn's `curly_short` hair + hat fit, kitchen/bar props, `SPOT_oven/soup/fryer/bar`, `zone` extras, new clips (incl. `hug`, `cheek_kiss`) and hand props, the home casita with `SPOT_home` / `PATH_walk_home` / `SM_glow_home` (v6.1), `menu.json` + parser (signature items, generic beer), menu board v6 | Blender + Content | New props and markers are inert until M18; no sim change |
| **M18** | Sim menu v6: recipes for the whole game menu, new stations, guest bánh mì preferences (`banhmi` stream), specs on tickets, AI build and reactions, drink add-ons (`drinks` stream, companion tickets), AI ID check, report; Thực đơn panel, order tray (lenient), director lines; **golden regeneration** | Sim + UI | AI plays the new menu end to end; v5 HUDs keep working through lenient commands |
| **M19** | The player's bánh mì and drinks: bench (desktop + phone), toast bread choice, `build_*`, cashier option entry and `wrong_option`, `check_id`, drinks tab, 3D layers on the board | Sim + UI + Render | Player-only actions; AI behaviour unchanged |
| **M20** | Story guidance, hints and tap to move: `story.json`, objectives, hint ladder, chip/toasts, tap intent, `move_to` + roaming, Đi tới list | UI + Sim + Render | Guidance can be switched off; `move_to` is player-only |
| **M21** | Loan Anh & Sơn moments: `couple.json`, `couple.ts`, effects, director, emotes/clips, moment card, the closing beat (hug, cheek kiss, lights off, walk home, day-end card; v6.1 §2.2), story moment objectives, second golden | Sim + Render + UI | Off in `DEFAULT_SIM_INPUTS`; on in story/rehearsal with rate limits |
| **M22** | v6 acceptance, performance, docs: A30–A55 plus v6.1 A56 and A71, perf table incl. phone landscape and the bench, iPhone/A73 manual checks, README/gift-build notes, the remaining §17.2 answers | QA + All | Closes v6 |

The v6.1 milestones M23–M27 (weather, the city, the airport) follow; see the v6.1 addendum §16.

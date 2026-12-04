# AS restaurant | v5 plan addendum: Loan Anh & Son, the dining room, full screen and role play

**Audience:** the coding agents (Sonnet, mid effort) that build milestones M9–M15, and Son, who reviews them.
**Precedence:** **this file supersedes `as_restaurant_v4_full_plan.md` wherever the two conflict.** Everything in v4 that this file does not change still applies (art bible §2, palette, pipeline §8, budgets §8.5, quality tiers §9.4, accessibility §10). v2 still governs privacy (the letter), allergies, live ordering, prep sheet and weather.
**Sections of v4 this file replaces or amends:** §1 modes table (role play added), §2.6 camera (two perspective modes added), §3.4–3.5 lot plan and restaurant (the building gets deeper and gets a dining room; the outdoor walk-up window becomes the indoor cashier), §4.1 hero roles (staff rotate between posts), §6.3 entities (posts, table areas, player control), §6.4 ticket lifecycle (dine-in orders before sitting down), §6.6 scheduler (posts instead of fixed roles), §6.8 report (rotation, seating areas, player), §9.2 repo layout (legacy scene removed), §10.1 HUD (full screen, interior view, role HUDs), §11 work breakdown (M9–M15 below).
**Task files:** `spec/tasks/M9.md` … `spec/tasks/M15.md`.
**State of `main` this plan was written against:** `6b30259` (M8 done). Baseline measured on that commit in headless Chrome (SwiftShader, 390 × 844, game time 11:30, 11 characters + 6 cars on screen): **77 draw calls on Low, 99 on Medium, 105 on High** (renderer.info summed over all passes incl. shadow and post), about 233k triangles (shadow pass included). Every budget below is relative to this baseline.

---

## 0. What Son asked for, in one table

| # | Request (Son's words, translated) | Where in this plan | Milestone |
| --- | --- | --- | --- |
| 1 | Remove the old scene ("cảnh cũ") from the code entirely | §3 | M9 |
| 2 | Loan Anh and Son take turns cooking | §4 | M11 |
| 3 | Full-screen simulator | §5 | M10 |
| 4 | Inside the restaurant ("vào trong nhà"): tables, seated guests, conversation, ordering | §6, §7 | M12, M13 |
| 5 | Role play ("thử vai"), Hotpot Story feel, five roles, name + role labels, "Bạn có muốn thử vai này không?" | §8, §9 | M14, M15 |

Decisions Son already made (do not re-ask): hands-on play with AI auto-assist when idle; the owner is Loan Anh and she also rotates cooking; over-the-shoulder follow camera with a clear exit button; player actions flow through the sim as timestamped commands; rehearsal stays separate from the story shop.

---

## 1. Goals and non-goals

### 1.1 Goals
1. **One scene.** Mini Phoenix is the only simulator scene. No `?scene=` switch, no legacy files.
2. **Two people, two posts, taking turns.** The sim models a **kitchen post** and a **front post**. Loan Anh and Son swap posts on a deterministic schedule (and early when the kitchen backs up). The swap is visible (they walk to each other, hand over, change hats, labels change) and has a cost (walk + hand-over time) that shows in the rehearsal report.
3. **A real dining room.** The restaurant building is deepened so the front half is a dining room with five tables, an indoor cashier counter, a menu board and warm lights. Dine-in guests walk in, queue, order at the cashier (with dialogue), get seated by the owner, are served, eat, are checked on, compliment and leave. An **interior view** ("Vào trong quán") frames it closely.
4. **Full screen** on a click, with a CSS fill fallback that works in a sandboxed iframe and on iPhone Safari.
5. **Role play.** Five playable roles. Every character carries a **name · role** label. Tapping a character (or choosing it from a list) asks "Bạn có muốn thử vai này không?"; on yes the camera goes over the shoulder of that character and the player does the work of that role with their own taps. If the player stops, the AI takes over each waiting task after a timeout, so the shop never stalls.
6. **Determinism kept.** Same seed + same inputs + same command log ⇒ byte-identical event log. Player taps are commands with a game-tick timestamp.

### 1.2 Non-goals (v5)
- Free movement (joystick/WASD walking). Characters walk on rails between marker spots; the player decides *what* to do, not where each foot goes.
- Multi-dish tickets or split bills. One dish per guest (party), as today.
- More than two staff, hiring, money/economy progression, unlocks.
- A separate interior scene file or level load (decided against, §6.1).
- Online play, saving a role-play session across reloads, analytics. Command logs live in memory only.
- Any change to kiosk, kitchen queue, order service, prep calculator or weather service (AGENTS.md rule stands).
- Copying anything from Hotpot Story. We match its *feel*: cozy, small, readable, every tap answered by a bubble, a pop or a sound.

---

## 2. Names, roles and where they live

- **Display names live in content, never in code.** New file `src/content/staff.json`:

```json
{
  "version": 1,
  "note": "Display names, owner flag and default skills. Internal staff ids ('anh', 'son') are code keys only and are never shown.",
  "staff": {
    "anh": {
      "name": "Loan Anh",
      "owner": true,
      "address": { "vi": "chị Loan Anh", "en": "Loan Anh" },
      "skill": { "kitchen": 1.0, "front": 1.0 },
      "apron": "anh"
    },
    "son": {
      "name": "Sơn",
      "owner": false,
      "address": { "vi": "Son", "en": "Son" },
      "skill": { "kitchen": 1.15, "front": 1.0 },
      "apron": "son"
    }
  }
}
```

  `skill` is a hands-time multiplier per post (1.0 = as written in `recipes.json`). Son defaults to 1.15 in the kitchen: Loan Anh is the faster cook. Son can change it; rehearsal can override it.
- `SimContent` gains `staff: StaffContent` (parsed `staff.json`), so the sim reads display names for report sentences as data. Skills and the owner flag the engine uses are `SimInputs.staffProfiles` (so rehearsal can override them); the app builds them from `staff.json` (`ambientInputs()`, `defaultForm()`), while `DEFAULT_SIM_INPUTS` keeps all skills at 1.0 (§4.2).
- **The internal staff id stays `'anh'`.** Renaming `StaffId` would churn the sim, snapshots, tests and marker hints for no user-visible gain. Rule: code never renders a `StaffId`; every visible name comes from `staff.json` through one helper `staffName(id, lang)` in `src/content/index.ts`. A unit test greps the HUD/activity-log string tables for the bare word "Anh" used as a name (allow-list: "anh/chị" pronoun forms).
- **Role names** live in new `src/content/roles.json` (shape in §10.2). The five roles:

| Role id | vi | en | Who |
| --- | --- | --- | --- |
| `owner` | Chủ quán | Owner | Loan Anh while she holds the **front** post |
| `cashier` | Thu ngân | Cashier | Son while he holds the **front** post |
| `cook` | Đầu bếp | Cook | whoever holds the **kitchen** post |
| `guest_walk` | Khách · đi bộ | Guest · on foot | any guest who arrives on foot (take-away, indoor or patio) |
| `guest_car` | Khách · ô tô | Guest · by car | any drive-thru guest |

- **Label format** (the chip over the head; §8.3): outside role play the **name alone** for staff ("Loan Anh" with the owner key mark, "Sơn"), the role text alone for guests ("Khách · đi bộ", "Khách · ô tô"); while the player plays a role every other character shows only its **role** ("Đầu bếp", "Thu ngân", "Chủ quán", "Khách · đi bộ") and the played one "Bạn · <vai>". Name and role together ("<name> · <role>": "Loan Anh · Chủ quán", "Sơn · Đầu bếp") stay in the choosing lists: the Thử vai list, the try-role dialog and the role chip, and in the screen-reader staff list. The front-post role name depends on the person: Loan Anh is the owner, so when she is at the front her role reads **Chủ quán**; Sơn at the front reads **Thu ngân**. The kitchen reads **Đầu bếp** for both. Loan Anh's label also carries a small owner mark (an inline SVG key icon, `aria-hidden`; the accessible list says "chủ quán") so ownership is visible even while she cooks.
- Consequence for role play: at any moment the live staff roles are either {Loan Anh · Chủ quán, Sơn · Đầu bếp} or {Sơn · Thu ngân, Loan Anh · Đầu bếp}. The role panel shows the role that is not live right now as "đến lượt lúc 12:30" with a **Đổi ca ngay** button (sends `rotate_now`), so all five roles are always reachable.

---

## 3. Remove the legacy scene (M9)

### 3.1 Delete these files (only the legacy scene uses them)

| File | Why it goes |
| --- | --- |
| `src/components/Simulator/PhoenixSimCanvas.tsx` | legacy scene component |
| `src/components/Simulator/threeScene.ts` | legacy three.js controller (only import of `OrbitControls`) |
| `src/components/Simulator/threeProps.ts` | legacy procedural props |
| `src/components/Simulator/LunchRushRehearsal.tsx` | legacy rehearsal side panel (Mini Phoenix has `Hud/RehearsalPanel.tsx`) |
| `src/services/rehearsalEngine.ts` | M2 compatibility layer that only fed `LunchRushRehearsal` |
| `tests/sim/compat.test.ts` | tests of the deleted compatibility layer |

### 3.2 Edit these files

| File | Change |
| --- | --- |
| `src/App.tsx` | Remove the `sceneMode` state and the `?scene=` parsing; remove legacy-only state and handlers: `openingStage`, `openedAtLabel`, `loadInitialOpeningStage`, `GIFT_STORAGE_KEYS.openedAt`, `firstTicketOpen`, `apologyOpen`, `rehearsalInputs`, `speedMultiplier`, `muted`, `handleToggleMute`, `simStats`, `handleOpenShop`, `handleServeFirstGuest`, `handleSkipToOpen`, `handleReplayOpening`; remove the App-level `<FirstTicketModal>` and `<ApologyModal>` (MiniPhoenixView renders its own); remove imports of the deleted files, `DEFAULT_REHEARSAL_INPUTS` and the deleted types. The sim tab renders `<SceneGuard><MiniPhoenixView onPrepHandoff={setRehearsalHandoff} /></SceneGuard>` at full width (`lg:col-span-12` wrapper can go). Keep weather state, `scenarioId` (Prep Advisor uses it), `rehearsalHandoff`, prep and closing-log state, live order state. |
| `src/types/index.ts` | Delete types used only by the deleted files: `OpeningStage`, `OwnerSimState`, `CustomerArchetype`, `CustomerSimState`, `SimCustomer`, `FloatingFeedback`, `SimStats`, `LimitingResource`, `RehearsalPreparedPortions`, `RehearsalInputs`, `RehearsalArrival`, `RehearsalTicketResult`, `RehearsalRunResult`. Keep everything else (`PhoenixDaylight`, `WeatherRegime`, … are used by the weather service). |
| `src/sim/recipes.ts`, `src/sim/index.ts`, `tests/sim/recipes.test.ts` | Remove `recipeFromMenuTiming` (its doc comment says it exists only for the compatibility layer) and its two test cases. |
| `tests/coreLogic.test.ts` | Remove the "Rehearsal models hands separately…" test and the `rehearsalEngine` import. The same rule is covered by `tests/sim/engine.test.ts` ("burner wait…", determinism). |
| `src/components/Simulator/SceneGuard.tsx` | Comment "(legacy or Mini Phoenix)" → "Mini Phoenix". |
| `src/diorama/index.ts`, `src/story/ambient.ts` | Comments that mention `?scene=mini` → "the Mini Phoenix scene". |
| `tests/e2e/visual.spec.ts` | `'opening=skip&scene=mini'` → `'opening=skip'` (screenshots must not change). |
| `tests/story/opening.test.ts` | `'?scene=mini&opening=replay'` → `'?opening=replay'`. |
| `src/index.css` | Remove `.animate-float-slow` and `.no-scrollbar` **only if** `grep -rn` shows no remaining user after the deletions (`no-scrollbar` is still used by `KioskView.tsx`, so it stays). |

### 3.3 What stays (shared)
`SceneGuard.tsx`, `ApologyModal.tsx`, `FirstTicketModal.tsx`, `activityLog.ts`, `Hud/*`, `soundService.ts` (all methods; untouched by rule), `src/rehearsal/*`, `src/story/*`, every Kiosk/Kitchen/Advisor component, `Navigation.tsx` (the "Sim" tab now always shows Mini Phoenix). Old URLs with `?scene=legacy` simply show Mini Phoenix. The stored key `as_gift_opened_at_v2` is no longer read; do not delete it from users' storage.

### 3.4 Docs
`spec/tasks/README.md` lists M9–M15; `AGENTS.md` reads v5 first. v4 §9.2 rows that name the legacy files are superseded by this section (no edit to v4 needed).

---

## 4. Staff posts and rotation (M11)

### 4.1 Model
- `PostId = 'kitchen' | 'front'`. Each present staff member holds exactly one post. Recipe step roles map to posts: `cook → kitchen`, `window → front`, `any → either` (content keeps the `role` field names; only the meaning is generalised).
- `StaffRole = 'cook' | 'cashier' | 'owner'`: derived, never stored: `kitchen → cook`; `front → owner` if `staff.json` marks the person `owner`, else `cashier`.
- **Scheduler** (`src/sim/scheduler.ts`): `PRIMARY_ROLE` is removed. `candidatesFor(role, staff, options)` receives `posts: Record<StaffId, PostId>`; the primary candidate is the holder of the matching post; cross-cover (toggle, penalty 1.4) and the solo rule (the other post's holder is absent ⇒ the present person covers at the penalty) are unchanged. For `any` tasks the front holder goes first (today: "Son first, so Anh stays on the cooking").
- **Skill:** hands time = `ceil(handsSec × skill[person][postOf(task.role, person)])`, then the cross-cover penalty on top (existing `penalizedHands`). For `any` tasks the person's current post is used. With all skills 1.0 and rotation `off` the engine must produce exactly the pre-M11 event log (golden test, §4.6).
- **Home slots** by post: `kitchen → 'SPOT_stove'`, `front → 'SPOT_window'` until M12, then `'SPOT_counter_staff'` (the new indoor cashier, §6).

### 4.2 Rotation policy (new `SimInputs.rotation`)

```ts
export interface RotationPolicy {
  /** off: posts never change. interval: swap every `everySec`. interval_or_queue: also swap early when the kitchen backs up. */
  mode: 'off' | 'interval' | 'interval_or_queue';
  /** Who holds the kitchen when the shop opens. */
  firstCook: StaffId;            // default 'anh'
  everySec: number;              // default 3600 (60 game minutes); allowed 900..14400
  /** Early swap: cook steps waiting (eligible, not running) at or above this count... */
  queueThreshold: number;        // default 6
  /** ...only after the current cook has cooked at least this long, and only if the other person is the faster cook. */
  minStintSec: number;           // default 1200
  /** Walk to the meeting spot + hand-over talk; both people are busy for walkSec + handoffSec. */
  walkSec: number;               // default 20
  handoffSec: number;            // default 10
  /** A due swap waits while a held burner continuation step is due within walkSec + handoffSec, at most this long. */
  maxDeferSec: number;           // default 120
}
```

Defaults: `DEFAULT_SIM_INPUTS.rotation.mode = 'off'` and all skills 1.0 (keeps M2 tests and the golden log). The **story shop** (`ambient.json`) and the **rehearsal form default** use `mode: 'interval_or_queue'`, `everySec: 3600`, skills from `staff.json`.

### 4.3 Rotation state machine (new `src/sim/rotation.ts`, pure functions, called from `engine.ts`)

```
idle --(open && now >= nextAtSec)------------------------------> requested(reason='interval')
idle --(mode=interval_or_queue && stint >= minStint
        && kitchenBacklog >= queueThreshold && otherIsFasterCook)--> requested(reason='queue')
idle --(command rotate_now)---------------------------------------> requested(reason='command')
requested --(either person absent)-------> idle, emit rotation_skipped{reason:'absent'}, nextAtSec = null (rotation inert)
requested --(either person on break, or break starts)-> idle, emit rotation_skipped{reason:'break'}, nextAtSec = now + everySec
requested --(shop closed)------------------> idle, emit rotation_skipped{reason:'closed'}, nextAtSec = null until next open
requested: each person who becomes idle is RESERVED (the scheduler gives them no new task)
requested --(both reserved && burner continuation due within walk+handoff && deferred < maxDeferSec)
           --> stays requested, emit rotation_deferred{untilSec} once
requested --(both reserved)--> swapping: both get a job {kind:'rotate'} for walkSec + handoffSec, at = 'SPOT_handoff'
swapping --(job done)--> idle: posts swapped, at = home slot of the new post, emit staff_rotated{posts, reason},
                         count += 1, lastSwapAt = now, nextAtSec = now + everySec
```

- Tick order in `engine.ts` `tickOnce`: (1) complete due jobs, (2) breaks, (3) **rotation update**, (4) arrivals, (5) lane, (6) seating/patience, (7) dispatch (reserved people excluded), (8) samples.
- No deadlock: a reserved person waits only for the other person's *current* job, and every job has a finite duration (longest hands step 180 s × 1.4 penalty × 1.15 skill ≈ 290 s). A player who idles while controlling a staff member counts as idle (§9.5), so the swap still happens.
- `kitchenBacklog` = count of eligible, not-running steps with role `cook`. `otherIsFasterCook` compares `skill.kitchen`.
- A task blocked because its person is reserved for, or busy with, a swap is reported to the report collector as limiting resource `rotation` (detail: "Đang đổi ca lúc 12:00").
- `rotate_now` while a swap is already requested or swapping is a no-op (event `player_action_rejected` is not used for commands; `rotate_now` just emits nothing).
- A burner keeps cooking during a swap; a crisp step that becomes due mid-swap waits for the new cook and may lose the crust (`crispy=false`). That cost is real and is reported (`rotation.crispLostNearRotation`).

### 4.4 Visible in the diorama
- On `rotation_requested`: both heroes get a small chip "Sắp đổi ca" above the label for up to 30 real seconds (DOM, aria-hidden, logged).
- On the `rotate` job: both walk to `SPOT_handoff` (new marker by the kitchen gate, §6.3), face each other, play `nod`, the director shows one hand-over bubble line (`trigger: "rotation_handoff"`, speaker = the outgoing cook, `{to}` = the incoming cook's display name) and a short reply (`trigger: "rotation_reply"`). At the midpoint their **post hats swap** (§7.4). Then each walks to the new home slot.
- Labels update from the snapshot (`staff[id].role`): the screen-reader list and the choosing lists change "Sơn · Thu ngân" to "Sơn · Đầu bếp"; the chip over a head stays "Sơn" outside role play and follows the role while playing.
- Activity log: "Đổi ca: Son vào bếp, chị Loan Anh ra quầy (Chủ quán)." / "Shift swap: Son takes the kitchen, Loan Anh takes the front (Owner)."
- Reduced motion: no walking; at `staff_rotated` both snap to their new home slots; hats swap at once.

### 4.5 Rehearsal and report
- `src/rehearsal/form.ts` `RehearsalForm` gains `rotation: { mode: 'off' | 'interval' | 'interval_or_queue'; everyMin: number; firstCook: StaffId; queueThreshold: number }` and `skill: { sonKitchen: number }` (Loan Anh fixed 1.0, Son 1.0–1.6 step 0.05). Limits: `everyMin 15..240`, `queueThreshold 2..20`. `formToInputs` maps them. Defaults from `staff.json` + §4.2.
- `Hud/RehearsalPanel.tsx`: a fieldset **Đổi ca / Shift swaps** with a 3-way radio (Không đổi ca · Theo giờ · Theo giờ + khi bếp dồn), number fields (Mỗi … phút, Bếp dồn từ … món), select "Ai nấu trước" (names from `staff.json`), Son's kitchen speed. All labeled, keyboard operable, 44 px targets.
- `SimReport` additions (§10.4): `rotation`, `postUtilization`, `staffPostSec`. Limiting resources are renamed from people to posts (§10.4) because with rotation "Tay Anh" no longer means "the kitchen".
- `Hud/RehearsalReport.tsx`: a "Đổi ca" block: count, minutes lost to hand-overs, crusts lost near a swap, a stacked bar per person (bếp / quầy share of their time). Side-by-side replay compares rows "Số lần đổi ca" and "Phút bàn giao". English toggle as today.
- `src/rehearsal/report.ts`: `RESOURCE_NAME` becomes `{ burner: 'Lò niêu', cook: 'Tay đầu bếp', front: 'Quầy trước', lane: 'Làn xe đầy', seats: 'Hết bàn', portions: 'Hết nguyên liệu', break: 'Giờ nghỉ', rotation: 'Đang đổi ca' }` (+ English). Detail sentences name the person who held the post at that moment ("Tay đầu bếp (Sơn) không rảnh…").

### 4.6 Tests (M11)
- `tests/sim/rotation.test.ts`: interval swaps at the expected ticks for seed 2026; `interval_or_queue` swaps early under a forced backlog and only when the other is faster; no swap while either is on break (`rotation_skipped` + reschedule); no swap when Son is absent; `rotate_now`; deferral when a burner continuation is due, capped by `maxDeferSec`; nobody gets a task while reserved; both busy for exactly `walkSec + handoffSec`; posts swapped after `staff_rotated`.
- `tests/sim/engine.test.ts`: golden regression `rotation off + skills 1.0` ⇒ SHA-256 of the default-scenario event log equals the value recorded from `main` before M11 (fixture `tests/sim/fixtures/default-log.sha256`; M13 updates it on purpose and says so in its report). Existing tests updated for the `anh/son → cook/front` limiting rename.
- Determinism (3 runs) with rotation on.
- `tests/story/rehearsal.test.ts`: form ↔ inputs for rotation fields; report labels.
- e2e `tests/e2e/rotation.spec.ts`: story shop at 15×, fast-forward 65 game minutes, the log contains "Đổi ca", the accessible role list shows "Sơn · Đầu bếp".

---

## 5. Full-screen simulator (M10)

### 5.1 Behaviour
- Button **Toàn màn hình / Full screen** (lucide `Maximize2`; pressed state **Thoát toàn màn hình / Exit full screen**, `Minimize2`, `aria-pressed`) in the scene header and in the fullscreen top bar. Shortcut `F` while the canvas has focus.
- The fullscreen element is the whole `MiniPhoenixView` root `<section>` (canvas + overlay + HUD + log + its dialogs), never only the canvas: elements outside the fullscreen element are not painted, and the `aria-live` log and the modals (`ApologyModal`, `FirstTicketModal`, the thử-vai dialog) must stay inside it. Modals already render in-tree with `fixed inset-0 z-50`; keep them in-tree (no portals to `document.body`).
- New pure helper `src/components/Simulator/fullscreen.ts`:

```ts
export type FullscreenMode = 'off' | 'native' | 'fill';
export interface FullscreenDeps { doc: Pick<Document, 'fullscreenEnabled' | 'fullscreenElement' | 'exitFullscreen' | 'addEventListener' | 'removeEventListener'>; }
/** Must be called synchronously inside the click handler (user activation). */
export async function enterFullscreen(el: HTMLElement, deps?: FullscreenDeps): Promise<FullscreenMode>;
export async function exitFullscreen(mode: FullscreenMode, deps?: FullscreenDeps): Promise<void>;
export function onFullscreenChange(cb: (nativeActive: boolean) => void, deps?: FullscreenDeps): () => void;
```

  `enterFullscreen`: if `document.fullscreenEnabled` and `el.requestFullscreen` exist, `await el.requestFullscreen({ navigationUI: 'hide' })` → `'native'`; else try `el.webkitRequestFullscreen?.()` (older iPad Safari) → `'native'`; any rejection, throw or missing API (iPhone Safari, sandboxed iframe without `allow="fullscreen"`, permissions policy) → `'fill'`. Never throws.
- **Fill mode** (CSS): the root gets `data-fullscreen="fill"` and class `mp-fill`:

```css
.mp-fill { position: fixed; inset: 0; z-index: 60; width: 100vw; height: 100vh; height: 100dvh;
           padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
           background: #F6E3C2; display: flex; flex-direction: column; }
html.mp-fill-lock, html.mp-fill-lock body { overflow: hidden; overscroll-behavior: none; }
```

  z-index 60 sits above the mobile navigation (`z-40`) and the page header. `html.mp-fill-lock` stops the page from scrolling behind it.
- **Native mode:** root gets `data-fullscreen="native"`; the same overlay layout is used (CSS keyed on `[data-fullscreen]`, not on `:fullscreen`, so both modes look the same).
- **Exit:** the exit button always (both modes); `Escape` in fill mode (document `keydown`; ignored when a dialog is open, the dialog closes first; ignored while role play is active — Escape then exits the role first, a second Escape exits fill mode); native mode: the browser handles `Escape` and `fullscreenchange` syncs our state. Leaving the Sim tab or unmounting exits.
- **HUD in full screen (both modes), 390 px first:**
  - Top bar (overlay, 48 px, Night ink 85% with Cream text): Exit-fullscreen button, game clock, open/closed chip, served count, speed select, language toggle.
  - Bottom bar (overlay, 56 px): camera buttons collapse into one **Camera** menu button (popover listing Phóng to, Thu nhỏ, Về giữa, Theo dõi bếp, Theo dõi làn xe, Vào trong quán), **Thử vai**, **Nhật ký** (toggles the log drawer), **Thêm** (story buttons and settings in a sheet).
  - The activity log becomes a drawer (closed by default, `aria-expanded`), but the `role="log"` element stays mounted and live at all times.
  - Rehearsal panel and report open as full-height sheets inside the root.
  - Canvas fills the remaining height; the existing `ResizeObserver` in `src/diorama/index.ts` resizes the renderer, post chain and active camera. Also listen to `visualViewport.resize` in fill mode (iOS URL bar).
- Normal (non-fullscreen) layout is unchanged except that `MiniPhoenixView.tsx` (757 lines) is split first (M10 step 1) into `Hud/SceneHeader.tsx`, `Hud/CameraBar.tsx`, `Hud/StoryControls.tsx`, `Hud/TicketRail.tsx`, `Hud/ActivityLog.tsx`, `Hud/ClockBar.tsx`, each prop-driven, so the fullscreen layout reuses them.

### 5.2 Tests (M10)
- `tests/story/fullscreen.test.ts` (node, fake document): native success → `'native'`; `requestFullscreen` rejects → `'fill'`; API missing → `'fill'`; webkit path; `exitFullscreen` calls the right API per mode.
- `tests/e2e/fullscreen.spec.ts`: (a) native: click **Toàn màn hình** → `document.fullscreenElement` is `[data-testid="mini-phoenix-root"]`; the canvas bounding box equals the viewport ±2 px; click **Thoát toàn màn hình** → `null`. (b) fallback: `page.addInitScript` replaces `Element.prototype.requestFullscreen` with a function returning `Promise.reject(new TypeError('denied'))` → root has `data-fullscreen="fill"`, box equals the viewport, `document.documentElement.scrollWidth <= 390` (no horizontal scroll), `Escape` exits, the `role="log"` element is inside the root. (c) a dialog opened in fill mode is visible above the canvas.

---

## 6. The dining room (M12 art and camera, M13 sim and actors)

### 6.1 Decision: same building, made deeper (not a separate interior scene)

| | Same building, deeper (chosen) | Separate interior scene |
| --- | --- | --- |
| Continuity | Guests walk from the sidewalk through the door to a table; the same actors, the same snapshot | Teleport or fade at the door; actors duplicated across two scenes |
| Sim | One set of slots and markers; `SEAT_T7…T11` are just more seats | Two coordinate spaces; render must decide which scene a guest is in |
| Kitchen | The cooks stay visible from the dining room (open kitchen behind a pass) | Kitchen must be modelled twice or hidden |
| Download | `restaurant.glb` grows ≈ +250 KB (meshopt) | A new ≈ 1–2 MB file + its plain twin + its own navmesh |
| Draw calls | Interior statics merge into the existing atlas/outline groups (+0); lanterns +1 glow mesh; hats +2. Interior view *hides* the far zone (−20 or more) | A second scene adds its own set; switching scenes costs a load and a hitch on phones |
| Phone performance | Overview cost ≈ baseline + 3 draw calls; interior view is cheaper than the overview | Cheaper while inside, but the switch itself stalls a low-end phone |

Why deeper and not a side wing: the camera looks north into the south facade, so the **front** half of the building is what the dollhouse view shows best; a west wing would need neighbour A moved and would put the cashier 20 m from the drive-thru window. Deepening south keeps every front-of-house spot within about 10 m.

### 6.2 New layout (`tools/osm/corner.layout.json`; its `lot` block places the restaurant and patio in both the layout-fallback and the OSM build)
Coordinates are Blender metres (x east, y north), as in the file today.

| Item | Before | After |
| --- | --- | --- |
| `lot.restaurant.min` | `[-12, 8]` | `[-12, 1.5]` (front wall 6.5 m further south; `max` stays `[8, 17]`) |
| `lot.walkup` | outdoor walk-up window `x0 3.2 – x1 7.2` | removed from the facade; the same x range becomes two large shop windows (`SM_frontwall_glass`); the counter moves inside (cashier) |
| `lot.patio.min / max` | `[-23,-11] / [7,5.5]` | `[-23,-17.5] / [7,-1]` (shift Δy = −6.5) |
| patio tables T1–T6 `pos` y | `1.5` / `-5.5` | `-5.0` / `-12.0` |
| `lot.patio.sail` y values | `-3.0` / `-9.0` | `-9.5` / `-15.5` |
| `lot.patio.mist_y` | `-10.2` | `-16.7` |
| `lot.bougainvillea_pots` | `[-22.4,5.0] [-22.4,-10.4] [6.6,-10.4] [-1.8,4.9]` | `[-22.4,-1.5] [-22.4,-16.9] [6.6,-16.9] [-1.8,-1.6]` |
| `lot.mailbox.pos` | `[3.4, -18.5]` | `[3.4, -21.0]` (carnation follows, it is placed relative to the mailbox) |
| `lot.menuboard`, lane, order point, window | unchanged | unchanged (order point stays at y 1.0, just south-east of the new corner) |
| `lot.door.x` | `0.5` | `0.5` (now in the new front wall) |

New `lot.interior` block (consumed by new `tools/blender/interior.py`):

```json
"interior": {
  "_comment": "Front half of the deepened restaurant (v5 6.2). Kitchen line, prep island, back door and pickup window stay where they are.",
  "pass_wall": { "x0": -11.55, "x1": 1.0, "y": 10.35, "h": 1.1, "shelf_h": 1.2 },
  "kitchen_gate": { "x0": 1.0, "x1": 2.6 },
  "cashier": { "x0": 2.6, "x1": 7.55, "y0": 6.0, "y1": 6.7, "return": { "x0": 2.6, "x1": 3.0, "y1": 10.35 } },
  "menu_board": { "x0": 3.0, "x1": 7.3, "y": 10.3, "z0": 2.05, "z1": 3.05 },
  "host_stand": [-1.7, 3.0],
  "pickup_wait": [6.2, 3.0],
  "wait_inside": [-0.6, 5.0],
  "queue": [[5.2, 5.3], [3.4, 5.3], [1.9, 4.6], [0.9, 3.4], [0.5, 2.4]],
  "tables": [
    { "id": 7,  "pos": [-9.6, 8.0], "seats": 4 },
    { "id": 8,  "pos": [-5.6, 8.0], "seats": 2 },
    { "id": 9,  "pos": [-1.9, 7.9], "seats": 2 },
    { "id": 10, "pos": [-9.6, 3.9], "seats": 4 },
    { "id": 11, "pos": [-5.6, 3.9], "seats": 2 }
  ],
  "lanterns": [[-9.6, 8.0], [-5.6, 8.0], [-1.9, 7.9], [-9.6, 3.9], [-5.6, 3.9]],
  "plants": [[-11.0, 2.3], [-11.0, 9.7], [2.2, 2.3]],
  "wall_art_x": [-10.4, -7.4, -4.4],
  "waypoints": {
    "kitchen_w": [-8.0, 13.4], "kitchen_e": [4.6, 13.4], "gate": [1.8, 11.2], "handoff": [1.8, 11.6],
    "cashier": [5.2, 8.6], "floor_n": [1.8, 9.2], "floor_c": [-3.8, 6.0], "floor_w": [-7.6, 6.0],
    "door_in": [0.5, 2.6], "door_out": [0.5, 0.4], "back": [-9.0, 15.9]
  },
  "links": [["kitchen_w","kitchen_e"], ["kitchen_e","gate"], ["kitchen_e","cashier"], ["gate","floor_n"], ["floor_n","floor_c"],
            ["floor_c","floor_w"], ["floor_c","door_in"], ["floor_n","door_in"], ["door_in","door_out"], ["kitchen_w","back"], ["gate","handoff"]]
}
```

Zones of the floor plan (interior x −11.55…7.55, y 1.95…16.55):
- **Kitchen** (y 10.35…16.55): unchanged kitchen line on the north wall, prep island, fridge moved from the old front-west corner to the north-west corner beside the back door, crates by the pickup window.
- **Pass half-wall** (x −11.55…1.0, y 10.35, 1.1 m high) with a wooden shelf: plates wait here (`SPOT_pass`). It is low enough that the cook stays visible from the default camera (at 50° pitch a 1.1 m wall 4 m in front of the cook hides nothing above the floor).
- **Kitchen gate** (x 1.0…2.6): the staff opening between the kitchen and the floor.
- **Cashier zone** (x 3.0…7.55, y 6.7…10.35): open to the kitchen aisle on the north; the **cashier counter** (x 2.6…7.55, y 6.0…6.7) with register, bell (moves here), ticket rail, tip jar, napkins; a short return counter (x 2.6…3.0) separates it from the floor. Ticket #001 now rests on this counter.
- **Menu board**: hangs from the ceiling beam over the cashier at y 10.3, facing south (the camera sees it, the queue reads it).
- **Floor** (x −11.55…2.6, y 1.95…10.35): five tables, 14 seats, lanterns above each table, three potted plants, three framed prints (generic still lifes: claypot, bánh mì, phin; no photos), the host stand by the door.
- Guests enter by the front door, queue along `PATH_cashier_queue` (from the counter back toward the door), order, then either wait at `SPOT_pickup_wait` (take-away), stand at `SPOT_wait_inside` until the owner seats them, or walk out to the patio when seated there.

### 6.3 Markers (all exported to `spots.json` / `paths.json`; code reads only these)

| Marker | Meaning | Extras exported |
| --- | --- | --- |
| `SPOT_counter` (moved) | guest side of the **cashier**, queue head | — |
| `SPOT_counter_staff` (moved) | staff side of the cashier; **front home slot** from M12 | — |
| `PATH_cashier_queue` (new) | queue line from the counter toward the door; queue slot *i* = point at arc length `i × 0.9 m` | — |
| `SPOT_pickup_wait` | take-away guests wait for their bag | — |
| `SPOT_wait_inside` | dine-in guests wait to be seated (ring placement like `patioWaitPlacement`) | — |
| `SPOT_host` | host stand; owner greets here | — |
| `SPOT_pass` | plates wait on the pass shelf | — |
| `SPOT_handoff` | rotation meeting point | — |
| `SPOT_menu_indoor` | indoor menu board (tap target: opens the menu card panel) | — |
| `SPOT_table_7 … SPOT_table_11`, `SEAT_T7_1 … SEAT_T11_n` | indoor tables and seats | `area: "indoor"` |
| `SEAT_T1_* … SEAT_T6_*` (moved) | patio seats | `area: "patio"` |
| `SPOT_way_<name>` (11) | staff/indoor waypoint graph nodes | `links: "SPOT_way_a,SPOT_way_b"` |
| `SPOT_cam_room` | interior view camera anchor (position + yaw) | `pitch: 34`, `fov: 42`, `pivot: "SPOT_room_centre"` |
| `SPOT_room_centre` | orbit pivot of the interior camera | — |
| `SPOT_cam_kitchen`, `SPOT_cam_front`, `SPOT_cam_floor`, `SPOT_cam_patio`, `SPOT_cam_lane` | fixed zone cameras for the reduced-motion follow mode (§8.4) | `pitch`, `fov` |
| `SPOT_room_light` | anchor of the single interior point light | — |
| `LIGHT_lantern_1 … 5` | lantern glow anchors | `kind: glow` |
| `NAV_walkable` (extended) | now includes the dining floor, the door and the cashier queue area (not the kitchen or cashier zone: staff use waypoints) | `hidden` |
| `COL_restaurant` (rebuilt), `COL_interior` (new) | wall and counter boxes for follow-camera collision | `hidden` |
| `SM_dining_floor`, `SM_pass_wall`, `SM_cashier_counter`, `SM_dining_furniture`, `SM_dining_decor` | merged statics (zone `building`) | `zone: "building"` |
| `SM_glow_lanterns` | lantern emissive quads (kept unmerged, glow material) | `zone: "building"` |
| `SM_menu_board_indoor` | menu board, `signs` material | — |

`tools/blender/export_all.py` writes the extras `area`, `links`, `pitch`, `fov`, `pivot` into each `spots.json` entry (today only `hint` is exported). `tools/blender/required_names.json` adds every new `SPOT_` above, `PATH_cashier_queue`, `"seats": { "tables": 11, "minPerTable": 2 }`, a new key `"indoorTables": [7, 8, 9, 10, 11]` (validated: those seats carry `area: indoor`), and `"lightPrefixes"` gains `LIGHT_lantern_`. `src/diorama/markers.ts` reads the same file, so missing markers fail loudly in both places.

**Zones for culling.** Every `kit.mb(...)` in the env file gets `extras.zone`: `"far"` for streets beyond the lot, neighbours, far buildings, backdrop, street furniture on the sidewalks, planting outside the parcel; `"near"` for the lot, lane, patio, parking; `"building"` for everything in `restaurant.glb`. `src/diorama/merge.ts` adds the zone to its group key (`${zone}|${mat.uuid}|…`), so far-zone geometry merges separately and can be hidden. `LoadedScene` gains `zones: Record<'far' | 'near' | 'building', Object3D[]>`.

### 6.4 Art (Blender, M12)
- New `tools/blender/interior.py` (`build(kit, L)` called from `restaurant.py`), all geometry from the layout block; palette swatches only (§2.3); chunky bevels; outlines on furniture and counters (0.035–0.05), none on the floor.
  - Floor: warm wood planks (`wood:4/5` alternating 0.3 m boards) for the dining floor; the kitchen keeps its checker.
  - Tables: round 2-tops (Ø 0.8 m) and square 4-tops (1.1 m) in `wood:3` with jade trim; chairs reuse `props.stool_chair` with backs added (new `props.dining_chair`); a small chopstick can, napkin holder and chili jar on every table (`props.chopstick_can`, `props.jar`).
  - Cashier counter: front panel in jade tongue-and-groove, cream top, register (simple boxes, `ink:4`), the bell, a lucky-money red envelope stand (generic, no text), tip jar, the ticket rail.
  - Menu board: dark wood frame, Night-ink chalkboard face, painted text from `textures.py` (DejaVu Sans, already used, has full Vietnamese coverage): "Cơm niêu · Bánh mì · Gỏi cuốn · Cà phê sữa đá" with prices from `src/data/menuData.ts` (read by the script, not typed by hand) and four small dish doodles. Verify the diacritics test string on the texture.
  - Lanterns: round paper lanterns (Saigon red and Lantern yellow), emissive quads in `SM_glow_lanterns`, on at night and in the interior view.
  - Décor (density checklist, §0 of v4): three framed prints, a wall shelf with a fruit plate and a small fan, hanging herb pots by the pass, a coat hook with a straw hat, a water dispenser with cups, a kid's high chair stacked by the wall, a "Wi-Fi" chalk sign without any network name.
  - No text, logo, layout or furniture design copied or traced from any game, restaurant or photo.
- Hats for posts (`tools/blender/characters.py`, exported in `chars_base.glb` like hand props, `SM_prop_hat_cook`, `SM_prop_scarf_cook`, `SM_prop_cap_front`, attach socket `socket_head`): cook = cream low toque (Son) / Saigon-red headscarf (Loan Anh, the existing `altHeadscarf` look), front = jade cap with a cream brim (both). The silhouette difference (round toque/scarf vs. brimmed cap) reads at default zoom without colour. ≤ 150 triangles each, atlas material. `PropProto.attach` gains an `H` (head) entry.
- Budgets: `restaurant.glb` ≤ +15k triangles, ≤ 950 KB optimised (today 706 KB), plain twin ≤ 3.2 MB; static draw calls +0 (merged), `SM_glow_lanterns` +1, `SM_menu_board_indoor` merges into `SM_interior_signs` (+0). Report per-glb numbers as the blender rule requires.

### 6.5 Interior view ("Vào trong quán", M12)
- `src/diorama/views.ts` (new) owns view modes: `'overview' | 'interior' | 'follow'` and the active camera. `MiniPhoenix` API adds `setView(view: 'overview' | 'interior'): boolean`, `readonly view`, `readonly activeCamera: Camera`, `onView?(view)` option. `project`, picking, post chain and the feedback layer use `activeCamera` (today they use `rig.camera`). `post.ts` gains `setCamera(camera)` (RenderPass `mainCamera`, N8AO `camera`).
- Camera: `PerspectiveCamera`, FOV from `SPOT_cam_room` extras (42°), positioned at the marker, looking at `SPOT_room_centre`. Controls: drag = orbit yaw ±35° around the pivot, pinch/scroll = dolly 0.75×–1.35× of the marker distance, arrow keys/`+`/`-`, **Về giữa** resets. Portrait phones: keep the horizontal FOV ≥ 60° (`vfov = 2·atan(tan(30°)/aspect)`, capped at 75°).
- What changes on entering: roof, front wall, glass, awning and the front sign are **hidden** (`visible = false`, not faded); the far zone is hidden; ambient traffic and passers-by are hidden and stop updating; the lane cars stay. Shadows stay.
- Warm light without shader recompiles: one `PointLight` (no shadow, distance 18 m, decay 2) at `SPOT_room_light` is **created at load and kept in the scene with intensity 0**; the interior view raises it to 1.2 by day / 2.2 at night (Low tier: stays 0), lerps the hemisphere sky colour 30 % toward Lantern `#FFD27A`, and turns `LIGHT_lantern_*` emissives on. Leaving restores. (Adding or removing lights would recompile every toon shader.)
- Transitions: overview ↔ interior uses `views.ts` `transition(from, to, ms)`: switch the ortho camera for a perspective camera placed at the *matched pose* of the current ortho view (same look direction and centre, distance `d = halfH / tan(vfov/2)`), then ease position/target over 700 ms (ease-in-out cubic). Reverse on exit, swap back to ortho at the end. Reduced motion: hard cut, no ease.
- Entry points: **Vào trong quán / Go inside** button (camera bar; `aria-pressed`; shortcut `I`), and tapping the door hotspot (`SPOT_door`) in the overview. **Ra ngoài / Go outside** returns to the previous overview preset.
- Budget: interior view ≤ 120 draw calls (Low, 30 guests + 12 cars in the sim) and never more than the overview at the same moment; record both in the M12 report.

---

## 7. Dine-in lifecycle and seating (M13)

### 7.1 Channels (unchanged ids, clarified meaning)
- `walk_up` = on foot, **take-away**: enter, queue, order and pay at the cashier, wait at `SPOT_pickup_wait`, pick up at the counter, leave.
- `dine_in` = on foot, **eat here** (indoor or patio): enter, queue, order and pay, wait to be seated, sit, food is brought, eat, (table check), finish, compliment or not, leave; the table needs bussing.
- `drive_thru` = unchanged.
Display names: walk_up "Mang đi" / "Take-away", dine_in "Ăn tại quán" / "Eat in", drive_thru "Xe qua cửa sổ" / "Drive-thru". Role label for both on-foot channels: "Khách · đi bộ".

### 7.2 New guest phases (`src/sim/guests.ts` `GuestPhase`)
`arriving → queue (cashier line) → ordering → waiting_food (walk_up) | waiting_seat → seating → waiting_food (dine_in, seated) → eating → done`. Patience drains in `queue`, `waiting_seat`, `waiting_food` (as today). Order is taken **before** seating (today it is after). A dine-in guest who abandons while waiting for a seat leaves; their ticket is cancelled (existing `cancelTicket`).

### 7.3 Tables (`src/sim/tables.ts`, new)

```ts
export type TableArea = 'indoor' | 'patio';
export interface TableSpec { seats: number; area: TableArea }
export interface TableRec { id: string; area: TableArea; seats: SeatRec[]; dirty: boolean; bussingBy: boolean; dirtySince: number;
                            guestId: string | null; servedAt: number | null; checked: boolean }
/** AI seating choice: smallest table that fits the party, preferred area first, then the other area, then lowest table number. */
export function chooseTable(tables: readonly TableRec[], partySize: number, prefers: TableArea): TableRec | null;
export function canSeat(table: TableRec, partySize: number): 'ok' | 'dirty' | 'occupied' | 'too_small';
```

- `SimInputs.tables: TableSpec[]` (was `number[]`). `normalizeTables(raw: (number | TableSpec)[]): TableSpec[]` in `scenario.ts` turns old numeric lists into patio tables, so rehearsal forms and old fixtures keep working. Table ids are `T1…Tn` in list order, and seat ids `SEAT_T<n>_<k>` must match the markers (existing test in `tests/story` keeps `ambient.json` and `spots.json` in step; extend it to check `area`).
- `ambient.json` `tables` becomes the 11 tables: six patio `[2,4,2,4,2,4]` then five indoor `[4,2,2,4,2]` as objects with `area`.
- Each dine-in guest gets `prefersArea` from a **new RNG stream `seating`** (`indoorShare` default 0.6 ⇒ `seating.next() < 0.6 ? 'indoor' : 'patio'`). A new stream never shifts the draws of `arrivals`, `orders`, `patience` or `dialogue` (streams are forked by name).

### 7.4 New service steps (`recipes.json` `service`, all editable)

| Key | Step name | Role | Station | handsSec | Notes |
| --- | --- | --- | --- | --- | --- |
| `greet` | `greet` | window | — | 5 | player only (the AI never schedules it; the AI acknowledges a guest when it starts `take_order`, as today). Sets `acknowledged`, applies the acknowledgement bonus (full when the chosen language matches the guest, half otherwise) |
| `takeOrder` | `take_order` | window | — | 40 | slot: `SPOT_counter_staff` for on-foot guests, `SPOT_window` (headset) for cars |
| `seat` | `seat` | window | — | 15 | needs a table that `canSeat` accepts; priority 2 |
| `counterHandoff` | `pack`, `hand_off` | window | `pack`, **`counter`** | 30, 30 | take-away; new station `counter` (capacity 1, slot `SPOT_counter_staff`) |
| `handoff` | `pack`, `hand_off` | window | `pack`, `window` | 30, 30 | drive-thru, unchanged |
| `patioRun` (key kept) | `run` | window | — | 60 | brings food to any table (indoor or patio); the step is eligible only once the guest is seated |
| `checkTable` | `check_table` | window | — | 10 | once per table, eligible `checkTableAfterSec` (90) after the food arrived, priority 4; +`checkTableBonus` (5) satisfaction, cap 100 |
| `bus` | `bus` | any | — | 30 | unchanged |

`StationId` gains `'counter'`; `DEFAULT_STATION_CAPACITY.counter = 1`; `SLOT_FOR_STATION.counter = 'SPOT_counter_staff'`. Recipe and service steps gain an optional `label: { vi: string; en: string }` used by the cook HUD and the log (content-only, ignored by the engine).

### 7.5 Snapshot and render
- `SimSnapshot` adds `cashierQueue: string[]` (front first), `pickupWait: string[]`, `waitingSeat: string[]`, `tables: SnapshotTable[]` (`{ id, area, seats, guestId, dirty, checked }`); `SnapshotGuest` adds `area`, `tableId`, `ticketId`, `player` (false until M14). `counter` stays as an alias of `cashierQueue` for one milestone, then M14 removes it.
- `src/diorama/actors/slots.ts`: `counterQueuePlacement` samples `PATH_cashier_queue`; new `pickupWaitPlacement`, `insideWaitPlacement`; `guestTarget` gains modes `queue`, `pickup`, `wait_inside`.
- **Indoor routing:** new `src/diorama/actors/waypoints.ts` builds a graph from `SPOT_way_*` + `links`, shortest path by Dijkstra (deterministic tie-break by name). Staff always walk via waypoints (replaces today's straight-line `staffNav` for staff). Guests use the recast crowd when available; in the straight-line fallback (no wasm), any leg whose target is indoors is routed `→ SPOT_way_door_out → SPOT_way_door_in → target`, so nobody walks through walls in strict-CSP builds.
- Walking time vs. game time: staff walker speed scales with the session speed: `speed = 3.2 m/s × clamp(gameSpeed / 15, 1, 4)`; if the remaining path is longer than what can be walked before the job ends (`> 0.8 × remaining job seconds × speed`), the walker skips ahead along its path (no teleport flash; reduced motion snaps anyway).
- **Director** (`src/diorama/director.ts`): on `guest_greeted` (player) or `guest_acknowledged` (AI) the staff member says a `greet_counter` / existing `greet_window` line and the guest answers with an `order_counter` line (or `order_speaker` for cars) with `{dish}`; the staff member says `cashier_confirm` with `{dish}` and `{price}` on `order_placed`; `seat_offer` on `guest_seated`; `food_delivered` on a dine-in `handed_off`; `check_table` + the guest's `check_reply` on `table_checked`; the existing compliment flow on `compliment`. Max 4 bubbles still applies; every bubble is logged.
- Character clips: `talk` while ordering, `take_payment` on `order_placed`, `walk_carry_tray` + `tray` prop on `run`, `wave` on `seat`, `nod` on `check_table`, `wipe_table` on `bus`, `sit`/`eat_*` as today.

### 7.6 Tests (M13)
- `tests/sim/tables.test.ts`: `chooseTable` policy, `canSeat` reasons, `normalizeTables`.
- `tests/sim/engine.test.ts` (updated): dine-in event order `guest_arrived → order_placed → guest_seated{tableId, area} → step_started{run} → handed_off → table_checked? → guest_finished → table_bussed`; seats limiting when every table is taken; take-away uses `counter`, not `window`; drive-thru unchanged; indoor share ≈ 60 % over 200 dine-in guests (±10 %); `seating` stream does not change other streams (compare `guest_arrived` sequences with `indoorShare` 0 and 1).
- `tests/diorama/waypoints.test.ts`: graph built from the shipped `spots.json`, every waypoint reachable, path from `SPOT_stove` to `SEAT_T9_1` goes through `SPOT_way_gate`.
- e2e `tests/e2e/interior.spec.ts`: **Vào trong quán** → `view === 'interior'`, roof hidden, after fast-forwarding 30 game minutes at least one guest is seated at an indoor seat; draw calls in interior ≤ overview; **Ra ngoài** restores; reduced motion: no camera tween (`views.transitioning` stays false).

---

## 8. Role play: experience (M14, M15)

### 8.1 Choosing a role
1. Role play unlocks after the opening (`firstVisitDone`), like rehearsal. It works in the story shop and inside a rehearsal (each session has its own control state; ending a rehearsal releases control there).
2. **Tap a character** in the scene (BVH picking on invisible proxies, §8.5), or open **Thử vai / Try a role** (button in the camera bar and fullscreen bottom bar) which lists, as buttons:
   - the two staff members with their live label ("Sơn · Đầu bếp"), plus the not-live front role with "đến lượt lúc 12:30 · Đổi ca ngay";
   - up to 8 guests in the shop, nearest to the camera centre first, each "Khách · đi bộ — đang xếp hàng" / "Khách · ô tô — ở loa gọi món";
   - **Khách mới · đi bộ** and **Khách mới · ô tô** (spawns a guest you play from the street).
3. The selected character gets the highlight ring and its label; the **thử vai dialog** opens (§8.6): title = the label ("Sơn · Thu ngân"), body = "Bạn có muốn thử vai này không?" and below it, in the other language with its own `lang`, "Would you like to try this role?"; a one-line description of the role from `roles.json`; the hint "Nếu bạn chờ lâu, AI sẽ làm giúp." On phones narrower than 640 px a checkbox **Mở toàn màn hình** (checked by default) enters full screen inside the same click (user activation).
4. **Thử vai** → `take_control` command → camera transition to follow (§8.4) → speed switches to the role-play speed (default 8 game-s per real s; HUD offers 4 / 8 / 15 / pause; the previous speed is restored on exit) → the role HUD replaces the bottom controls. The played character's label gets a "Bạn ·" prefix ("Bạn · Sơn · Thu ngân").
5. **Về toàn cảnh / Back to overview** (always visible top-left, 44 px) or `Escape` → `release_control` → camera returns to the overview preset it came from → AI resumes at once. Tapping another character while playing opens the dialog again; yes = release + take.

### 8.2 The five roles, step by step
Every action below is a `player` command (§9.3) and every result is a sim event that the HUD, the bubbles and the activity log show. Every card has a big button (≥ 44 px), a number shortcut (1–9 in card order) and an assist ring ("AI giúp sau 9 giây").

**Đầu bếp (cook)**
- *You see:* over Son's or Loan Anh's shoulder at the stove; the kitchen line, both claypots, the grill. Bottom sheet **Việc bếp**: one card per open ticket that needs the cook, sorted by urgency (continuations first, then oldest): dish icon, ticket number, guest channel icon, next step label from `recipes.json` (cơm niêu: "Cho gạo + thịt kho vào niêu" → "Bắc niêu lên bếp" → "Nhấc nắp · cháy giòn" → "Ra niêu"; bánh mì: "Nướng thịt" → "Kẹp bánh mì"; gỏi cuốn: "Cuốn gỏi"), station state ("Lò 1 · còn 3:20"). Burner progress rings float over `SPOT_burner_1/2` (DOM, aria-hidden, mirrored on the card).
- *You tap:* **Làm** on a card (or tap the station/pot in the scene) → `cook_step {ticketId}`. The cook walks to the station and plays the step clip; the card shows a hands-progress bar.
- *Timing moment:* when a claypot's cook step ends, its card turns lantern-yellow: **Nhấc nắp ngay!** with a countdown of the crust grace (`crustGraceSec`, 45 game-s, shown in real seconds at the current speed). Tap in time → "Cháy giòn!" pop + crackle sound + log; late → "Hơi nhão…" and the dish loses the crust bonus (existing `crispy=false`, −15 satisfaction).
- *Failure states:* tapping a step whose station is busy → card shakes, toast "Lò đang bận" (`station_busy`), no penalty. Rice burnt is not modelled (only the crust flag).
- *Hand back:* drinks (`any` role) and everything else stays AI. Idle → after `assistAfterSec` (default 90 game-s) of *your* idle time the AI does the oldest overdue card for you ("AI làm giúp: Nướng thịt · T014").

**Thu ngân (cashier)** — Son at the front
- *You see:* behind the cashier counter facing the queue; bottom sheet with tabs **Gọi món** (counter queue head + the car at the speaker, headset icon), **Giao món** (bags ready for the counter or the window).
- *Ordering at the counter, 3 taps:* (1) **Chào** with a language chip (Tiếng Việt / English / Song ngữ; the guest's arrival bubble hints their language) → `greet {guestId, lang}`; matching language = full acknowledgement bonus, otherwise half. The guest then says their order bubble ("Cho mình một cơm niêu nha!"); the card repeats the line as text, and the menu grid unlocks only after the greeting (the guest has to tell you what they want). (2) Tap the dish on the **menu grid** (the 4 dishes with recipes; icon, vi + en name, price). (3) **Tiền mặt / Thẻ** → `take_order {guestId, dishId, payment}`. Right dish → ticket placed, bell, "Đã nhận đơn T015"; wrong dish → the guest corrects ("Dạ không, mình gọi bánh mì mà.", `order_correction`), 8 game-s penalty (`mistakePenaltySec`), try again.
- *Speaker:* same flow for the car at the order point (headset; the car's bubble).
- *Giao món:* "Đóng túi" (`service_step` pack) then "Giao cho xe C004" / "Gọi số T015" (`service_step` hand_off).
- *AI keeps:* seating, running food, table checks, bussing (Son still does them, automatically, between your taps; the HUD shows "đang tự động: bưng món bàn 9").

**Chủ quán (owner)** — Loan Anh at the front
- *You see:* over Loan Anh's shoulder in the dining room; bottom sheet **Phòng ăn** with a mini floor plan (11 table buttons, indoor and patio, states: trống / có khách / cần dọn / đã hỏi thăm) and task cards.
- *You do:* **Chào khách** at the door (`greet`); **Xếp bàn**: a card "Khách (2 người) chờ bàn" → tap a free table on the plan → `seat {guestId, tableId}` (dirty → "Bàn chưa dọn", too small → "Bàn nhỏ quá"); **Bưng món** when a plate is on the pass (`service_step` run); **Hỏi thăm** a table that has eaten for a while (`check_table`), the guest answers (`check_reply`), +5 satisfaction, hearts; **Dọn bàn** (`bus`).
- *AI keeps:* order taking, packing, hand-offs (done by Loan Anh automatically between your taps).
- *Success:* seating within 30 s → content emote; checked tables more often end in a compliment to the cook.

**Khách · đi bộ (walk-in guest)**
- *Start:* tap a guest who is still outside or queueing, or **Khách mới · đi bộ** (spawns at `SPOT_spawn_walk_W`).
- *You see:* behind your guest; a 6-step checklist strip: Vào quán → Xếp hàng ("Bạn đứng thứ 2") → Gọi món → Chờ món → Vào bàn → Ăn & về.
- *You do:* at the counter (after the cashier greets you, AI or player): pick a dish, **Ăn tại quán / Mang đi**, **Tiền mặt / Thẻ** → `choose_order`. Then watch your ticket progress ("Đang nấu · bước 2/4", from the snapshot). Dine-in: the owner seats you ("Mời bạn ngồi bàn 9"). Eating: progress bar; **Khen món** opens 3 compliment lines (vi / en / mix from `dialogue.json`, `trigger: compliment`) or **Không nói gì** → `say {lineId}`; **Ra về** once half eaten (`leave`), or the guest leaves when done.
- *Result card:* waited 6 min, quote 20 min, satisfaction 92, "Cháy giòn!" if the crust was achieved.
- Player compliments appear as bubbles and in the log but are **not** written into the Lời khen journal (the journal keeps guests' words for Loan Anh; it marks nothing the player typed).

**Khách · ô tô (drive-thru guest)**
- *Start:* tap a car (picks its driver) or **Khách mới · ô tô** (the car approaches on `PATH_street_E`).
- *You see:* chase camera behind the car; lane strip "Xe thứ 3 trong làn".
- *You do:* **Lái tới** (tap) at each point where the car may advance: enter the lane, step up to the speaker, pull up to the window when waved forward, drive off → `drive`. Lane full on arrival: card "Làn đầy" with **Thử lại** (`drive` retries) or **Bỏ đi** (`leave`). At the speaker: the staff greets (bubble), you pick a dish on a menu-board styled grid → `choose_order` (payment is chosen at the window). At the window: **Trả tiền** (Tiền mặt / Thẻ) → `pay`; the staff hands the bag; **Lái đi**.
- *AI keeps:* nothing else; an idle driver is moved on by auto-assist after the timeout so the lane never blocks.

### 8.3 Labels
- DOM overlay chips (existing `.mp-nametag` restyled; Cream on Night ink, ≥ 4.5:1), positioned from `actors.headOf(id)` projected by the **active** camera. Chosen over sprites: correct Vietnamese shaping, crisp at any DPR, no texture per language, zero draw calls, already used.
- `src/diorama/labels.ts` (pure, node-tested) places labels each frame: candidates sorted by priority (played 100, focused/selected 90, staff 80, guests interacting with staff — ordering, at the window, being seated — 50, other guests 10; ties by screen y), greedy placement with a 4 px margin; a label that would overlap a placed one moves up once by its height; if it still overlaps it collapses to an 8 px dot (`.mp-label-dot`, keeps the kind colour). Full labels visible at once: **Low 8, Medium 12, High 16** (+ played and focused always). Off-screen or behind the camera: hidden.
- Text: built in one place, `labelFor(roles, subject, lang, { played, playing })` in `src/content/roleLabels.ts`, from `staff.json` + `roles.json`. **Outside role play** (overview, interior) a staff label is the **name alone**, no role: "Loan Anh" (with the owner key mark) and "Sơn"; a guest label stays "Khách · đi bộ" / "Khách · ô tô" (English "Guest · on foot" / "Guest · by car"). **While the player plays a role** every *other* character shows only its **role word**, no name: "Đầu bếp", "Thu ngân", "Chủ quán" (key mark kept on the owner), "Khách · đi bộ", "Khách · ô tô" and the English equivalents; the played character shows "Bạn · <vai>" ("You · Cook"). Lists where the player chooses a person keep name and role: the Thử vai list, the try-role dialog and the role chip use `choiceLabel` / `labelFor` of `roleModel.ts` ("Sơn · Thu ngân", "Bạn · Sơn · Thu ngân"). Staff labels change on `staff_rotated`. A "Sắp đổi ca" chip during a requested swap. The display name of the second staff member is "Sơn" (with the diacritic) everywhere; it lives only in `staff.json`.
- Settings: "Hiện tên Anh và Son" becomes **Hiện tên và vai / Show names and roles** with three options: Tất cả / Chỉ nhân viên / Tắt (default Tất cả).
- The overlay stays `aria-hidden`; the **Thử vai** list is the accessible equivalent.

### 8.4 Cameras for role play (`src/diorama/followCam.ts`, `src/diorama/views.ts`)
- **Follow (over-the-shoulder), people:** `PerspectiveCamera`, horizontal FOV 62° (portrait-safe formula as §6.5, vertical cap 78°), near 0.1, far 300. Desired position = actor + back 2.6 m + right 0.45 m + up 2.0 m (characters are 1.2 m tall); look-at = actor + forward 1.5 m at y 0.8. Forward = walker heading while walking; while working at a station, the marker `facing` of that station (so you look *at* the claypot over the shoulder).
- **Follow, cars:** back 6.0 m, up 3.2 m, look-at 5 m ahead at y 1.0; forward = path tangent.
- Smoothing: critically damped springs, half-life 0.18 s (position), 0.25 s (yaw); max 120°/s yaw.
- Collision: ray from the look-at point to the desired position against `COL_restaurant`, `COL_interior`, `COL_props` (BVH, built once); on hit, pull in to the hit distance − 0.2 m (min 0.9 m). While the actor is inside the restaurant footprint (bbox of `SM_floor_interior` ∪ `SM_dining_floor`) the roof, front wall and awning are hidden.
- Transitions: overview → follow and back use `views.transition` (matched pose, 900 ms ease-in-out cubic), interior → follow 600 ms. Rotation of the followed staff member keeps following the same person.
- **Reduced motion:** no smoothing, no tweens. The follow camera uses the **zone cameras** (`SPOT_cam_kitchen | front | floor | patio | lane`) and *cuts* between them when the actor's zone changes (zone from the actor's slot: kitchen stations → kitchen, cashier/window → front, indoor seats/queue → floor, patio → patio, lane → lane). Nothing moves continuously.
- Exit always returns to the view the player came from (overview preset or interior).

### 8.5 Picking characters (`src/diorama/pick.ts`, `src/diorama/actors/pickProxies.ts`)
- Every actor group gets an invisible proxy child: people `CylinderGeometry(0.38, 0.38, 1.25)` (one shared geometry), cars `BoxGeometry(2.0, 1.6, 4.4)` (shared). BVH computed once per shared geometry. Proxies are `visible = false` and never drawn; the picker tests the owning actor's visibility instead.
- `Picker.pick` returns `{ kind: 'hotspot', id: HotspotId } | { kind: 'actor', id: string }`; the nearest hit wins. Fallback when nothing is hit: the nearest projected head within 28 px, then the existing hot-spot projection test.
- `MiniPhoenixOptions.onPick?(hit)` replaces `onHotspot` (hot spots keep working through it).
- Drivers: a tap on a car selects its guest (`guest_car`).

### 8.6 The thử-vai dialog (`src/components/Simulator/Roles/TryRoleDialog.tsx`)
`role="dialog"`, `aria-modal="true"`, `aria-labelledby` (the label), `aria-describedby` (question + description). Focus moves to **Thử vai** on open, Tab cycles inside (focus trap), `Escape` = **Không**, focus returns to the element that opened it (the list button, or the canvas for a tap). Buttons: **Thử vai · Try it** (primary) and **Không · Not now**. Rendered inside the scene root (full screen safe). Strings from `roles.json`. Also logs "Bạn chọn thử vai Sơn · Thu ngân" when accepted.

### 8.7 Role HUDs (`src/components/Simulator/Roles/*`)
- `RoleHud.tsx` picks the HUD from `snapshot.player.role`; shared parts: top-left **Về toàn cảnh**, role chip with the label, speed control, assist setting; bottom sheet (max 45 % of the scene height, scrollable, safe-area padding) with prompt cards from `roleModel.cardsFor(snapshot.player, snapshot, content, lang)` (pure).
- `CookHud.tsx`, `CashierHud.tsx`, `OwnerHud.tsx` (with `TablePicker.tsx`), `WalkInHud.tsx`, `CarHud.tsx`, shared `MenuPicker.tsx` (dish grid; prices from `menuData.ts`; names vi/en).
- Mobile first: 390 px wide, cards stack, each ≥ 44 px tall; in the non-fullscreen layout the sheet renders below the canvas instead of over it.
- Keyboard: Tab order top bar → cards → sheet tabs; digits 1–9 trigger the nth card's primary action; `Escape` exits the role (when no dialog is open); every control has a visible focus ring.
- Screen readers: on start "Bạn đang vào vai Sơn · Thu ngân. Có 2 việc đang chờ."; the card list is a `<ul aria-label="Việc cần làm">`; new cards are announced through the existing activity log at most once every 2 s (summarised: "2 việc mới: Gọi món, Giao món").
- Feedback per action: success = small pop near the card + the matching bubble in the scene + a sound cue from the existing `soundService` cues (bell, sizzle, lid); rejection = card shake (no shake in reduced motion; a red outline instead) + a short toast with the reason (§9.3 reasons, `roles.json` strings); every action, rejection and auto-assist is a line in the activity log.

---

## 9. Role play: simulation (M14 staff roles, M15 guest roles)

### 9.1 Determinism contract
- Every player action is a `SimCommand` applied **between ticks at `clock.now`** (exactly how `command()` already works). The sim records `{ t: clock.now, seq, cmd }` for every command (including `open_shop`, `set_inputs`, breaks) in a command log.
- New `src/sim/replay.ts`:

```ts
export interface CommandLogEntry { t: number; seq: number; cmd: SimCommand }
/** Rebuilds a session: same content, inputs, seed; applies each logged command before tick `t` is processed. */
export function replay(content: SimContent, inputs: SimInputs, seed: number, log: readonly CommandLogEntry[], untilSec: number): Sim;
```

  `Sim` gains `commandLog(): readonly CommandLogEntry[]`. The worker gains `WorkerIn { type: 'command_log' }` → `WorkerOut { type: 'command_log'; log }` and `init` accepts an optional `replayLog` that it applies at the right ticks while advancing (rehearsal button **Chạy lại y hệt** / "Replay exactly", M14).
- Speed changes, camera, labels and UI state are never commands and never reach the sim.
- New RNG streams: `seating` (§7.3) and `player` (dish/archetype/patience of player-spawned guests and AI choices made on behalf of an idle player guest). Player guests never draw from `arrivals`, `orders`, `patience` or `dialogue`, so the AI guests of a run are the same whether or not the player spawned a guest. `STREAM_NAMES` gains both.

### 9.2 Control state (`src/sim/player.ts`, new; pure functions used by `engine.ts`)

```ts
export type ControlTarget = { kind: 'staff'; id: StaffId } | { kind: 'guest'; id: string };
export type RoleId = 'owner' | 'cashier' | 'cook' | 'guest_walk' | 'guest_car';

export interface ControlState {
  target: ControlTarget;
  /** Game-second the controlled character last became idle (null while busy). Assist timers run only while idle. */
  idleSince: number | null;
  /** Prompt id -> game-second it first appeared. */
  offeredAt: Map<string, number>;
  stats: { actions: number; rejected: number; mistakes: number; autoAssists: number; secByRole: Partial<Record<RoleId, number>> };
}
```

- One controlled character per session. `take_control` on a staff member on break or absent → rejected (`on_break` / `unknown_target`); on a guest who is `done` → `unknown_target`.
- **Scope** = which tasks wait for the player instead of being given to the controlled person by the scheduler:

| Role | Player scope (tasks offered as prompts) | Done by AI for the same person, immediately |
| --- | --- | --- |
| cook | every `cook`-role recipe step with `handsSec > 0` that the kitchen holder would take | `any` steps, cross-cover work |
| cashier | `greet` (optional), `take_order`, `pack`, `hand_off` (counter and window) | `seat`, `run`, `check_table`, `bus` |
| owner | `greet` (optional), `seat`, `run`, `check_table`, `bus` | `take_order`, `pack`, `hand_off` |
| guest_walk | choose order (dish, eat-in/take-away, payment), `say`, `leave` | walking, queueing, sitting, eating |
| guest_car | `drive` at each lane gate, choose order, `pay`, `leave` (only when the lane is full) | creeping in the queue |

- The other staff member is never blocked by the player: cross-cover rules are unchanged, so tasks in the player's scope can still go to the other person only through cross-cover or the solo rule.
- **Auto-assist:** each tick, for each prompt in scope: `due = max(offeredAt, idleSince) + assistAfterSec`. When the controlled character is idle and `now >= due`, the engine does that task exactly as the AI would (same scheduler path; for guests: dish/eat-in from the `player` stream, payment `card`, `drive` when allowed, no `say`) and emits `auto_assist`. Oldest due prompt first, one per tick. `assistAfterSec` default 90, allowed 30–300 (`set_inputs`), HUD setting **AI giúp sau** 30 / 60 / 90 / 180 game seconds.
- **Release** (`release_control`, or the guest finishes, or the session ends): all prompts return to normal AI scheduling at once; a player guest with no dish yet gets one from the `player` stream.

### 9.3 Commands, actions and validation

```ts
export type SimCommand =
  | /* existing */ { type: 'open_shop' } | { type: 'close_shop' } | { type: 'lift_lid'; ticketId?: string }
  | { type: 'set_inputs'; inputs: Partial<SimInputs> } | { type: 'start_break'; staff: StaffId; durationSec: number } | { type: 'end_break'; staff: StaffId }
  | { type: 'rotate_now' }
  | { type: 'take_control'; target: ControlTarget }
  | { type: 'release_control' }
  | { type: 'spawn_player_guest'; channel: 'on_foot' | 'drive_thru' }
  | { type: 'player'; action: PlayerAction };

export type Payment = 'cash' | 'card';
export type PlayerAction =
  | { kind: 'cook_step'; ticketId: string }
  | { kind: 'greet'; guestId: string; lang: Lang }
  | { kind: 'take_order'; guestId: string; dishId: string; payment: Payment }
  | { kind: 'service_step'; ticketId: string }                 // pack, hand_off or run: whichever is the ticket's current step
  | { kind: 'seat'; guestId: string; tableId: string }
  | { kind: 'check_table'; tableId: string }
  | { kind: 'bus'; tableId: string }
  | { kind: 'choose_order'; dishId: string; dineIn: boolean; payment: Payment | null }   // guests; cars pass null
  | { kind: 'pay'; payment: Payment }                           // car at the window
  | { kind: 'drive' }                                           // car: advance through the next lane gate
  | { kind: 'say'; lineId: string }                             // guest: a compliment or farewell line
  | { kind: 'leave' };                                          // guest: leave (eating >= 50 %, or lane full)

export type RejectReason = 'no_control' | 'wrong_role' | 'unknown_target' | 'not_ready' | 'busy' | 'rotating'
  | 'station_busy' | 'already_done' | 'wrong_dish' | 'table_dirty' | 'table_occupied' | 'table_too_small'
  | 'invalid_line' | 'on_break';
```

- Validation order: control exists → action fits the role → target exists → it is the target's current step/phase → the controlled person is idle (`busy`, `rotating` while reserved for a swap, `on_break`) → the station has a free unit (`station_busy`) → domain checks (`wrong_dish`, table checks, `invalid_line`: the line's `trigger` must be `compliment` or `farewell`). A rejected action changes nothing except `stats.rejected` and emits `player_action_rejected`. `wrong_dish` is the one rejection with a cost: the controlled person is busy for `mistakePenaltySec` (8) and `order_mistake` is emitted (the guest's correction bubble).
- An accepted action starts the task through the same code path the scheduler uses (`startAssignment` / `startStep`), so durations, station holds, crust rules and reports are identical to AI work. The action is echoed as `player_action`.
- `cook_step` on a burner continuation (the crisp step) is how the player "lifts the lid"; `lift_lid` stays as the story/AI command.
- **Lane for player cars** (`src/sim/lane.ts`): `Car.manual: boolean`. For a manual car, the transitions `approach→enter_lane`, `queue→order_point`, `creep→window` (once waved) and `window→exit` (after hand-off) wait for `drive`; the lane emits `car_waiting_driver {carId, next}` once per gate and the gate counts as an offered prompt for assist. A manual car arriving at a full lane does not balk; it waits at the entry (`approach` hold) until `drive` succeeds or `leave` (balk). The window hand-off step of a manual car's ticket is eligible only after `pay` (or assist).
- **Player guests** (`spawn_player_guest`): `guest_arrived` with `player: true`; archetype, language and patience from the `player` stream; `dishId` unset until `choose_order` (the `take_order` task for that guest is not eligible before it; the cashier's prompt reads "Khách đang chọn món…"). `on_foot` guests decide `walk_up` vs `dine_in` at `choose_order`. Player guests never abandon (their patience still drains, emotes still show, satisfaction is computed normally).

### 9.4 New events (`SimEvent` additions)

```ts
| { type: 'rotation_requested'; reason: 'interval' | 'queue' | 'command' }
| { type: 'rotation_deferred'; untilSec: number }
| { type: 'rotation_skipped'; reason: 'break' | 'absent' | 'closed' }
| { type: 'staff_rotated'; posts: Record<StaffId, PostId>; reason: 'interval' | 'queue' | 'command' }
| { type: 'guest_greeted'; guestId: string; staff: StaffId; lang: Lang; matched: boolean }
| { type: 'table_checked'; tableId: string; guestId: string; staff: StaffId }
| { type: 'control_taken'; target: ControlTarget; role: RoleId }
| { type: 'control_released'; target: ControlTarget; reason: 'player' | 'guest_done' | 'session_end' }
| { type: 'player_action'; action: PlayerAction }
| { type: 'player_action_rejected'; action: PlayerAction; reason: RejectReason }
| { type: 'order_mistake'; guestId: string; wrongDishId: string; dishId: string }
| { type: 'auto_assist'; target: ControlTarget; task: string; ticketId: string | null; guestId: string | null; tableId: string | null }
| { type: 'guest_said'; guestId: string; lineId: string; lang: Lang }
| { type: 'car_waiting_driver'; carId: string; guestId: string; next: VehicleState }
```

Extended: `guest_arrived` + `player?: true`; `guest_seated` + `tableId`, `area`; `step_started` keeps `staff` (now any post).

### 9.5 Snapshot additions (complete list)

```ts
export interface SnapshotStaff {
  present: boolean; onBreak: boolean; post: PostId; role: StaffRole; at: string; busy: boolean;
  /** Step or task name being done (e.g. 'cook', 'take_order', 'rotate'), null when idle. */
  task: string | null; ticketId: string | null; reserved: boolean; rotating: boolean;
}
export interface SnapshotTable { id: string; area: TableArea; seats: string[]; guestId: string | null; dirty: boolean; checked: boolean }
export interface PlayerPrompt {
  id: string;                         // deterministic: `${kind}:${ticketId ?? guestId ?? tableId ?? carId}:${stepIndex ?? 0}`
  kind: PlayerAction['kind'];
  ticketId: string | null; guestId: string | null; tableId: string | null;
  step: string | null; station: StationId | null;
  since: number;                      // game-second offered
  assistAt: number | null;            // game-second auto-assist will act (null while the character is busy)
  urgentUntil: number | null;         // e.g. end of the crust grace for a crisp step
}
export interface SnapshotPlayer {
  target: ControlTarget; role: RoleId; prompts: PlayerPrompt[]; idleSince: number | null; assistAfterSec: number;
  stats: { actions: number; rejected: number; mistakes: number; autoAssists: number };
}
// SimSnapshot gains:
staff: Record<StaffId, SnapshotStaff>;            // staffAt / staffBusy stay as derived fields for one milestone
rotation: { mode: RotationPolicy['mode']; nextAtSec: number | null; pending: boolean; count: number };
tables: SnapshotTable[]; cashierQueue: string[]; pickupWait: string[]; waitingSeat: string[];
player: SnapshotPlayer | null;
// SnapshotGuest gains: area, tableId, ticketId, player, dishChosen
```

### 9.6 Tests (M14, M15)
- `tests/sim/replay.test.ts`: for seeds 2026, 7, 99: a scripted session (take control of the cook, act on some prompts, idle on others, rotate_now, release, take the cashier, one wrong dish, spawn a player car and drive it; the script picks actions with a test-local seeded RNG, never `Math.random`) → `replay(content, inputs, seed, sim.commandLog(), sim.now)` gives a byte-identical `JSON.stringify(eventLog())`; run each 3 times.
- `tests/sim/player.test.ts`: every reject reason; wrong dish penalty; accepted actions reuse the AI path (same `step_started` fields as the AI run of that task); scope table per role; release returns prompts to the AI in the same tick.
- `tests/sim/assist.test.ts` (no-deadlock): for each of the 5 roles, take control at 11:00 and never act; run the default scenario to close; assert every ticket reaches `closed` or a counted abandon/balk, `isIdle()` becomes true within the existing 4-hour cap, `auto_assist` count > 0, and the lane never holds the same front car for longer than `assistAfterSec` + the longest lane step.
- `tests/sim/rotation.test.ts` (extended): a swap completes while the player controls an idle staff member.
- `tests/story/rehearsal.test.ts` (isolation, extended): role play in a rehearsal session leaves the story sim's event log, the journal and `firstVisitDone` unchanged; switching sessions sends `release_control` to the old one.
- `tests/story/roles.test.ts`: `roleModel.cardsFor` per role; `labelFor` never returns the string `anh`; vi/en strings exist for every `RejectReason`.
- `tests/diorama/labels.test.ts`, `tests/diorama/pick.test.ts` (actor proxies), `tests/diorama/views.test.ts` (matched pose math, portrait FOV formula, reduced-motion cut), `tests/diorama/followCam.test.ts` (spring settles, collision pull-in with a fake hit).
- e2e: `tests/e2e/roles.spec.ts` (M14: dialog by tap and by list, keyboard, cook flow with a crisp success, cashier wrong dish then right dish, exit restores the overview), `tests/e2e/guests.spec.ts` (M15: owner seats a guest at a chosen table, walk-in guest from spawn to "Ra về", car guest from spawn to exit, idle player auto-assisted).

---

## 10. Content

### 10.1 `src/content/staff.json`
Shape in §2. Validated by `parseStaff` in `src/sim/content.ts` (ids exactly `anh` and `son`, names non-empty, skills 0.5–2.0, exactly one owner).

### 10.2 `src/content/roles.json`

```json
{
  "version": 1,
  "roles": {
    "owner":      { "vi": "Chủ quán",      "en": "Owner",           "descVi": "Chào khách, xếp bàn, bưng món và hỏi thăm từng bàn.", "descEn": "Greet guests, seat them, bring the food and check on each table." },
    "cashier":    { "vi": "Thu ngân",      "en": "Cashier",         "descVi": "Chào khách, nghe khách gọi món, chọn đúng món và thu tiền.", "descEn": "Greet guests, listen to their order, pick the right dish and take payment." },
    "cook":       { "vi": "Đầu bếp",       "en": "Cook",            "descVi": "Làm từng bước món ăn; nhấc nắp niêu đúng lúc để cơm cháy giòn.", "descEn": "Cook each step; lift the claypot lid in time for a crispy crust." },
    "guest_walk": { "vi": "Khách · đi bộ", "en": "Guest · on foot", "descVi": "Vào quán, gọi món, ăn tại quán hoặc mang đi.", "descEn": "Walk in, order, eat in or take it away." },
    "guest_car":  { "vi": "Khách · ô tô",  "en": "Guest · by car",  "descVi": "Lái qua làn xe, gọi món ở loa, trả tiền và nhận món ở cửa sổ.", "descEn": "Drive through, order at the speaker, pay and pick up at the window." }
  },
  "ui": {
    "tryRole":      { "vi": "Bạn có muốn thử vai này không?", "en": "Would you like to try this role?" },
    "tryYes":       { "vi": "Thử vai", "en": "Try it" },
    "tryNo":        { "vi": "Không", "en": "Not now" },
    "assistHint":   { "vi": "Nếu bạn chờ lâu, AI sẽ làm giúp.", "en": "If you wait too long, the AI helps out." },
    "exitRole":     { "vi": "Về toàn cảnh", "en": "Back to overview" },
    "you":          { "vi": "Bạn", "en": "You" },
    "rotateNow":    { "vi": "Đổi ca ngay", "en": "Swap now" },
    "nextShift":    { "vi": "Đến lượt lúc {time}", "en": "Next swap at {time}" },
    "swapSoon":     { "vi": "Sắp đổi ca", "en": "Swap soon" },
    "newWalkGuest": { "vi": "Khách mới · đi bộ", "en": "New guest · on foot" },
    "newCarGuest":  { "vi": "Khách mới · ô tô", "en": "New guest · by car" },
    "eatIn":        { "vi": "Ăn tại quán", "en": "Eat in" },
    "takeAway":     { "vi": "Mang đi", "en": "Take away" },
    "cash":         { "vi": "Tiền mặt", "en": "Cash" },
    "card":         { "vi": "Thẻ", "en": "Card" },
    "drive":        { "vi": "Lái tới", "en": "Drive up" },
    "liftNow":      { "vi": "Nhấc nắp ngay!", "en": "Lift the lid now!" },
    "crispy":       { "vi": "Cháy giòn!", "en": "Crispy!" },
    "soggy":        { "vi": "Hơi nhão…", "en": "A bit soft…" },
    "assisted":     { "vi": "AI làm giúp: {task}", "en": "AI helped: {task}" }
  },
  "reject": {
    "no_control": { "vi": "Bạn chưa vào vai nào.", "en": "You are not playing a role." },
    "wrong_role": { "vi": "Việc này không thuộc vai của bạn.", "en": "That is not part of your role." },
    "unknown_target": { "vi": "Không còn ai ở đó.", "en": "Nobody is there any more." },
    "not_ready": { "vi": "Chưa tới lúc làm việc này.", "en": "Not ready yet." },
    "busy": { "vi": "Bạn đang bận tay.", "en": "Your hands are full." },
    "rotating": { "vi": "Đang đổi ca, chờ chút nhé.", "en": "Swapping shifts, one moment." },
    "station_busy": { "vi": "Bếp đó đang bận.", "en": "That station is busy." },
    "already_done": { "vi": "Việc này đã xong rồi.", "en": "Already done." },
    "wrong_dish": { "vi": "Khách không gọi món đó.", "en": "The guest did not order that." },
    "table_dirty": { "vi": "Bàn chưa dọn.", "en": "That table is not cleared." },
    "table_occupied": { "vi": "Bàn đã có khách.", "en": "That table is taken." },
    "table_too_small": { "vi": "Bàn nhỏ quá cho nhóm này.", "en": "Too small for this party." },
    "invalid_line": { "vi": "Câu này không dùng được ở đây.", "en": "That line does not fit here." },
    "on_break": { "vi": "Đang nghỉ giải lao.", "en": "On a break." }
  }
}
```

### 10.3 `src/content/dialogue.json` additions
New triggers: `greet_counter`, `order_counter`, `order_speaker`, `cashier_confirm`, `pay_prompt`, `order_correction`, `seat_offer`, `food_delivered`, `check_table`, `check_reply`, `window_pay`, `rotation_handoff`, `rotation_reply`. Placeholders: `{dish}` (dish name in the line's language, existing), `{price}` (formatted `$12.50`), `{to}` (display name from `staff.json`). Minimum: 3 vi + 2 en + 2 mix lines per trigger; ship at least these (Son and Loan Anh may rewrite any of them):

| Trigger | vi | en | mix |
| --- | --- | --- | --- |
| `greet_counter` | "Dạ chào anh/chị, mình dùng gì ạ?" · "Chào bạn, hôm nay ăn gì nè?" · "Dạ mời anh/chị xem menu ạ." | "Hi there! What can I get started for you?" · "Welcome in! Take your time." | "Hi anh/chị, hôm nay order gì ạ?" · "Chào bạn, what sounds good?" |
| `order_counter` | "Cho em một {dish} nha chị." · "Lấy mình một {dish}, ăn ở đây nha." · "Một {dish} mang về nha bạn." | "Could I get the {dish}, please?" · "One {dish} for here, thanks!" | "Cho mình một {dish}, for here nha." · "Một {dish} to go nha chị." |
| `order_speaker` | "Cho anh một {dish} nha em." · "Dạ cho chị một {dish}, cảm ơn em." · "Một {dish} thôi em." | "Hi, can I get one {dish}?" · "Yeah, just the {dish}, thanks." | "Hi em, cho anh một {dish} nha." · "One {dish} nha, cảm ơn!" |
| `cashier_confirm` | "Dạ, một {dish}. Của anh/chị {price} ạ." · "Dạ em nhận rồi, {price} nha." · "Một {dish}, tổng cộng {price} ạ." | "One {dish}, that's {price}." · "Got it! {price}, please." | "Một {dish} nha, total {price} ạ." · "Ok, {price} nha anh/chị." |
| `pay_prompt` | "Anh/chị trả tiền mặt hay thẻ ạ?" · "Mình quẹt thẻ hay tiền mặt nè?" · "Dạ thanh toán sao ạ?" | "Cash or card?" · "How would you like to pay?" | "Cash hay thẻ ạ?" · "Card hay tiền mặt nè?" |
| `order_correction` | "Dạ không, mình gọi {dish} mà." · "Ủa, em nghe nhầm rồi, {dish} nha." · "Không phải đâu, {dish} cơ." | "Oh, sorry, I said the {dish}." · "Actually, it was the {dish}." | "Không phải, {dish} nha em." · "Sorry, {dish} mới đúng." |
| `seat_offer` | "Mời anh/chị ngồi bàn này nha." · "Bàn trong này mát nè, mời mọi người." · "Dạ mời ngồi, món ra liền ạ." | "Right this way, this table's yours." · "Have a seat, food's coming soon." | "Mời ngồi đây nha, enjoy ạ!" · "Bàn này nha, make yourself at home." |
| `food_delivered` | "Món của anh/chị đây ạ, chúc ngon miệng!" · "Cơm niêu nóng hổi đây ạ." · "Dạ mời mọi người dùng bữa." | "Here you go, enjoy!" · "Careful, it's hot!" | "Đồ ăn tới rồi, enjoy nha!" · "Here you go, ngon miệng nha!" |
| `check_table` | "Món ăn vừa miệng không anh/chị?" · "Mọi người cần thêm gì không ạ?" · "Cơm cháy có giòn không nè?" | "How's everything tasting?" · "Can I get you anything else?" | "Ngon không ạ? Need anything else?" · "Everything ok không ạ?" |
| `check_reply` | "Ngon lắm chị ơi!" · "Dạ vừa lắm, cảm ơn chị." · "Cho thêm ly trà đá nha." | "Amazing, thank you!" · "Perfect, thanks for checking." | "Ngon quá, so good!" · "All good, cảm ơn nha!" |
| `window_pay` | "Dạ của anh/chị {price}, cảm ơn nhiều nha!" · "Túi của anh/chị đây ạ." · "Lái xe cẩn thận nha!" | "That's {price}. Thanks so much!" · "Here's your bag, have a good one!" | "{price} nha, thank you!" · "Đồ ăn đây, drive safe nha!" |
| `rotation_handoff` | "{to} ơi, tới lượt nấu nha. Niêu bên trái sắp cháy giòn đó!" · "Bếp giao lại cho {to} nè, cố lên!" · "{to} vào bếp nha, ra quầy đây." | "Your turn at the stove, {to}. Left pot's almost crispy!" · "Kitchen's yours, {to}!" | "{to} ơi, bếp của em nha. Good luck!" · "Your turn nha {to}!" |
| `rotation_reply` | "Ok, để đó em lo!" · "Dạ, giao cho em!" · "Ra quầy vui nha!" | "Got it!" · "On it!" | "Ok, em lo nha!" · "No problem, để em!" |

(`{to}` lines are spoken by staff only. All lines are original; review by Son and Loan Anh is plan v4 §14.6, still open.)

### 10.4 Report additions (`SimReport`)

```ts
limiting resource ids: 'burner' | 'cook' | 'front' | 'lane' | 'seats' | 'portions' | 'break' | 'rotation'
postUtilization: Record<PostId, number>;                          // share of the run each post was busy
staffPostSec: Record<StaffId, Record<PostId, number>>;             // seconds each person held each post
rotation: { count: number; skipped: number; deferred: number; handoffSec: number; crispLostNearRotation: number };
seatsByArea: Record<TableArea, { seated: number; avgOccupancy: number }>;
tableChecks: number;
player: null | { roleSec: Partial<Record<RoleId, number>>; actions: number; rejected: number; mistakes: number; autoAssists: number };
```
`crispLostNearRotation` = crisp steps that lost the flag within `walkSec + handoffSec + crustGraceSec` after a `rotation_requested`.
Report UI: "Đổi ca" block (§4.5), "Trong nhà / Ngoài hiên" seated counts, "Hỏi thăm bàn" count, and, when a player took part, "Bạn đã chơi: Đầu bếp 12 phút · 18 thao tác · AI giúp 3 lần". The side-by-side diff adds rows for rotation count, hand-over minutes, indoor seated, table checks.

---

## 11. Accessibility and i18n (additions to v4 §10)
- Every scene tap has a list/button equivalent: characters → **Thử vai** list; tables → the owner's floor plan buttons; stations → cook cards; the door → **Vào trong quán**; the indoor menu board → **Thực đơn** panel.
- All new strings: UI chrome in `Hud/text.ts` (vi + en), content strings in `roles.json`, `dialogue.json`, `recipes.json` labels, `staff.json` names. English toggle switches all of them; bubbles keep the speaker's language.
- Diacritics test string checked on: role HUD cards, the thử-vai dialog, labels, the menu board texture.
- Reduced motion: no camera eases (interior, follow, transitions are cuts), zone cameras in follow mode, no label/emote scaling, no card shake (outline instead), staff snap on rotation.
- Sound off: every action has a visual and a log line; the crust countdown is a bar plus text, not only a sound.
- Focus: full-screen and role toggles keep focus on the control that was used; exiting a role returns focus to the **Thử vai** button.
- Contrast ≥ 4.5:1 for labels, cards and toasts (Cream on Night ink, Night ink on Cream).
- Playwright checks the role HUD, the dialog and the fullscreen layout by role and name (`getByRole`), keyboard-only flows and focus return. `@axe-core/playwright` is not a dependency today; adding it needs Son's OK (AGENTS.md), so it is optional.

## 12. Performance budgets per quality tier

| Item | Low | Medium | High |
| --- | --- | --- | --- |
| Draw calls, overview, 30 guests + 12 cars (baseline today: 77 / 99 / 105 at 11 characters) | ≤ 140 | ≤ 150 | ≤ 150 |
| Draw calls, interior view | ≤ 120 | ≤ 135 | ≤ 140 |
| Draw calls, follow camera | ≤ 130 | ≤ 140 | ≤ 150 |
| Full labels visible at once (+ played, focused) | 8 | 12 | 16 |
| Interior point light | off | on | on |
| Tilt-shift in follow / interior | off | off | off (perspective views never use tilt-shift) |
| FPS on a mid-range phone profile (4× CPU throttle, 390 × 844) in every view | ≥ 30 | ≥ 30 | — |
| Added download | `restaurant.glb` ≤ +250 KB, `chars_base.glb` ≤ +20 KB; no new files | | |
| Main-thread work for labels + role HUD | ≤ 2 ms per frame (label placement on ≤ 40 candidates); React HUD renders only on snapshot (≤ 10/s) | | |

**Perf pass (after M15): adaptive quality and a Battery saver tier.** There are now four tiers, lightest first: Battery saver (`saver`, "Tiết kiệm pin"), Low, Medium, High. `quality.ts` keeps watching the frame time for the whole session instead of measuring once: it steps down one tier when the average frame time stays above 33 ms for 3 s, steps up one tier only after 20 s at or under 22 ms (35 ms on a tier that caps its frame rate), never past the device ceiling (Medium on phones and small touch screens, High elsewhere), and a tier it just left is banned for 60 s (doubling after every failed climb, up to 15 min), so it cannot flap. Phones and small touch screens start on Low, PCs on Medium, a device with Save-Data or 2 GB of memory on the Battery saver; the tier it settled on is remembered in `localStorage` for the next visit. A choice in Cài đặt always wins and stops the watching. Battery saver: no composer (direct render with the context's MSAA), render scale 0.75 on screens with a device pixel ratio of 2.5 or more (1 elsewhere), a 1024 shadow map baked once for the scenery and redrawn only when the sun has moved 0.35 degrees (people and cars get a contact-shadow disc instead), at most 8 guests, 4 cars, no ambient traffic or passers-by, 4 labels without dots, and a 30 fps cap. Phones and small touch screens cap every tier at 30 fps (a 120 Hz screen gains nothing on this scene and the pacing keeps the GPU queue short); a capped loop steps down only above 40 ms (about 25 fps) and up at or under 35 ms. Every tier refreshes its shadow map by hand (never every frame for the scenery; Low every 60 ms, Medium and High every 30 ms for people and cars), draws nothing while the tab is hidden or the canvas is off screen, skips characters outside the camera view, and animates small or distant ones at a third to a half of the rate. Medium uses single-pass FXAA instead of SMAA. The HUD takes at most 4 snapshots a second. The numbers are in `tools/perf/` (`node tools/perf/perf.mjs`).

Known baseline note: the M8 triangle count reported by `stats()` (≈ 233k) includes the shadow pass; v4's "≤ 120k on screen, Low" is measured on the colour pass only. M12 adds a `trianglesColour` field to `stats()` to measure it properly and reports it.

## 13. Strict CSP, sandboxed iframe, fallbacks (must keep working)
- **No WebAssembly:** crowd → straight-line walking (existing) + the waypoint routing for indoor legs (§7.5); models from `models/plain/` (existing).
- **No Worker:** the sim runs on the main thread through the same handler (existing `createResilientWorker`); commands, command log and replay go through the same `WorkerIn`/`WorkerOut` messages, so role play is identical.
- **Fullscreen refused** (no `allow="fullscreen"`, permissions policy, iPhone Safari): fill mode (§5).
- **No new dependencies.** Everything uses three.js, React, the Fullscreen API and existing libs (`three-mesh-bvh`, `postprocessing`, `@playwright/test`).

## 14. Privacy (unchanged)
- The private letter never enters any committed file, bundle, log, screenshot or fixture. Role play adds nothing that touches it; the mailbox flow is unchanged.
- "Loan Anh" and "Son" as display names are fine in public files and live in `src/content/staff.json`. Likenesses stay private-build only; the post hats live in `chars_base.glb` and are generated by the same scripts, so a private `chars_base.glb` built with the M12 tools has them (`docs/gift-build.md` gets one line saying so).
- Command logs, player stats and role-play state live in memory only; nothing new is written to `localStorage` except the label setting and the assist delay in `Hud/prefs.ts`.

## 15. Risks and decisions

| Risk | Mitigation |
| --- | --- |
| Deepening the building moves the patio and mailbox; visual snapshots change | Expected; M12 re-baselines `tests/e2e/__screenshots__` and attaches before/after screenshots for Son |
| Staff walks get long at 15× game speed, so actors lag behind the sim | Speed-scaled walker + skip-ahead (§7.5); front-of-house distances ≤ ~10 m by layout |
| Perspective cameras break code that assumes `OrthographicCamera` (projection, picking, cutaway zoom, post) | `views.ts` exposes `activeCamera`; M12 greps for `rig.camera` and routes every use through it; tests for projection with both camera types |
| Player and AI race for the same task | Scope rule: in-scope tasks are never scheduled for the controlled person until assist; stale taps are rejected with `already_done`, no penalty |
| Rotation stalls in a rush | Reservation waits only for the current job; skip on breaks; tests in §4.6 |
| Players feel the AI "steals" work | Assist timer runs only while the player's character is idle; visible countdown ring; setting 30–180 s |
| Bigger sim snapshot (player prompts, tables) at 10 Hz | Prompts only for the controlled character (≤ 20); tables ≤ 11; measure message size (< 16 KB) in M14 |
| iOS Safari fill mode and the URL bar | `100dvh`, `visualViewport` resize, safe-area padding; manual check on an iPhone listed in the M10 report |

Decisions taken here (Son may override in review, nothing blocks the work):
1. Son's default kitchen skill 1.15 (Loan Anh is the faster cook). Editable in `staff.json` and rehearsal.
2. Player-typed compliments are shown and logged but not saved in the Lời khen journal.
3. The interior is the same building, made 6.5 m deeper; the patio moves south by the same amount; the outdoor walk-up window becomes shop windows and the counter moves inside.
4. Role-play speed default 8 game-seconds per real second; assist after 90 game-seconds of idle time.
5. Role play is available in rehearsal too; **Chạy lại cùng khách** replays without the player, **Chạy lại y hệt** replays the same command log.

Open questions (only these):
1. Should Loan Anh's owner mark be the small key icon proposed, or something Son prefers (a flower, a star)? Placeholder: key icon.
2. Does Son want Loan Anh to always open the shop in the kitchen (`firstCook: 'anh'`, current default) or start at the front as owner?

## 16. Acceptance criteria

| # | Exercise | Expected result | How |
| --- | --- | --- | --- |
| A1 | Open `/?scene=legacy` and `/` | Both show Mini Phoenix; `dist/` contains no `PhoenixSimCanvas`, `threeScene`, `LunchRushRehearsal` strings | Playwright `build.spec.ts` + grep |
| A2 | Click **Toàn màn hình** in Chromium | `document.fullscreenElement` is the scene root; canvas fills the viewport; **Thoát** exits | `fullscreen.spec.ts` |
| A3 | Same with `requestFullscreen` rejected (sandbox stub), 390 px | `data-fullscreen="fill"`, fills viewport, no horizontal scroll, `Escape` exits, log inside root | `fullscreen.spec.ts` |
| A4 | Story shop, 65 game minutes after opening | One `staff_rotated`; log says who went where; labels "Sơn · Đầu bếp", "Loan Anh · Chủ quán" | `rotation.spec.ts` + `rotation.test.ts` |
| A5 | Rehearsal: rotation off vs every 45 min, same seed | Report shows 0 vs ≥ 2 swaps and hand-over minutes; side-by-side diff rows | `rehearsal.spec.ts` (extended) |
| A6 | A break during a requested swap | `rotation_skipped{break}`, next swap rescheduled, nobody works on a break | `rotation.test.ts` |
| A7 | **Vào trong quán** at noon | Perspective interior, roof hidden, seated indoor guests visible, draw calls ≤ overview and ≤ 120 (Low) | `interior.spec.ts` |
| A8 | Dine-in guest lifecycle | Event order queue → order → seated (indoor/patio) → run → eat → (check) → finish → bus | `engine.test.ts` |
| A9 | Tap Son, keyboard only | Dialog "Bạn có muốn thử vai này không?" + English line; Tab stays inside; Enter = Thử vai; Escape = Không | `roles.spec.ts` |
| A10 | Play the cook, lift a claypot lid inside the grace | "Cháy giòn!", ticket `crispy`, log line | `roles.spec.ts` + `player.test.ts` |
| A11 | Play the cashier, pick a wrong dish then the right one | Correction bubble, `order_mistake`, then `order_placed` | `roles.spec.ts` |
| A12 | Play the owner, seat a party at a dirty table, then a clean one | First rejected ("Bàn chưa dọn"), second `guest_seated{tableId}` | `guests.spec.ts` |
| A13 | Play a new walk-in guest through to leaving | All 6 checklist steps pass; compliment shown and logged, journal unchanged | `guests.spec.ts` |
| A14 | Play a new car guest through to exit | Lane gates wait for **Lái tới**; pay at window; exits | `guests.spec.ts` |
| A15 | Take each role and never act for 2 game hours | No stall: all guests served, abandoned or balked; `auto_assist` > 0; shop idles after close | `assist.test.ts` |
| A16 | Seed + inputs + command log replay, 3 seeds × 3 runs | Byte-identical event logs | `replay.test.ts` |
| A17 | Role play inside a rehearsal | Story sim log, journal, `firstVisitDone` unchanged | `rehearsal.test.ts` |
| A18 | Labels at default zoom, Low tier, busy noon | ≤ 8 full guest/staff labels + played; overlaps collapse to dots; no visible "anh" id | `labels.test.ts` + screenshot |
| A19 | Reduced motion, play the cook then exit | No camera tweens; zone cameras cut; nothing animates continuously | `roles.spec.ts` (reducedMotion) |
| A20 | Strict CSP build (no wasm, no worker), play the owner | Works on the main thread; staff walk around the pass wall via waypoints | `build.spec.ts` CSP variant |
| A21 | Diacritics string in role HUD, dialog, labels, menu board | Renders correctly | `text.spec.ts` (extended) + menu board screenshot |
| A22 | Public build audit | No letter words, no likeness files, OSM credit present | existing `build.spec.ts` + gift-build checks |
| A23 | Mid-range phone profile, Low, 4× CPU throttle: overview, interior, follow | ≥ 30 fps, draw calls within §12 | manual, numbers in the M15 report |

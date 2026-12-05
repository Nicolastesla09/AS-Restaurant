# AS restaurant — Phoenix Bánh Mì & Cơm Niêu OS

A warm, sunlit, mobile-first mini-OS and interactive 2D isometric simulator for **AS restaurant** in Phoenix, Arizona.

## Features

1. **Live Phoenix Simulator (2D Isometric Canvas)**
   - Procedurally rendered Sonoran Desert storefront, glowing Vietnamese lanterns, Saguaro cacti, shaded patio tables, bread oven, and steaming claypot stove.
   - Autonomous owner (`Anh`) and Phoenix customer archetypes reacting dynamically to `Hot Desert`, `Golden Sunset`, `Cool Evening`, and `Monsoon` weather regimes.
   - **BRB Mode** redirects walk-up customers smoothly to the glowing **QR Self-Order Stand**.
   - Subtle **Wooden Mailbox** near the corner of the cart opens a hidden personal letter & redeemable vouchers.

2. **Solo-Owner Kiosk & BRB Mode (`?mode=kiosk`)**
   - One-tap BRB controller with away presets, live countdown timer, and auto-generated QR code.
   - Bilingual Phoenix-adapted Vietnamese menu (*Bánh Mì, Cơm Niêu, Bún Thịt Nướng, Bò Lá Lốt, Gỏi Cuốn, Cà Phê Sữa Đá, Trà Tắc Mật Ong, Cà Phê Muối*).
   - US/Phoenix smart modifiers (`No Cilantro`, `No Pâté / Swap for Garlic Mayo`, `Extra Crispy Rice Crust`, `No Peanuts`, and 4 spice levels).
   - Built-in **Ask AS restaurant** FAQ helper and simulated Apple Pay / Square Pay checkout.

3. **Live Kitchen Queue**
   - Real-time ticket flow (`New` → `Cooking` → `Ready for Pickup`) with high-contrast allergy and modifier badges.

4. **Phoenix Weather & Local Taste Prep Advisor**
   - Connects to the Open-Meteo API for live Phoenix (`33.4484, -112.0740`) conditions with seasonal scenario testing (`113°F Heatwave`, `60°F Snowbird`, `August Monsoon`) and an interactive daily cover slider (`30–200` orders).

## Development

```bash
npm install
npm run dev
```

Customize personal details, coordinates, Square link, and letter text in `src/config/shopConfig.ts`.

## Mini Phoenix (in progress)

The next version of the simulator is a stylized 3D diorama of a Phoenix street corner, with Anh cooking and Sơn at the drive-thru window. Coding agents start with `AGENTS.md`, then `spec/as_restaurant_v4_full_plan.md` and the milestone tasks in `spec/tasks/`.

## Thời tiết / Weather (v6.1)

Seven weather states (`clear`, `hot`, `cloudy`, `light_rain`, `monsoon`, `dust`, `cool`) are a **sim input**: they change who arrives and how, where guests sit (the patio closes in rain, storm and dust), what they order (iced drinks in the heat, phở and hot coffee in the rain) and give the cooler a restock beat. The chip in the clock bar (and the icon and temperature in the phone clock) opens the weather panel: **Live Phoenix weather** (default), Clear, **a day of a season**, or **a picked look**; units auto / °C / °F; lightning flashes soft / full / off (reduced motion forces off); a night preview.

- Live weather uses only the open-meteo observation the app already fetches for the prep sheet (no key, nothing new in the CSP). If it is blocked, offline or fails, the sim stays on Clear, the chip says so and the retry button asks the app to fetch again. It never blocks loading. Weather data: Open-Meteo.com (see `CREDITS.md`).
- The render is tiered: Battery saver gets the sky tint and haze only; Low 500, Medium 1 000 and High 1 800 rain streaks on one line mesh made at load; reduced motion draws no rain and no flashes.
- Tests: `tests/sim/weather*.test.ts`, `tests/sim/fixtures/weather-log.sha256` (the third golden), `tests/diorama/weatherFx.test.ts`, `tests/ui/weatherModel.test.ts`, `tests/e2e/weather.spec.ts`.

## Phố và sân bay / The city and the airport (v6.1)

East of the lot: **Sunbeam Jewelers**, **Bright Box** (a generic phone store) and **Night Star Cinema** (invented films); west: **Windgate Pub** with a patio that closes in the rain. The **Thành phố / City** camera button opens the store cards (hours, open or closed, a line about each). On the eastern horizon the **Phoenix airport** has a runway, terminal, tower, hangars and planes; the **Sân bay / Airport** button opens the departures board (fictional connections to Ho Chi Minh City, Hanoi and Sydney, held in a storm or dust) and the small **Về Việt Nam / Bay đi Sydney** card, which is UI and render only (no sim command, the event log does not change). No brand names or logos anywhere (`tests/story/noBrands.test.ts`); the city is built once from `src/content/city.json` as three merged meshes and is drawn on Medium and High only.

## Downtown Phoenix thật / The real Downtown Phoenix (v7)

The restaurant now stands in a real piece of Downtown Phoenix, AZ: the corner of Washington St and 1st Ave, with about 1.5 km of OpenStreetMap buildings, streets, light rail, trees and parks around it. One ground and one sidewalk run from the lot into the city (no seam); the four stores and the home casita sit on real buildings with generic fronts and signs, and the Phoenix airport is on the eastern horizon in its real direction. The game opens with a high shot over Downtown that eases down to the shop (skipped for reduced motion, Battery saver, `?nointro` and any key, click or touch). Zoom out to see the whole city; the **Thành phố / City** and **Sân bay / Airport** buttons frame it.

- **Data:** `tools/osm/extract_city.mjs` turns an OpenStreetMap export into `public/models/osm_city.json` (about 120 KB, integer metres, street lamps and tree points included). The raw export (about 10 MB) is not committed: put it at `tools/osm/raw/downtown_phoenix.osm` (git-ignored) and run `node tools/osm/extract_city.mjs`. The output is deterministic.
- **Real names:** civic, arts, historic, faith, school, park and office-tower names from OSM (for example Phoenix City Hall, Symphony Hall, Luhrs Tower) show as world labels: none in the normal game view, small ones at mid zoom, the big landmarks from the city view, never overlapping and never over the HUD. Businesses and brands are excluded by `tools/osm/place_names.mjs` (brand tags, shops, food, hotels, banks, a brand-name list); `tests/story/noBrands.test.ts` checks the label list.
- **Tuyết rơi / Snow:** a weather state you can pick in the weather panel (live codes 71-77, 85, 86 map to it): flakes on one capped mesh, a slow white cover on the ground, roofs and patio, a cool sky, a soft wind. Reduced motion shows the cover without moving flakes.
- **Đêm / Night:** windows light up warm and varied and street lamps glow along the roads.
- **Credit:** **© OpenStreetMap contributors** shows at the bottom of the scene while the city is in view; ODbL 1.0, https://www.openstreetmap.org/copyright (also in `CREDITS.md`). OpenStreetMap is the only map source; nothing comes from Google.
- Tests: `tests/diorama/osmLib.test.ts`, `tests/diorama/osmCity.test.ts`, `tests/diorama/places.test.ts`, `tests/e2e/downtown.spec.ts`, `tests/e2e/city.spec.ts`.

## Buổi đóng cửa / The closing beat (v6.1)

After the last guest the camera eases in to a close, warm framing for the hug and the cheek kiss, follows the walk home and hands the view back at the day-end card (reduced motion: cuts instead of eases).

## Chế độ điện thoại / Phone mode

**Tiếng Việt.** Trên điện thoại, lần đầu mở sẽ hỏi bạn có muốn **chế độ điện thoại** không (đổi sau ở Cài đặt). Chế độ này giữ màn hình thoáng: cảnh 3D chiếm gần hết, bên trên chỉ có nút ≡, nút quay lại, đồng hồ và tốc độ; bên dưới là một nút việc lớn. Giữ điện thoại nằm ngang (hoặc để trình duyệt tự xoay khi khóa xoay đang bật). Máy luôn chạy ở mức đồ họa Thấp với tối đa 30 khung hình mỗi giây. Chạm lên sàn để đi tới đó; **Đi tới…** trong ngăn kéo làm điều tương tự bằng nút bấm.

**English.** On a phone the first visit asks whether you want **phone mode** (change it later in Settings). It keeps the screen clear: the 3D scene fills almost everything, with only the ≡ button, back, the clock and the speed on top and one large job button below. Hold the phone sideways (or let the page rotate itself when rotation lock is on). Phones always run the Low graphics tier capped at 30 frames per second. Tap the floor to walk there; **Go to…** in the drawer does the same with buttons.

## Cốt truyện và gợi ý / Story and hints

**Tiếng Việt.** Mỗi vai có một chương ngắn: một dòng mục tiêu nhỏ nói việc tiếp theo, và một vòng sáng (hoặc mũi tên ở mép màn hình) chỉ chỗ cần tới. Nếu bạn đứng yên, gợi ý đến theo thứ tự: sáng lên, một dòng nhắc, rồi mới tới lượt AI làm giúp, nên gợi ý không bao giờ đến sau khi AI đã làm. Ở Cài đặt, mục **Gợi ý** chọn *Theo cốt truyện + khi bí*, *Chỉ theo cốt truyện*, *Chỉ khi bí* hoặc *Tắt*; **Chơi lại cốt truyện** xoá tiến độ đã lưu. Phím **G** mở **Đi tới…**, **H** nhắc lại gợi ý, **M** tới thẻ trả lời của Loan Anh và Sơn. Cuối ngày, sau khi đóng cửa, hai vợ chồng ôm nhau, một cái hôn nhẹ lên má, tắt đèn quán rồi cùng đi bộ về căn nhà nhỏ bên kia đường; thẻ cuối ngày cho bạn bắt đầu **Ngày mới**. Có nút **Bỏ qua**; với chế độ giảm chuyển động, cảnh này chỉ là bốn cảnh cắt.

**English.** Every role has a short chapter: a small objective line says what to do next, and a glowing ring (or an arrow at the screen edge) points at where to go. If you stand still the hints come in order: a glow, a one-line note, and only then the AI helps, so a hint never arrives after the AI has already done the job. In Settings, **Hints** is *Story + when stuck*, *Story only*, *Only when stuck* or *Off*; **Replay the story** clears the saved progress. **G** opens **Go to…**, **H** repeats the hint, **M** jumps to Loan Anh and Sơn's reply card. At the end of the day, after closing, the couple hug, share a light kiss on the cheek, turn off the shop lights and walk home together to their small house across the street; the day-end card offers a **New day**. There is a **Skip** link, and with reduced motion the scene is four still cuts.

## Làm bánh mì / Making bánh mì

**Tiếng Việt.** Đầu bếp chọn ổ bánh (thường hoặc **Ổ lớn**) theo phiếu, nướng cho giòn, rồi đứng ở quầy bánh mì và thêm từng lớp theo phiếu: pate hay sốt, thịt, trứng, dưa leo, đồ chua, rau thơm, ớt và nước tương. Mỗi lớp là một khay: chạm, hoặc dùng phím số và mũi tên. Làm đúng hết thì món "hoàn hảo"; thiếu hay thừa thì khách vẫn ăn nhưng điểm hài lòng thấp hơn. AI chỉ làm thay khi bạn đứng yên đủ lâu.

**English.** The cook picks the loaf (regular or **Large loaf**), toasts it crisp, then stands at the bánh mì bench and adds the layers the ticket asks for: pâté or sauce, meat, egg, cucumber, pickles, herbs, chili and soy. Each layer is a tray: tap it, or use the number keys and arrows. Get every layer right for a perfect sandwich; a missing or extra layer still gets eaten, with a lower satisfaction score. The AI only steps in when you have been idle long enough.

## Thực đơn (giá tạm) / Menu (placeholder prices)

**Tiếng Việt.** Hai bánh mì đặc trưng của quán là **Bánh Mì Thịt Nướng Than** và **Bánh Mì Gà Xé**. Khi gọi bánh mì, khách có thể chọn **Ổ lớn** (thêm 2 đô) thay cho ổ thường (tuỳ chọn nằm trong `src/content/banhmi.json`). Quán còn có cơm niêu, phở, bún, gỏi cuốn và đồ uống; bia và rượu dùng tên chung, không nhãn hiệu. Giá các món mới của trò chơi (mã bắt đầu bằng `g-`) là **giá tạm**. Muốn đổi, chủ quán sửa `src/content/menu.json`: mỗi món có `priceUsd` (đô la) và tên `nameVi` / `nameEn`; giá các món còn lại nằm ở `src/data/menuData.ts`. Sau khi sửa, chạy `npm test` để kiểm tra. Mô phỏng và bảng thực đơn trong cảnh đọc cùng một nguồn.

**English.** The shop's two signature bánh mì are the **Charcoal-grilled Pork Bánh Mì** and the **Shredded Chicken Bánh Mì**. When ordering a bánh mì the guest can choose the **Large loaf** (Ổ lớn, +$2) instead of the regular one (the options live in `src/content/banhmi.json`). The menu also has claypot rice, phở, bún, summer rolls and drinks; beer and wine use generic names, no brands. The prices of the new game dishes (ids starting with `g-`) are **placeholders**. To change one the owner edits `src/content/menu.json`: each dish has `priceUsd` (dollars) and `nameVi` / `nameEn`; the prices of the other dishes live in `src/data/menuData.ts`. Run `npm test` after editing. The simulation and the in-scene menu board read the same source.

## How to play a role / Cách thử một vai

**Tiếng Việt.** Trong khung Mini Phoenix, bấm nút **Thử vai** (hoặc chạm thẳng vào một người trong quán). Quán có năm vai: chủ quán, thu ngân, đầu bếp, khách đi bộ và khách đi ô tô. Mỗi người có nhãn tên và vai phía trên đầu. Chọn một vai, trả lời **Có** cho câu "Bạn có muốn thử vai này không?" và camera sẽ đi theo người đó, nhìn qua vai. Công việc hiện thành các thẻ ở phía dưới: bấm nút lớn trên thẻ (hoặc phím 1 đến 9) để làm. Nếu bạn đứng yên, AI sẽ làm giúp sau vài chục giây (đổi ở "AI giúp sau"), nên quán không bao giờ bị kẹt. Bấm **Về toàn cảnh** hoặc phím Escape để quay lại; AI làm tiếp phần việc của bạn.

- Đầu bếp: bấm **Làm** trên từng phiếu; khi niêu cơm chuyển vàng, bấm **Nhấc nắp ngay!** kịp lúc để có "Cháy giòn!".
- Thu ngân: chào khách, chọn đúng món khách nói, rồi chọn tiền mặt hoặc thẻ; sau đó đóng túi và giao món.
- Chủ quán: chào khách, chọn khách chờ rồi chạm một bàn trên sơ đồ để xếp chỗ, bưng món, hỏi thăm và dọn bàn.
- Khách đi bộ ("Khách mới · đi bộ"): xếp hàng, gọi món, ăn tại quán hoặc mang đi, khen món rồi ra về.
- Khách đi ô tô ("Khách mới · ô tô"): bấm **Lái tới** ở từng điểm, gọi món ở loa, trả tiền ở cửa sổ rồi **Lái đi**.

Khi tập dượt, nút **Chạy lại y hệt** chạy lại đúng những gì bạn đã bấm. Vai chơi không ghi gì vào Lời khen và không đụng tới lá thư.

**English.** In the Mini Phoenix frame press **Try a role** (or tap someone in the shop). There are five roles: owner, cashier, cook, walk-in guest and drive-thru guest. Everyone carries a name and role label. Pick one, answer **Yes** to "Would you like to try this role?" and the camera follows that person over the shoulder. The work shows up as cards at the bottom: press the big button on a card (or keys 1 to 9). If you stand still the AI does the job for you after a delay you can set ("AI helps after"), so the shop never stalls. **Back to overview** or Escape returns you; the AI carries on with your jobs.

- Cook: press **Do it** on each ticket; when the claypot turns lantern-yellow, press **Lift the lid now!** in time for "Crispy!".
- Cashier: greet, pick the dish the guest said, choose cash or card, then pack and hand over.
- Owner: greet, choose a waiting party and tap a table on the plan to seat it, serve food, check on tables and clear them.
- Walk-in guest ("New guest · on foot"): queue, order, eat in or take away, compliment the food and leave.
- Drive-thru guest ("New guest · by car"): press **Drive up** at each point, order at the speaker, pay at the window and **Drive off**.

In a rehearsal, **Replay exactly** runs what you pressed again. Role play writes nothing to the compliments journal and never touches the letter.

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

The next version of the simulator is a stylized 3D diorama of a Phoenix street corner, with Anh cooking and Son at the drive-thru window. Coding agents start with `AGENTS.md`, then `spec/as_restaurant_v4_full_plan.md` and the milestone tasks in `spec/tasks/`.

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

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

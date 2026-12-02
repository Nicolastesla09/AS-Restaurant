# AS restaurant | Product spec addendum

Use alongside `as_restaurant_spec.md`. The proposed first release is a private gift for Anh. A second release lets her take live pickup orders. Both use the same menu, recipes and Sonoran Saigon artwork. Each has its own orders, settings and entry point.

## Anh opens the shop

The gift opens on the storefront with its sign turned to **Closed**. Anh taps **Mở cửa**. The sign flips, the lights under the awning come on, and the first guest asks for cơm niêu with a crispy rice crust. Anh lifts the lid and serves it. A small paper ticket marked **Đơn đầu tiên · #001** stays on the counter. She can tap it again on a later visit. Introduce the simulator controls after this moment. Returning visitors can go straight to the shop.

Place one pink carnation beside the wooden mailbox. Anh can find the letter at her own pace. Keep the letter and its text out of the public kiosk assets. Deliver the gift privately. Make the sign, claypot and mailbox usable through ordinary labeled buttons as well as by tapping the illustration. The scene works with sound off and with reduced motion.

## Rehearse a lunch rush

Give Anh a decision she can test. One example is eight guests arriving in ten minutes, two claypot burners and a five-minute break. These are editable scenario inputs. Model the minutes each dish needs her hands separately from the time it occupies a burner. Track prepared portions, the queue and pickup estimates. When all burners are occupied, the next claypot waits until both a burner and Anh are available for its next step.

At the end, show the longest wait, tickets served within their quoted window, and the first resource that limited service. Let Anh rerun the same arrivals and dish choices after changing one thing, such as staggering the break or preparing more of an ingredient. Label the outcome as simulated. The test controls operate on a separate service session from live ordering.

## Run a real pickup shift

If Anh already uses Square POS, the shortest route to live orders is to point the QR at her Square Online Ordering Profile and manage those orders in Square. A static gift site can link to this hosted service. Build the custom queue below if she wants her own workflow. Choose one destination for guest orders so she has one screen to watch. [Square ordering profiles and QR codes](https://squareup.com/help/us/en/article/8566-set-up-an-online-ordering-profile) · [Square pickup settings](https://squareup.com/help/us/en/article/8608-set-up-pickup-options-for-your-online-ordering-profile)

| Surface | Decision |
| --- | --- |
| Customer QR | Open the bilingual menu directly. Start with today's available dishes. Show the pickup window before checkout and give guests access to their own ticket. |
| Kitchen iPad | Give Anh large controls to start a ticket, mark it ready, record pickup, mark a dish sold out, or pause incoming orders. Keep prices, inventory, opening status and accepted tickets in a shared service. Restrict kitchen actions to the owner. |
| Confirmation | Offer **Pay at pickup** for the first live release. Issue the ticket after the order and stock reservation are saved together. A retry returns the existing ticket. Keep kitchen progress and payment status as separate fields. |
| BRB | Let Anh choose between accepting orders for a later window and pausing new orders. Include the ticket backlog, burner availability and time away in pickup estimates. When the timer runs out, ask Anh to confirm she is back before publishing normal service times. |

Browser storage suits a draft basket, personal settings or a one-device demo. A customer's phone and the kitchen iPad need a shared order service. If a submission loses its connection, show that confirmation is pending, retain the cart and reconcile the original request on reconnect. If online payment is added later, mark the matching order paid once the service verifies a completed provider payment. [MDN Web Storage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API) · [Square payment events](https://developer.squareup.com/docs/payments-api/webhooks) · [Square webhook verification](https://developer.squareup.com/docs/webhooks/step3validate)

Give guests separate actions for “Skip peanut topping” and “Tell the kitchen about an allergy.” The gỏi cuốn already includes peanut hoisin sauce in the draft recipe. An allergy request needs visible kitchen review of ingredients, sauces and shared equipment before Anh accepts it. Show the guest that the request is awaiting review. [CDC restaurant food allergy guidance](https://www.cdc.gov/restaurant-food-safety/php/practices/food-allergy-reactions.html)

## Create a prep sheet Anh can act on

Start a service with a short featured menu, for example two bánh mì, one claypot and one drink. Anh chooses which dishes are available each shift. Build the prep sheet from expected portions by dish and daypart, recipe quantities, usable stock and measured cooking yields. Expand a combo into its selected main and drink once.

For example, 12 standalone pork bánh mì and five combos containing pork bánh mì require 17 baguettes. At an illustrative 70 g of cooked pork each, demand is 1,190 g. With 350 g cooked pork available, the remaining 840 g cooked requires 1.20 kg raw at a 70% cooking yield. Anh can edit each assumption.

At closing, use completed sales and let Anh enter leftovers, waste or when a dish sold out. Show the count of comparable services behind a suggestion. Treat the draft's +35%, +45% and pâté opt-out figures as editable scenario assumptions. Show the baseline next to a weather-adjusted estimate. Use Phoenix local time for daylight and a separate weather state for heat or rain. Label cached forecasts with their time and scenario weather as a simulation.

For a noncommercial gift, Open-Meteo offers a free hosted tier with attribution. For a live Phoenix shop, the U.S. National Weather Service offers free public API data for any purpose, subject to rate limits. Open-Meteo also offers a commercial subscription. [Open-Meteo terms](https://open-meteo.com/en/terms) · [National Weather Service API](https://www.weather.gov/documentation/services-web-api)

## Acceptance checks

The kitchen, stock and retry checks target the custom ordering option. For a Square-hosted launch, place a pickup test order from a separate phone and verify the item, modifier and pickup window on Anh's POS.

| Exercise | Expected result |
| --- | --- |
| Open the gift on a phone with sound muted and reduced motion enabled | Anh can open the shop, serve the first guest and find the letter. The public customer build contains neither the letter text nor access to the owner queue. |
| Scan the counter QR on cellular data while the iPad is on Wi-Fi | The kitchen gets the matching ticket and modifiers. After Anh taps **Ready**, the customer sees that status. |
| Submit twice, or disconnect after the server accepts the order and then retry | The guest recovers one ticket. The kitchen has one order and inventory is decremented once. |
| Two phones simultaneously order the last available claypot portion | One gets the portion. The other sees the availability change before receiving a ticket. |
| Turn on BRB in rehearsal, then let a real BRB countdown expire | Rehearsal never changes the shop's live status. Only Anh's live return action restores normal pickup estimates. |
| Order gỏi cuốn and declare a peanut allergy | The request enters kitchen review, the sauce is visible, and the guest can see whether Anh has accepted the request. |
| Run the 17-sandwich example, then disconnect the weather service | The recipe totals match the worked example at baseline. The forecast shows its saved time or an unavailable state. |

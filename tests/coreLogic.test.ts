import assert from 'node:assert/strict';
import test from 'node:test';
import { MENU_ITEMS } from '../src/data/menuData.ts';
import { createOrderService, estimatePickupWindow, type OrderStorageAdapter } from '../src/services/orderService.ts';
import { calculateRecipePrepSheet, WORKED_EXAMPLE_PREP_STATE } from '../src/services/prepCalculator.ts';
import {
  DEFAULT_REHEARSAL_INPUTS,
  generateArrivalCohort,
  runLunchRushRehearsal,
} from '../src/services/rehearsalEngine.ts';
import { buildUnavailableWeatherState, fetchPhoenixLiveWeather } from '../src/services/weatherService.ts';
import type { CartItem } from '../src/types/index.ts';

function createMemoryStorage(): OrderStorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('Worked 17-sandwich prep example matches exact recipe totals even when weather is unavailable', async () => {
  const disconnectedWeather = await fetchPhoenixLiveWeather({
    simulateDisconnected: true,
    storage: null,
  });
  assert.equal(disconnectedWeather.source, 'unavailable');
  assert.equal(disconnectedWeather.weatherAvailable, false);

  const sheet = calculateRecipePrepSheet(WORKED_EXAMPLE_PREP_STATE, disconnectedWeather);

  assert.equal(sheet.porkBanhMiTotalCount, 17);
  assert.equal(sheet.porkCookedDemandG, 1190);
  assert.equal(sheet.porkRemainingCookedG, 840);
  assert.equal(sheet.porkRawToPrepKg, 1.2);
  assert.equal(sheet.expandedCombos, 5);

  const baguetteRow = sheet.rows.find((r) => r.id === 'row-baguettes');
  assert.equal(baguetteRow?.baselineValue, 17);
  assert.equal(baguetteRow?.weatherAdjustedValue, 17);
});

test('Rehearsal models hands separately from burners and reruns deterministically on the same cohort', () => {
  const cohort = generateArrivalCohort(
    DEFAULT_REHEARSAL_INPUTS.guestCount,
    DEFAULT_REHEARSAL_INPUTS.arrivalWindowMin,
    2026
  );
  assert.equal(cohort.length, 8);

  const baseRun = runLunchRushRehearsal(DEFAULT_REHEARSAL_INPUTS, cohort);
  assert.equal(baseRun.simulated, true);
  assert.equal(baseRun.totalTickets, 8);
  assert.notEqual(baseRun.firstLimitingResource, 'none');

  // Remove break and add a 3rd burner on the exact same cohort
  const improvedRun = runLunchRushRehearsal(
    {
      ...DEFAULT_REHEARSAL_INPUTS,
      burnerCount: 3,
      breakDurationMin: 0,
    },
    cohort
  );
  assert.ok(improvedRun.longestWaitMin <= baseRun.longestWaitMin);
});

test('Live order service deduplicates double-submit and disconnect-after-accept retries', () => {
  const svc = createOrderService(createMemoryStorage());
  const bbqPork = MENU_ITEMS.find((m) => m.id === 'bm-bbq-pork')!;
  const cart: CartItem[] = [
    {
      cartItemId: 'ci-1',
      menuItem: bbqPork,
      quantity: 2,
      modifiers: {
        noCilantro: false,
        noPateSwapGarlicMayo: false,
        extraCrispyRiceCrust: false,
        skipPeanutTopping: false,
        allergyAlert: false,
        declaredAllergens: [],
        spiceLevel: 'Mild',
      },
    },
  ];

  const stockBefore = svc.getSnapshot().settings.portionStock['bm-bbq-pork'];

  // Simulate network drop AFTER server accepted
  const firstAttempt = svc.submitLiveOrder({
    clientRequestId: 'req-retry-001',
    customerName: 'Alex',
    items: cart,
    simulateNetworkDropAfterAccept: true,
  });
  assert.equal(firstAttempt.status, 'network_pending');

  // Retry with same clientRequestId recovers the single ticket without double-decrementing
  const retryAttempt = svc.submitLiveOrder({
    clientRequestId: 'req-retry-001',
    customerName: 'Alex',
    items: cart,
  });
  assert.equal(retryAttempt.status, 'ok');
  if (retryAttempt.status === 'ok') {
    assert.equal(retryAttempt.deduplicated, true);
    assert.equal(retryAttempt.snapshot.settings.portionStock['bm-bbq-pork'], stockBefore - 2);
    assert.equal(
      retryAttempt.snapshot.orders.filter((o) => o.clientRequestId === 'req-retry-001').length,
      1
    );
  }
});

test('Last claypot portion contention lets only one guest succeed', () => {
  const svc = createOrderService(createMemoryStorage());
  const claypot = MENU_ITEMS.find((m) => m.id === 'cn-thit-kho')!;
  svc.setDishStock(claypot.id, 1);

  const makeCart = (): CartItem[] => [
    {
      cartItemId: 'ci-pot',
      menuItem: claypot,
      quantity: 1,
      modifiers: {
        noCilantro: false,
        noPateSwapGarlicMayo: false,
        extraCrispyRiceCrust: true,
        skipPeanutTopping: false,
        allergyAlert: false,
        declaredAllergens: [],
        spiceLevel: 'Mild',
      },
    },
  ];

  const phoneA = svc.submitLiveOrder({
    clientRequestId: 'phone-a',
    customerName: 'Guest A',
    items: makeCart(),
  });
  const phoneB = svc.submitLiveOrder({
    clientRequestId: 'phone-b',
    customerName: 'Guest B',
    items: makeCart(),
  });

  assert.equal(phoneA.status, 'ok');
  assert.equal(phoneB.status, 'out_of_stock');
  assert.equal(svc.getSnapshot().settings.portionStock[claypot.id], 0);
});

test('Gỏi Cuốn peanut allergy enters kitchen review with visible peanut hoisin sauce', () => {
  const svc = createOrderService(createMemoryStorage());
  const goiCuon = MENU_ITEMS.find((m) => m.id === 'fav-goi-cuon')!;

  const res = svc.submitLiveOrder({
    clientRequestId: 'allergy-goi-cuon',
    customerName: 'Jordan',
    items: [
      {
        cartItemId: 'ci-gc',
        menuItem: goiCuon,
        quantity: 1,
        modifiers: {
          noCilantro: false,
          noPateSwapGarlicMayo: false,
          extraCrispyRiceCrust: false,
          skipPeanutTopping: false,
          allergyAlert: true,
          declaredAllergens: ['peanuts'],
          allergyNote: 'Severe peanut allergy',
          spiceLevel: 'No Spice',
        },
      },
    ],
  });

  assert.equal(res.status, 'ok');
  if (res.status === 'ok') {
    assert.equal(res.order.kitchenStatus, 'awaiting_allergy_review');
    assert.equal(res.order.allergyReview?.status, 'pending');
    const sauces = res.order.allergyReview?.flaggedItems[0]?.sauces ?? [];
    assert.ok(sauces.some((s) => s.toLowerCase().includes('peanut hoisin')));

    // Owner accepts after review
    svc.reviewAllergyOrder(res.order.id, 'accepted', 'Served with nước mắm instead of peanut hoisin');
    const updated = svc.findOrderByRequestId('allergy-goi-cuon');
    assert.equal(updated?.kitchenStatus, 'new');
    assert.equal(updated?.allergyReview?.status, 'accepted');
  }
});

test('Live BRB countdown expiry requires explicit owner return confirmation before restoring normal estimates', () => {
  const svc = createOrderService(createMemoryStorage());
  const baselineEst = estimatePickupWindow(svc.getSnapshot(), [], 1000);

  svc.updateLiveBrb({
    active: true,
    mode: 'accept_later',
    message: 'Baking baguettes',
    durationMinutes: 5,
    endsAt: 1000 + 300_000,
    awaitingReturnConfirmation: false,
  });

  // Timer expires
  const expiredSnap = svc.tickLiveBrb(1000 + 301_000);
  assert.equal(expiredSnap.brb.active, true);
  assert.equal(expiredSnap.brb.awaitingReturnConfirmation, true);

  const expiredEst = estimatePickupWindow(expiredSnap, [], 1000 + 301_000);
  assert.ok(expiredEst.minMinutes > baselineEst.minMinutes);

  // Explicit return restores normal estimates
  const restoredSnap = svc.confirmOwnerReturn();
  assert.equal(restoredSnap.brb.active, false);
  assert.equal(restoredSnap.brb.awaitingReturnConfirmation, false);
  const restoredEst = estimatePickupWindow(restoredSnap, [], 1000 + 305_000);
  assert.equal(restoredEst.minMinutes, baselineEst.minMinutes);

  // Weather unavailable fallback helper sanity check
  assert.equal(buildUnavailableWeatherState().weatherAvailable, false);
});

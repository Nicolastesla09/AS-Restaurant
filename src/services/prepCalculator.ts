import { MENU_ITEMS } from '../data/menuData.ts';
import type {
  ClosingShiftLogEntry,
  PrepComparisonRow,
  PrepSheetOutput,
  PrepSheetState,
  PrepTipCard,
  WeatherState,
} from '../types/index.ts';

export const DEFAULT_PREP_SHEET_STATE: PrepSheetState = {
  featuredDishIds: [
    'bm-bbq-pork',
    'bm-saigon-classic',
    'cn-thit-kho',
    'ref-ca-phe-sua-da',
    'ref-signature-combo',
  ],
  daypartDemand: {
    'bm-bbq-pork': { lunch: 10, dinner: 4 },
    'bm-saigon-classic': { lunch: 8, dinner: 4 },
    'cn-thit-kho': { lunch: 4, dinner: 10 },
    'ref-ca-phe-sua-da': { lunch: 12, dinner: 4 },
  },
  comboCount: 6,
  comboMainId: 'bm-bbq-pork',
  comboDrinkId: 'ref-ca-phe-sua-da',
  assumptions: {
    cookedPorkPerBanhMiG: 70,
    usableCookedPorkStockG: 350,
    porkCookingYieldPct: 70,
    dryRicePerClaypotG: 165,
    usableSoakedRiceG: 0,
    riceHydrationYieldPct: 100,
    pateOptOutPct: 28,
    heatwaveShiftPct: 35,
    coolClaypotBoostPct: 45,
    monsoonTrimPct: 25,
  },
};

export const WORKED_EXAMPLE_PREP_STATE: PrepSheetState = {
  featuredDishIds: [
    'bm-bbq-pork',
    'cn-thit-kho',
    'ref-ca-phe-sua-da',
    'ref-signature-combo',
  ],
  daypartDemand: {
    'bm-bbq-pork': { lunch: 8, dinner: 4 }, // 12 standalone pork bánh mì
    'cn-thit-kho': { lunch: 2, dinner: 6 },
    'ref-ca-phe-sua-da': { lunch: 6, dinner: 2 },
  },
  comboCount: 5, // + 5 combos containing pork bánh mì = 17 baguettes
  comboMainId: 'bm-bbq-pork',
  comboDrinkId: 'ref-ca-phe-sua-da',
  assumptions: {
    cookedPorkPerBanhMiG: 70,
    usableCookedPorkStockG: 350,
    porkCookingYieldPct: 70,
    dryRicePerClaypotG: 165,
    usableSoakedRiceG: 0,
    riceHydrationYieldPct: 100,
    pateOptOutPct: 28,
    heatwaveShiftPct: 35,
    coolClaypotBoostPct: 45,
    monsoonTrimPct: 25,
  },
};

export const INITIAL_CLOSING_LOGS: ClosingShiftLogEntry[] = [
  {
    id: 'shift-seed-1',
    dateLabel: 'Last Tuesday (Golden)',
    regime: 'SUNSET_GOLDEN',
    dayType: 'weekday',
    soldCount: 52,
    leftoverBaguettes: 3,
    wastePorkGrams: 120,
    soldOutDishes: [],
    notes: 'Toasted baguettes stayed crisp in sealed bin.',
  },
  {
    id: 'shift-seed-2',
    dateLabel: 'Last Saturday (Warm)',
    regime: 'HOT_DESERT',
    dayType: 'weekend',
    soldCount: 74,
    leftoverBaguettes: 0,
    wastePorkGrams: 0,
    soldOutDishes: ['BBQ Grilled Pork', 'Vietnamese Iced Coffee'],
    notes: 'Sold out of iced coffee by 3:30 PM.',
  },
];

export function countComparableServices(
  logs: ClosingShiftLogEntry[],
  regime: WeatherState['regime']
): number {
  return logs.filter((l) => l.regime === regime).length;
}

export function calculateRecipePrepSheet(
  state: PrepSheetState,
  weather: WeatherState
): PrepSheetOutput {
  const { assumptions } = state;

  // Build expanded dish counts: standalone daypart demand + combo expanded ONCE
  const dishCounts = new Map<string, number>();
  for (const dishId of state.featuredDishIds) {
    if (dishId === 'ref-signature-combo') continue;
    const d = state.daypartDemand[dishId];
    const total = Math.max(0, (d?.lunch ?? 0) + (d?.dinner ?? 0));
    dishCounts.set(dishId, total);
  }

  const comboCount = Math.max(0, Math.round(state.comboCount));
  if (comboCount > 0) {
    dishCounts.set(
      state.comboMainId,
      (dishCounts.get(state.comboMainId) ?? 0) + comboCount
    );
    dishCounts.set(
      state.comboDrinkId,
      (dishCounts.get(state.comboDrinkId) ?? 0) + comboCount
    );
  }

  // Sum baseline recipe requirements across expanded dishes
  let baguettesBase = 0;
  let porkBanhMiCount = 0;
  let porkCookedTotalG = 0;
  let braisedPorkG = 0;
  let otherBeefFishG = 0;
  let claypotBase = 0;
  let dryRiceG = 0;
  let coffeeMl = 0;
  let teaMl = 0;
  let doChuaG = 0;
  let pateBanhMiCount = 0;

  for (const [dishId, count] of dishCounts.entries()) {
    if (count <= 0) continue;
    const dish = MENU_ITEMS.find((m) => m.id === dishId);
    if (!dish) continue;

    if (dish.recipe.baguettes) {
      baguettesBase += dish.recipe.baguettes * count;
    }

    if (dish.id === 'bm-bbq-pork') {
      porkBanhMiCount += count;
      porkCookedTotalG += count * assumptions.cookedPorkPerBanhMiG;
    } else if (dish.category === 'com_nieu' && dish.recipe.cookedPorkGrams) {
      braisedPorkG += dish.recipe.cookedPorkGrams * count;
    } else if (dish.recipe.cookedPorkGrams) {
      porkCookedTotalG += dish.recipe.cookedPorkGrams * count;
    }

    if (dish.recipe.cookedBeefGrams) {
      otherBeefFishG += dish.recipe.cookedBeefGrams * count;
    }
    if (dish.recipe.cookedFishTofuGrams) {
      otherBeefFishG += dish.recipe.cookedFishTofuGrams * count;
    }

    if (dish.category === 'com_nieu') {
      claypotBase += count;
      dryRiceG += count * assumptions.dryRicePerClaypotG;
    }

    if (dish.recipe.coffeeMl) {
      coffeeMl += dish.recipe.coffeeMl * count;
    }
    if (dish.recipe.teaMl) {
      teaMl += dish.recipe.teaMl * count;
    }
    if (dish.recipe.doChuaGrams) {
      doChuaG += dish.recipe.doChuaGrams * count;
    }
    if (dish.supportsNoPate) {
      pateBanhMiCount += count;
    }
  }

  // Pork worked-example exact math:
  // (cookedDemand - usableCookedStock) / (yieldPct / 100) / 1000
  const yieldRatio = Math.max(0.1, Math.min(1, assumptions.porkCookingYieldPct / 100));
  const porkRemainingCookedG = Math.max(
    0,
    porkCookedTotalG - Math.max(0, assumptions.usableCookedPorkStockG)
  );
  const porkRawToPrepKg = Number((porkRemainingCookedG / yieldRatio / 1000).toFixed(2));

  // Weather adjustment multipliers (ONLY applied when weather is available)
  const weatherApplied = weather.weatherAvailable;
  let banhMiMult = 1;
  let claypotMult = 1;
  let drinkMult = 1;
  let weatherStatusNote = 'Weather unavailable — showing baseline recipe totals only.';

  if (weatherApplied) {
    const tempF = weather.tempF ?? 85;
    const windMph = weather.windMph ?? 6;
    if (weather.regime === 'HOT_DESERT' || tempF >= 100) {
      banhMiMult = 1 + assumptions.heatwaveShiftPct / 100;
      claypotMult = Math.max(0.5, 1 - assumptions.heatwaveShiftPct / 200);
      drinkMult = 1 + assumptions.heatwaveShiftPct / 100;
      weatherStatusNote =
        weather.source === 'simulated'
          ? `Simulated Heatwave (+${assumptions.heatwaveShiftPct}% cold/Bánh Mì & drinks)`
          : `Live ${tempF}°F Heat Shift (+${assumptions.heatwaveShiftPct}% Bánh Mì & drinks)`;
    } else if (weather.regime === 'COOL_EVENING' || tempF <= 68) {
      claypotMult = 1 + assumptions.coolClaypotBoostPct / 100;
      drinkMult = 0.85;
      weatherStatusNote =
        weather.source === 'simulated'
          ? `Simulated Cool Evening (+${assumptions.coolClaypotBoostPct}% Cơm Niêu)`
          : `Live ${tempF}°F Cool Boost (+${assumptions.coolClaypotBoostPct}% Cơm Niêu)`;
    } else if (weather.regime === 'MONSOON' || windMph >= 18) {
      const trim = Math.max(0.4, 1 - assumptions.monsoonTrimPct / 100);
      banhMiMult = trim;
      claypotMult = trim;
      drinkMult = trim;
      weatherStatusNote =
        weather.source === 'simulated'
          ? `Simulated Monsoon (-${assumptions.monsoonTrimPct}% pre-assembled buffer)`
          : `Live Wind/Rain (-${assumptions.monsoonTrimPct}% pre-assembled buffer)`;
    } else {
      weatherStatusNote =
        weather.source === 'cached'
          ? `Cached forecast (${weather.cachedAt ?? 'saved'}) — balanced Phoenix mix`
          : `Live Phoenix (${tempF}°F) — balanced 1.00× baseline`;
    }
  }

  const adjBaguettes = Math.ceil(baguettesBase * banhMiMult);
  const adjPorkCookedG = Math.round(porkCookedTotalG * banhMiMult);
  const adjPorkRemainingG = Math.max(0, adjPorkCookedG - assumptions.usableCookedPorkStockG);
  const adjPorkRawKg = Number((adjPorkRemainingG / yieldRatio / 1000).toFixed(2));
  const adjClaypots = Math.ceil(claypotBase * claypotMult);
  const adjDryRiceKg = Number(((dryRiceG * claypotMult) / 1000).toFixed(2));
  const baseDrinkL = Number(((coffeeMl + teaMl) / 1000).toFixed(2));
  const adjDrinkL = Number(((baseDrinkL * drinkMult)).toFixed(2));
  const patePct = Math.max(0, Math.min(100, assumptions.pateOptOutPct)) / 100;
  const patePortionsBase = Math.round(pateBanhMiCount * (1 - patePct));
  const patePortionsAdj = Math.round(pateBanhMiCount * banhMiMult * (1 - patePct));

  const rows: PrepComparisonRow[] = [
    {
      id: 'row-baguettes',
      label: 'Bánh Mì Baguettes',
      viLabel: 'Bánh mì ổ (gồm combo mở rộng 1 lần)',
      unit: 'pcs',
      baselineValue: baguettesBase,
      weatherAdjustedValue: adjBaguettes,
      baselineDisplay: `${baguettesBase} pcs`,
      weatherAdjustedDisplay: `${adjBaguettes} pcs`,
      formulaNote: `${porkBanhMiCount} pork Bánh Mì + ${baguettesBase - porkBanhMiCount} other Bánh Mì`,
    },
    {
      id: 'row-pork',
      label: 'Cooked Pork -> Raw Pork Prep',
      viLabel: 'Thịt heo nấu chín -> thịt sống cần sơ chế',
      unit: 'kg raw',
      baselineValue: porkRawToPrepKg,
      weatherAdjustedValue: adjPorkRawKg,
      baselineDisplay: `${porkCookedTotalG.toLocaleString()} g cooked -> ${porkRawToPrepKg.toFixed(2)} kg raw`,
      weatherAdjustedDisplay: `${adjPorkCookedG.toLocaleString()} g cooked -> ${adjPorkRawKg.toFixed(2)} kg raw`,
      formulaNote: `(${porkCookedTotalG}g − ${assumptions.usableCookedPorkStockG}g on hand = ${porkRemainingCookedG}g) ÷ ${assumptions.porkCookingYieldPct}% yield`,
    },
    {
      id: 'row-claypot',
      label: 'Cơm Niêu Portions & Jasmine Rice',
      viLabel: 'Phần cơm niêu & gạo thơm ngâm sẵn',
      unit: 'pots',
      baselineValue: claypotBase,
      weatherAdjustedValue: adjClaypots,
      baselineDisplay: `${claypotBase} pots (${(dryRiceG / 1000).toFixed(2)} kg rice)`,
      weatherAdjustedDisplay: `${adjClaypots} pots (${adjDryRiceKg.toFixed(2)} kg rice)`,
      formulaNote: `${assumptions.dryRicePerClaypotG} g dry rice per claypot`,
    },
    {
      id: 'row-drinks',
      label: 'Iced Coffee & Tea Batch',
      viLabel: 'Cà phê sữa đá & Trà tắc',
      unit: 'L',
      baselineValue: baseDrinkL,
      weatherAdjustedValue: adjDrinkL,
      baselineDisplay: `${baseDrinkL.toFixed(2)} L`,
      weatherAdjustedDisplay: `${adjDrinkL.toFixed(2)} L`,
      formulaNote: 'Expanded from standalone drinks + combo drinks',
    },
    {
      id: 'row-pickles',
      label: 'Pickled Daikon & Carrot (Đồ chua)',
      viLabel: 'Đồ chua củ cải cà rốt',
      unit: 'kg',
      baselineValue: Number((doChuaG / 1000).toFixed(2)),
      weatherAdjustedValue: Number(((doChuaG * banhMiMult) / 1000).toFixed(2)),
      baselineDisplay: `${(doChuaG / 1000).toFixed(2)} kg`,
      weatherAdjustedDisplay: `${((doChuaG * banhMiMult) / 1000).toFixed(2)} kg`,
      formulaNote: '55 g per Bánh Mì',
    },
    {
      id: 'row-pate',
      label: 'Pâté vs Garlic Mayo Portions',
      viLabel: `Phần pâté (${assumptions.pateOptOutPct}% bỏ pâté)`,
      unit: 'portions',
      baselineValue: patePortionsBase,
      weatherAdjustedValue: patePortionsAdj,
      baselineDisplay: `${patePortionsBase} w/ pâté • ${pateBanhMiCount - patePortionsBase} garlic mayo`,
      weatherAdjustedDisplay: `${patePortionsAdj} w/ pâté • ${Math.round(pateBanhMiCount * banhMiMult) - patePortionsAdj} garlic mayo`,
      formulaNote: `Editable ${assumptions.pateOptOutPct}% pâté opt-out assumption`,
    },
  ];

  if (braisedPorkG > 0) {
    rows.push({
      id: 'row-braised-pork',
      label: 'Braised Pork Belly (Thịt Kho)',
      viLabel: 'Thịt kho trứng cho Cơm Niêu',
      unit: 'kg',
      baselineValue: Number((braisedPorkG / 1000).toFixed(2)),
      weatherAdjustedValue: Number(((braisedPorkG * claypotMult) / 1000).toFixed(2)),
      baselineDisplay: `${(braisedPorkG / 1000).toFixed(2)} kg cooked`,
      weatherAdjustedDisplay: `${((braisedPorkG * claypotMult) / 1000).toFixed(2)} kg cooked`,
      formulaNote: '110 g braised pork per Thịt Kho claypot',
    });
  }

  if (otherBeefFishG > 0) {
    rows.push({
      id: 'row-other-protein',
      label: 'Beef / Fish / Tofu Portions',
      viLabel: 'Bò / Cá / Đậu hũ đã sơ chế',
      unit: 'kg',
      baselineValue: Number((otherBeefFishG / 1000).toFixed(2)),
      weatherAdjustedValue: Number(((otherBeefFishG * claypotMult) / 1000).toFixed(2)),
      baselineDisplay: `${(otherBeefFishG / 1000).toFixed(2)} kg`,
      weatherAdjustedDisplay: `${((otherBeefFishG * claypotMult) / 1000).toFixed(2)} kg`,
      formulaNote: 'Per featured beef, fish, or tofu recipe',
    });
  }

  const tips: PrepTipCard[] = [];
  if (!weather.weatherAvailable) {
    tips.push({
      id: 'tip-weather-offline',
      title: 'Weather Service Unavailable',
      severity: 'warning',
      badge: 'Baseline Mode',
      body: 'Open-Meteo could not be reached and no cached Phoenix forecast was found. All quantities above match your exact baseline recipe totals.',
    });
  } else {
    if ((weather.humidity ?? 50) < 20) {
      tips.push({
        id: 'tip-humidity',
        title: `Desert Dry-Air Bread Alert (${weather.humidity}% RH)`,
        severity: 'warning',
        badge: 'Dry Air < 20%',
        body: 'Store par-baked baguettes in sealed food-grade bins and toast to order for 90 seconds so the crust stays crisp without drying out.',
      });
    }
    if (weather.regime === 'HOT_DESERT' || (weather.tempF ?? 85) >= 100) {
      tips.push({
        id: 'tip-heat',
        title: `Heatwave Shift (+${assumptions.heatwaveShiftPct}%)`,
        severity: 'highlight',
        badge: weather.source === 'simulated' ? 'Simulated Scenario' : 'Live Heat',
        body: 'Shift daytime prep toward Bánh Mì and iced drinks; hold heavy claypot prep for the post-6 PM dinner cool-down.',
      });
    } else if (weather.regime === 'COOL_EVENING' || (weather.tempF ?? 85) <= 68) {
      tips.push({
        id: 'tip-cool',
        title: `Cool Evening Claypot Boost (+${assumptions.coolClaypotBoostPct}%)`,
        severity: 'highlight',
        badge: weather.source === 'simulated' ? 'Simulated Scenario' : 'Live Cool',
        body: 'Feature Cơm Niêu at the top of the pickup menu and batch-soak extra jasmine rice ahead of evening service.',
      });
    } else if (weather.regime === 'MONSOON' || (weather.windMph ?? 0) >= 18) {
      tips.push({
        id: 'tip-monsoon',
        title: `Monsoon Margin Guard (-${assumptions.monsoonTrimPct}%)`,
        severity: 'warning',
        badge: weather.source === 'simulated' ? 'Simulated Scenario' : 'Live Storm',
        body: 'Trim pre-assembled stock to protect margins, focus on Bánh Mì + Drink combos, and weight down outdoor signage.',
      });
    }
  }

  return {
    totalBasePortions: Array.from(dishCounts.values()).reduce((a, b) => a + b, 0),
    expandedCombos: comboCount,
    weatherApplied,
    weatherStatusNote,
    porkBanhMiTotalCount: porkBanhMiCount,
    porkCookedDemandG: porkCookedTotalG,
    porkRemainingCookedG,
    porkRawToPrepKg,
    rows,
    tips,
  };
}

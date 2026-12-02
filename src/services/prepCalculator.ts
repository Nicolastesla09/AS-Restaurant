import type { PrepPlan, PrepTipCard, WeatherState } from '../types';

export function calculatePrepPlan(covers: number, weather: WeatherState): PrepPlan {
  const { tempF, humidity, windMph, regime } = weather;

  // Baseline Phoenix Saigon mix
  let banhMiRatio = 0.44;
  let comNieuRatio = 0.30;
  let coldBowlRatio = 0.26; // Bún Thịt Nướng + Gỏi Cuốn + Bò Lá Lốt
  let drinkAttachRate = 0.72;
  let prepSafetyMultiplier = 1.0;

  if (regime === 'HOT_DESERT' || tempF >= 100) {
    // +35% shift to Bánh Mì, Bún, Gỏi Cuốn & Iced Drinks during extreme desert heat
    banhMiRatio = 0.50;
    comNieuRatio = 0.18; // Post-6 PM dinner claypots
    coldBowlRatio = 0.32;
    drinkAttachRate = 0.95;
  } else if (regime === 'COOL_EVENING' || tempF <= 68) {
    // +45% boost to Cơm Niêu & hot savory braises for Snowbird / cool nights
    banhMiRatio = 0.36;
    comNieuRatio = 0.46;
    coldBowlRatio = 0.18;
    drinkAttachRate = 0.62;
  } else if (regime === 'MONSOON' || windMph >= 18) {
    // Grab & Go Bánh Mì + Drink combos, reduce pre-assembled inventory 25% to protect margins
    banhMiRatio = 0.54;
    comNieuRatio = 0.28;
    coldBowlRatio = 0.18;
    drinkAttachRate = 0.68;
    prepSafetyMultiplier = 0.75;
  }

  const effectiveCovers = Math.max(15, Math.round(covers * prepSafetyMultiplier));

  const baguettesPcs = Math.ceil(effectiveCovers * banhMiRatio * 1.08);
  const comNieuPortions = Math.ceil(effectiveCovers * comNieuRatio * 1.05);
  const coldBowlPortions = Math.ceil(effectiveCovers * coldBowlRatio);

  // Protein prep: ~0.34 lb per entrée across pork, shaking beef, fish & tofu
  const totalProteinLbs = Number((effectiveCovers * 0.36).toFixed(1));
  const totalProteinKg = Number((totalProteinLbs * 0.4536).toFixed(1));
  const porkLbs = Number((totalProteinLbs * 0.52).toFixed(1));
  const beefLbs = Number((totalProteinLbs * 0.24).toFixed(1));
  const fishAndTofuLbs = Number((totalProteinLbs * 0.24).toFixed(1));

  // Rice & vermicelli
  const dryJasmineRiceLbs = Number((comNieuPortions * 0.38).toFixed(1));
  const vermicelliPortions = Math.ceil(coldBowlPortions * 0.65);
  const ricePaperWrappers = Math.ceil(coldBowlPortions * 0.35 * 3); // ~3 wrappers w/ buffer

  // Drinks (Liters & Gallons)
  const drinkCups = Math.ceil(effectiveCovers * drinkAttachRate);
  const coffeeLiters = Number((drinkCups * 0.52 * 0.32).toFixed(1)); // concentrate + dilution
  const teaLiters = Number((drinkCups * 0.48 * 0.42).toFixed(1));
  const totalDrinkLiters = Number((coffeeLiters + teaLiters).toFixed(1));
  const totalDrinkGallons = Number((totalDrinkLiters * 0.2642).toFixed(1));

  // Pickles & Jalapeños
  const doChuaLbs = Number(((baguettesPcs * 0.12 + coldBowlPortions * 0.14)).toFixed(1));
  const jalapenoLbs = Number((baguettesPcs * 0.04 + comNieuPortions * 0.02).toFixed(1));

  // Phoenix US customer opt-out rate ~28% for Pâté -> split Pâté vs Garlic Mayo
  const pateOptOutRate = 0.28;
  const pateOrders = Math.round(baguettesPcs * (1 - pateOptOutRate));
  const garlicMayoOrders = baguettesPcs; // Garlic mayo goes on almost all + replaces pâté on ~28%
  const pateBatchLbs = Number((pateOrders * 0.065).toFixed(1));
  const garlicMayoLbs = Number((garlicMayoOrders * 0.055 + baguettesPcs * pateOptOutRate * 0.04).toFixed(1));

  const tips: PrepTipCard[] = [];

  if (humidity < 20) {
    tips.push({
      id: 'tip-humidity',
      title: `Desert Humidity Bread Alert (${humidity}% RH)`,
      severity: 'warning',
      badge: 'Dry Air < 20%',
      body: 'Phoenix desert air dries baguettes out rapidly. Store par-baked loaves in sealed food-grade bins with light moisture control, and toast to order for exactly 90 seconds so the crust shatters without tearing.',
    });
  }

  if (regime === 'HOT_DESERT' || tempF >= 100) {
    tips.push({
      id: 'tip-heatwave',
      title: `Heatwave Shift (${tempF}°F)`,
      severity: 'highlight',
      badge: '+35% Cold & Grilled',
      body: 'Shift daytime lunch prep +35% toward Bánh Mì, Bún Thịt Nướng, Gỏi Cuốn, and Iced Drinks. Hold heavy Cơm Niêu claypot rice prep for the post-6 PM dinner cool-down window.',
    });
  } else if (regime === 'COOL_EVENING' || tempF <= 68) {
    tips.push({
      id: 'tip-snowbird',
      title: `Snowbird & Cool Evening Boost (${tempF}°F)`,
      severity: 'highlight',
      badge: '+45% Cơm Niêu',
      body: 'Crisp Arizona evenings drive comfort-food demand! Boost Cơm Niêu & caramelized braises by +45% and pin Claypot Rice at the very top of the Kiosk menu.',
    });
  } else if (regime === 'MONSOON' || windMph >= 18) {
    tips.push({
      id: 'tip-monsoon',
      title: `Monsoon & High Wind Protocol (${windMph} mph)`,
      severity: 'warning',
      badge: '-25% Pre-Prep Margin Guard',
      body: 'Focus on Grab & Go Bánh Mì + Drink combos. Pre-assembled inventory is trimmed by 25% to protect food margins, and remember to weigh down patio umbrellas & chalkboard A-frames.',
    });
  } else {
    tips.push({
      id: 'tip-golden',
      title: `Golden Phoenix Patio Weather (${tempF}°F)`,
      severity: 'info',
      badge: 'Balanced Mix',
      body: 'Ideal patio weather for balanced afternoon Bánh Mì & Bún Thịt Nướng traffic transitioning smoothly into sizzling Cơm Niêu orders at sunset.',
    });
  }

  tips.push({
    id: 'tip-market-edge',
    title: 'Local Phoenix Market Edge',
    severity: 'info',
    badge: 'Solo-Owner Strategy',
    body: 'While established Phoenix spots (Central/North/West Valley) focus heavily on Phở and Bún Bò Huế, AS restaurant wins as a nimble solo operation on speed, freshness, and margins—pairing cold/grilled Vietnamese classics by day with signature sizzling Cơm Niêu at night.',
  });

  return {
    covers,
    regime,
    banhMiSharePct: Math.round(banhMiRatio * 100),
    comNieuSharePct: Math.round(comNieuRatio * 100),
    coldBowlSharePct: Math.round(coldBowlRatio * 100),
    items: [
      {
        id: 'prep-baguettes',
        label: 'Bánh Mì Baguettes',
        viLabel: 'Bánh mì ổ giòn (90s toast)',
        quantityDisplay: `${baguettesPcs} pcs`,
        subDetail:
          regime === 'MONSOON'
            ? 'Trimmed -25% storm buffer'
            : `${Math.round(banhMiRatio * 100)}% expected order share`,
        category: 'bread',
        deltaNote: humidity < 20 ? 'Seal in bins (<20% RH)' : undefined,
      },
      {
        id: 'prep-proteins',
        label: 'Grilled Pork / Beef / Tofu & Fish',
        viLabel: 'Thịt nướng, bò lúc lắc, cá & đậu hũ',
        quantityDisplay: `${totalProteinLbs} lbs (${totalProteinKg} kg)`,
        subDetail: `Pork ${porkLbs} lb • Beef ${beefLbs} lb • Fish/Tofu ${fishAndTofuLbs} lb`,
        category: 'protein',
      },
      {
        id: 'prep-com-nieu',
        label: 'Cơm Niêu Rice & Claypots',
        viLabel: 'Phần cơm niêu cháy giòn',
        quantityDisplay: `${comNieuPortions} pots`,
        subDetail: `${dryJasmineRiceLbs} lbs jasmine rice pre-soaked & portioned`,
        category: 'rice',
        deltaNote:
          regime === 'COOL_EVENING'
            ? '+45% evening surge'
            : regime === 'HOT_DESERT'
              ? 'Save 75% for post-6 PM'
              : undefined,
      },
      {
        id: 'prep-cold-bowls',
        label: 'Vermicelli (Bún) & Spring Roll Wrappers',
        viLabel: 'Bún tươi & bánh tráng Gỏi Cuốn',
        quantityDisplay: `${vermicelliPortions} bún • ${ricePaperWrappers} sheets`,
        subDetail: `${coldBowlPortions} chilled bowl & roll portions total`,
        category: 'fresh',
      },
      {
        id: 'prep-drinks',
        label: 'Iced Coffee & Honey Kumquat Tea',
        viLabel: 'Cà phê sữa đá & Trà tắc mật ong',
        quantityDisplay: `${totalDrinkLiters} L (${totalDrinkGallons} gal)`,
        subDetail: `~${drinkCups} cups • Coffee ${coffeeLiters} L • Tea ${teaLiters} L`,
        category: 'drinks',
        deltaNote: regime === 'HOT_DESERT' ? '95% drink attach rate' : undefined,
      },
      {
        id: 'prep-pickles',
        label: 'Pickled Daikon & Carrot + Jalapeños',
        viLabel: 'Đồ chua & ớt jalapeño tươi',
        quantityDisplay: `${doChuaLbs} lb đồ chua • ${jalapenoLbs} lb ớt`,
        subDetail: 'Crisp pickled veg + AZ Hot extra jalapeño reserve',
        category: 'fresh',
      },
      {
        id: 'prep-spreads',
        label: 'Pâté vs. Garlic Mayo Split',
        viLabel: 'Pâté gan & sốt bơ tỏi (28% không pâté)',
        quantityDisplay: `${pateBatchLbs} lb pâté • ${garlicMayoLbs} lb mayo`,
        subDetail: `Calibrated for ~28% Phoenix US opt-out on pâté`,
        category: 'sauces',
      },
    ],
    tips,
  };
}

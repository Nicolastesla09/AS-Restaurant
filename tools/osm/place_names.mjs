// Which OpenStreetMap names the diorama may show above buildings (v7), as one pure policy shared by the extractor and the tests.
//
// Shown: the OSM `name` as written (the bilingual UI does not translate place names) of civic, arts, historic, venue, faith, school, park and
// office-tower features. Never shown: anything commercial. A feature is dropped when it
//   * carries a brand, brand:wikidata or brand:wikipedia tag, or an operator that is a company (not a city, county, state, university or church),
//   * is a shop, craft, bank, hotel or motel, restaurant, bar, cafe, fast food, fuel station, car service, office of a company, parking,
//   * or its name matches the brand list below (banks, hotel chains, telecom, retailers, car and fast-food chains, sponsors),
//   * or its name says it is a business of that kind (Bank, Financial, Hotel, Inn, Suites, Motel, Casino, Garage, Parking ...).
// Data (c) OpenStreetMap contributors, ODbL 1.0.

/** Words and names that mark a commercial brand or a commercial kind of place. Case-insensitive, whole words where it matters. */
export const BRAND_NAME = new RegExp(
  [
    // banks and money
    'bank', 'financial', 'credit union', 'mortgage', 'insurance', 'wells fargo', 'chase', 'citi', 'u\\.s\\. bank', 'bbva', 'capital one', 'freeport', 'mcmoran',
    // hotels and lodging
    'hotel', 'motel', 'inn\\b', 'suites', 'lodge', 'hilton', 'hyatt', 'marriott', 'marriot', 'sheraton', 'renaissance', 'hampton', 'kimpton', 'palomar', 'westin', 'home2', 'residence inn', 'courtyard', 'embassy',
    // telecom, tech, media, retail, food, auto
    'apple', 'at&t', 't-mobile', 'verizon', 'sprint', 'microsoft', 'google', 'amazon', 'walmart', 'target\\b', 'walgreens', 'cvs', 'starbucks', 'mcdonald', 'subway', 'jack in the box', 'circle k', 'napa', 'sun devil auto', 'aamco', 'jiffy', 'pizza', 'burger', 'taco', 'fox\\b', 'cbs', 'nbc', 'abc\\d?\\b', 'ticketmaster', 'watermill', 'lazy',
    // commercial kinds
    'parking', 'garage', 'casino', 'pharmacy', 'apartments?', 'lofts?', 'residences', 'tyre', 'tire', 'auto', 'repair', 'warehouse', 'manufacturing', 'machine shop', 'restaurant', 'cafe', 'bar\\b', 'lounge', 'grill', 'cantina', 'bakery', 'market\\b',
    // sponsors and utilities
    'arizona financial', 'mortgage matchup', 'aps\\b', 'salt river', 'southwest gas', 'dorrance dome',
  ].join('|'),
  'i',
);

/** Operators that are public bodies, a church or a university (a company operator drops the place). */
const PUBLIC_OPERATOR = /^(city of|the city of|maricopa county|state of|arizona (state|board|department)|united states|u\.s\.|phoenix|the roman catholic|roman catholic|herberger|arizona science|unified|diocese|university)/i;

const COMMERCIAL_AMENITY = new Set(['restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'nightclub', 'biergarten', 'food_court', 'fuel', 'bank', 'atm', 'car_wash', 'car_rental', 'car_repair', 'parking', 'parking_space', 'vending_machine', 'telecommunication', 'clinic', 'dentist', 'doctors', 'pharmacy', 'veterinary', 'coworking_space', 'studio', 'ice_cream']);

export const PLACE_KINDS = ['civic', 'arts', 'venue', 'faith', 'school', 'historic', 'park', 'tower'];

/** The kind of a feature worth a name, or null. `heightM` is the real height when known. */
export function placeKind(tags, heightM = 0) {
  if (!tags || !tags.name) return null;
  if (tags.brand || tags['brand:wikidata'] || tags['brand:wikipedia'] || tags.shop || tags.craft) return null;
  if (tags.tourism && /^(hotel|motel|hostel|guest_house|apartment|camp_site|chalet)$/.test(tags.tourism)) return null;
  if (tags.amenity && COMMERCIAL_AMENITY.has(tags.amenity)) return null;
  if (tags.operator && !PUBLIC_OPERATOR.test(tags.operator)) return null;
  const name = displayName(tags.name);
  if (!name || name.length < 4 || name.length > 40 || BRAND_NAME.test(name)) return null;
  // a gift: no jails, forensic or law-enforcement sites among the labels (Son's review, v7)
  if (/\b(jail|prison|detention|forensic|correctional|police|sheriff|social security)\b/i.test(name)) return null;
  if (tags.amenity === 'prison' || tags.amenity === 'police') return null;
  const b = tags.building ?? '';
  if (/^(parking|garage|garages|apartments|residential|hotel|retail|warehouse|industrial|commercial_garage)$/.test(b) && !tags.historic) return null;
  if (tags.amenity === 'townhall' || tags.amenity === 'courthouse' || tags.amenity === 'police' || tags.amenity === 'fire_station' || tags.amenity === 'library' || tags.amenity === 'community_centre' || tags.amenity === 'public_building' || tags.office === 'government' || tags.amenity === 'government' || b === 'government' || b === 'civic' || b === 'public' || b === 'government_office' || tags.amenity === 'prison' || b === 'prison') return 'civic';
  if (tags.historic && tags.historic !== 'no') return 'historic';
  if (tags.amenity === 'theatre' || tags.amenity === 'arts_centre' || tags.amenity === 'cinema' || tags.amenity === 'planetarium' || tags.tourism === 'museum' || tags.tourism === 'gallery' || tags.tourism === 'attraction' || b === 'theatre') return 'arts';
  if (tags.leisure === 'stadium' || b === 'stadium' || tags.amenity === 'conference_centre' || tags.amenity === 'events_venue') return 'venue';
  if (tags.amenity === 'place_of_worship' || b === 'church' || b === 'chapel' || b === 'cathedral') return 'faith';
  if (tags.amenity === 'school' || tags.amenity === 'university' || tags.amenity === 'college' || b === 'school' || b === 'university') return 'school';
  if (tags.leisure === 'park' || tags.leisure === 'garden' || tags.leisure === 'recreation_ground' || tags.place === 'square' || tags.leisure === 'dog_park') return 'park';
  // a plain building=yes whose own name says what it is
  if (!tags.amenity && !tags.tourism && !tags.leisure) {
    if (/\b(city hall|council|courthouse|court complex|justice center|municipal|county|federal|police|fire (station|department))\b/i.test(name)) return 'civic';
    if (/\b(symphony hall|theat(er|re)|museum|science center|convention center|opera|arena)\b/i.test(name)) return /convention|arena/i.test(name) ? 'venue' : 'arts';
    if (/\b(church|basilica|chapel|cathedral|parish|temple)\b/i.test(name)) return 'faith';
    if (/\b(school|college|university)\b/i.test(name)) return 'school';
    if (/\b(plaza|park|garden)\b/i.test(name)) return 'park';
  }
  if ((b === 'office' || b === 'commercial' || b === 'yes' || b === 'skyscraper') && heightM >= 45 && !tags.amenity && !tags.tourism && !tags.leisure) return 'tower';
  return null;
}

/** The text shown: the OSM name as written, the first of several joined by ";". */
export function displayName(name) {
  // the parts of one complex ("... Convention Center North Building") show under the complex's own name
  return String(name).split(';')[0].trim().replace(/ (North|South|East|West) Building$/, '');
}

/** Well-known landmarks of a city centre: ranked first when they are in the data (a boost, never a way to add a name the policy refuses). */
export const LANDMARK = /city hall|symphony hall|convention center|luhrs tower|science center|basilica|union station|orpheum|herberger|courthouse|capitol|state house/i;

/** Weight of a kind when ranking (landmarks first). */
export const KIND_WEIGHT = { civic: 3, arts: 3, venue: 3, historic: 1.5, faith: 2, tower: 2, school: 1, park: 1 };

/**
 * Picks the names to show. `cands`: { name, kind, x, z, h (real m), area (m2) }. One per name (the biggest), no name that merely extends a kept one
 * ("... North Building" after the centre itself), at most `tier1` big landmarks and `tier2` smaller ones in all, tier 2 at least `gap` metres from any other.
 */
export function selectPlaces(cands, opt = {}) {
  const tier1 = opt.tier1 ?? 14;
  const total = opt.total ?? 48;
  const gap = opt.gap ?? 45;
  const best = new Map();
  for (const c of cands) {
    if (/ [A-F]$/.test(c.name)) continue; // lettered blocks of one campus ("Mercado B"): too many and too alike
    const prev = best.get(c.name);
    if (!prev || c.area > prev.area) best.set(c.name, c);
  }
  const score = (c) => Math.log2(Math.max(50, c.area)) * 0.6 + Math.min(c.h, 120) / 30 + KIND_WEIGHT[c.kind] + (LANDMARK.test(c.name) ? 6 : 0);
  const ranked = [...best.values()].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
  const kept = [];
  for (const c of ranked) {
    if (kept.length >= total) break;
    if (kept.some((k) => c.name.includes(k.name) || k.name.includes(c.name))) continue; // one name per place ("Create at Arizona Science Center" after the center)
    if (kept.some((k) => Math.hypot(k.x - c.x, k.z - c.z) < gap)) continue;
    kept.push(c);
  }
  return kept.map((c, i) => ({ ...c, tier: i < tier1 ? 1 : 2 }));
}

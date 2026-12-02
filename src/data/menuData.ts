import type { MenuCategory, MenuItem } from '../types/index.ts';

export const MENU_CATEGORY_LABELS: Record<MenuCategory, { title: string; subtitle: string }> = {
  banh_mi: {
    title: 'Bánh Mì',
    subtitle: 'Toasted 90s crispy baguettes • House pickles & garlic mayo',
  },
  com_nieu: {
    title: 'Cơm Niêu',
    subtitle: 'Signature sizzling claypot rice with golden crispy rice crust',
  },
  favorites: {
    title: 'Phoenix Favorites',
    subtitle: 'Grilled vermicelli bowls, grape-leaf beef & fresh chilled rolls',
  },
  refreshers: {
    title: 'Desert Refreshers & Combos',
    subtitle: 'Bold Vietnamese iced coffee, salted cream & kumquat tea',
  },
};

export const MENU_ITEMS: MenuItem[] = [
  // Bánh Mì
  {
    id: 'bm-saigon-classic',
    category: 'banh_mi',
    nameEn: 'Saigon Classic',
    nameVi: 'Bánh Mì Đặc Biệt',
    price: 10.5,
    description:
      'House pâté, Vietnamese ham, roasted pork, pickled daikon & carrot, cucumber, cilantro, and fresh jalapeño.',
    tags: ['Popular'],
    prepMinutes: 4,
    timing: { handsPrepMin: 1.5, burnerMin: 0, handsFinishMin: 1.5 },
    allergyInfo: {
      ingredients: ['Wheat baguette', 'Pork pâté', 'Vietnamese ham', 'Roasted pork', 'Pickled daikon & carrot', 'Cucumber', 'Cilantro', 'Jalapeño'],
      sauces: ['House garlic-egg mayo', 'Seasoned soy drizzle'],
      allergens: ['gluten', 'dairy'],
      sharedEquipmentNote: 'Toasted in shared convection oven and sliced on the main Bánh Mì board.',
    },
    recipe: {
      baguettes: 1,
      cookedPorkGrams: 65,
      doChuaGrams: 55,
      jalapenoGrams: 12,
      pateGrams: 28,
      garlicMayoGrams: 22,
    },
    defaultFeatured: true,
    supportsNoPate: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },
  {
    id: 'bm-bbq-pork',
    category: 'banh_mi',
    nameEn: 'BBQ Grilled Pork',
    nameVi: 'Bánh Mì Thịt Nướng',
    price: 10.5,
    description:
      'Lemongrass chargrilled pork, house garlic mayo, crisp pickled veggies, cucumber, and jalapeño.',
    tags: ['Popular', 'Heat Beater'],
    prepMinutes: 4,
    timing: { handsPrepMin: 1.5, burnerMin: 0, handsFinishMin: 1.5 },
    allergyInfo: {
      ingredients: ['Wheat baguette', 'Lemongrass grilled pork', 'Pickled daikon & carrot', 'Cucumber', 'Cilantro', 'Jalapeño'],
      sauces: ['House garlic-egg mayo', 'Caramelized fish-sauce pork glaze'],
      allergens: ['gluten'],
      sharedEquipmentNote: 'Grilled pork rests near sesame/soy marinades; bread toasted in shared oven.',
    },
    recipe: {
      baguettes: 1,
      cookedPorkGrams: 70,
      doChuaGrams: 55,
      jalapenoGrams: 12,
      garlicMayoGrams: 25,
    },
    defaultFeatured: true,
    supportsNoPate: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },
  {
    id: 'bm-crispy-pork-belly',
    category: 'banh_mi',
    nameEn: 'Crispy Pork Belly',
    nameVi: 'Bánh Mì Heo Quay',
    price: 11.5,
    description:
      'Crackling roast pork belly with savory glaze, cool cucumber, pickled daikon, and jalapeño.',
    tags: ['Popular', 'Spicy'],
    prepMinutes: 5,
    timing: { handsPrepMin: 2.0, burnerMin: 0, handsFinishMin: 1.5 },
    allergyInfo: {
      ingredients: ['Wheat baguette', 'Roast pork belly', 'Pickled daikon & carrot', 'Cucumber', 'Cilantro', 'Jalapeño'],
      sauces: ['Five-spice hoisin glaze', 'House garlic mayo'],
      allergens: ['gluten'],
      sharedEquipmentNote: 'Toasted in shared oven and dressed on shared prep counter.',
    },
    recipe: {
      baguettes: 1,
      cookedPorkGrams: 75,
      doChuaGrams: 55,
      jalapenoGrams: 14,
      garlicMayoGrams: 22,
    },
    defaultFeatured: false,
    supportsNoPate: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },
  {
    id: 'bm-lemongrass-tofu',
    category: 'banh_mi',
    nameEn: 'Glazed Lemongrass Tofu',
    nameVi: 'Bánh Mì Chay',
    price: 9.5,
    description:
      'Golden seared lemongrass tofu, vegan garlic-herb spread, pickled veggies, and crisp cucumber.',
    tags: ['Vegan Option', 'Heat Beater'],
    prepMinutes: 4,
    timing: { handsPrepMin: 1.5, burnerMin: 0, handsFinishMin: 1.5 },
    allergyInfo: {
      ingredients: ['Wheat baguette', 'Organic tofu', 'Lemongrass', 'Pickled daikon & carrot', 'Cucumber', 'Cilantro'],
      sauces: ['Soy-mushroom glaze', 'Vegan herb spread'],
      allergens: ['gluten'],
      sharedEquipmentNote: 'Tofu seared in dedicated pan; baguette toasted in shared convection oven.',
    },
    recipe: {
      baguettes: 1,
      cookedFishTofuGrams: 80,
      doChuaGrams: 55,
      jalapenoGrams: 10,
    },
    defaultFeatured: false,
    supportsNoCilantro: true,
    supportsSpice: true,
  },

  // Cơm Niêu
  {
    id: 'cn-thit-kho',
    category: 'com_nieu',
    nameEn: 'Caramelized Pork & Egg',
    nameVi: 'Cơm Niêu Thịt Kho Trứng',
    price: 15.5,
    description:
      'Slow-braised pork belly & soft egg in coconut caramel, served sizzling in claypot with crispy golden rice crust.',
    tags: ['Popular', 'Hot Comfort'],
    prepMinutes: 8,
    timing: { handsPrepMin: 1.5, burnerMin: 5.5, handsFinishMin: 1.0 },
    allergyInfo: {
      ingredients: ['Jasmine rice', 'Braised pork belly', 'Braised egg', 'Scallions', 'Pickled mustard greens'],
      sauces: ['Coconut caramel fish-sauce braise'],
      allergens: [],
      sharedEquipmentNote: 'Baked on shared claypot burners; contains egg and fish sauce.',
    },
    recipe: {
      cookedPorkGrams: 110,
      dryJasmineRiceGrams: 165,
      jalapenoGrams: 6,
    },
    defaultFeatured: true,
    supportsCrispyCrust: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },
  {
    id: 'cn-shaking-beef',
    category: 'com_nieu',
    nameEn: 'Shaking Beef',
    nameVi: 'Cơm Niêu Bò Lúc Lắc',
    price: 17.0,
    description:
      'Wok-seared tenderloin cubes in garlic butter over crisp watercress and sizzling claypot rice.',
    tags: ['Popular', 'Hot Comfort'],
    prepMinutes: 9,
    timing: { handsPrepMin: 2.0, burnerMin: 5.5, handsFinishMin: 1.5 },
    allergyInfo: {
      ingredients: ['Jasmine rice', 'Beef tenderloin', 'Watercress', 'Red onion', 'Garlic'],
      sauces: ['Garlic butter soy sear (contains dairy & wheat)'],
      allergens: ['dairy', 'gluten'],
      sharedEquipmentNote: 'Claypot rice baked on shared burners; beef seared in wok.',
    },
    recipe: {
      cookedBeefGrams: 120,
      dryJasmineRiceGrams: 165,
      jalapenoGrams: 6,
    },
    defaultFeatured: false,
    supportsCrispyCrust: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },
  {
    id: 'cn-ca-kho-to',
    category: 'com_nieu',
    nameEn: 'Claypot Braised Fish',
    nameVi: 'Cơm Niêu Cá Kho Tộ',
    price: 16.5,
    description:
      'Pepper-caramel glazed catfish fillet simmered in a traditional claypot with fragrant scallions and crispy rice.',
    tags: ['Hot Comfort'],
    prepMinutes: 9,
    timing: { handsPrepMin: 1.5, burnerMin: 6.0, handsFinishMin: 1.0 },
    allergyInfo: {
      ingredients: ['Jasmine rice', 'Catfish fillet', 'Scallions', 'Black pepper', 'Ginger'],
      sauces: ['Caramelized fish-sauce reduction'],
      allergens: [],
      sharedEquipmentNote: 'Simmered in dedicated fish claypots on shared claypot burners.',
    },
    recipe: {
      cookedFishTofuGrams: 120,
      dryJasmineRiceGrams: 165,
      jalapenoGrams: 6,
    },
    defaultFeatured: false,
    supportsCrispyCrust: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },
  {
    id: 'cn-mushroom-tofu',
    category: 'com_nieu',
    nameEn: 'Crispy Mushroom & Tofu Claypot',
    nameVi: 'Cơm Niêu Nấm Đậu Chay',
    price: 14.5,
    description:
      'Savory shiitake & king oyster mushrooms braised with crispy tofu over crackling golden claypot rice.',
    tags: ['Vegan Option', 'Hot Comfort'],
    prepMinutes: 8,
    timing: { handsPrepMin: 1.5, burnerMin: 5.5, handsFinishMin: 1.0 },
    allergyInfo: {
      ingredients: ['Jasmine rice', 'Shiitake & king oyster mushrooms', 'Crispy tofu', 'Scallions'],
      sauces: ['Mushroom-soy glaze (contains wheat)'],
      allergens: ['gluten'],
      sharedEquipmentNote: 'Cooked on shared claypot burners.',
    },
    recipe: {
      cookedFishTofuGrams: 115,
      dryJasmineRiceGrams: 165,
      jalapenoGrams: 6,
    },
    defaultFeatured: false,
    supportsCrispyCrust: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },

  // Phoenix Local Favorites
  {
    id: 'fav-bun-thit-nuong',
    category: 'favorites',
    nameEn: 'BBQ Pork Vermicelli Bowl',
    nameVi: 'Bún Thịt Nướng',
    price: 13.5,
    description:
      'Chargrilled lemongrass pork over chilled rice vermicelli, fresh herbs, crushed peanuts, and house fish sauce vinaigrette.',
    tags: ['Popular', 'Heat Beater'],
    prepMinutes: 5,
    timing: { handsPrepMin: 2.5, burnerMin: 0, handsFinishMin: 1.0 },
    allergyInfo: {
      ingredients: ['Rice vermicelli', 'Chargrilled lemongrass pork', 'Crisp lettuce', 'Cucumber', 'Pickled daikon & carrot', 'Fresh mint & cilantro', 'Crushed roasted peanuts (optional topping)'],
      sauces: ['House nước mắm (fish sauce, lime, garlic, sugar)'],
      allergens: ['peanuts'],
      hasPeanutTopping: true,
      sharedEquipmentNote: 'Assembled on cold prep station where crushed roasted peanuts are portioned.',
    },
    recipe: {
      cookedPorkGrams: 95,
      vermicelliGrams: 140,
      doChuaGrams: 60,
    },
    defaultFeatured: false,
    supportsNoPeanuts: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },
  {
    id: 'fav-bo-la-lot',
    category: 'favorites',
    nameEn: 'Grilled Beef in Grape Leaves (4 rolls)',
    nameVi: 'Bò Lá Lốt',
    price: 9.5,
    description:
      'Savory lemongrass-spiced beef wrapped in smoky grilled grape leaves, topped with roasted peanuts & scallions.',
    tags: ['Popular'],
    prepMinutes: 5,
    timing: { handsPrepMin: 2.5, burnerMin: 0, handsFinishMin: 1.0 },
    allergyInfo: {
      ingredients: ['Seasoned beef', 'Grape/betel leaves', 'Scallion oil', 'Crushed roasted peanuts (topping)', 'Pickled veggies'],
      sauces: ['Sweet chili fish-sauce dip'],
      allergens: ['peanuts'],
      hasPeanutTopping: true,
      sharedEquipmentNote: 'Grilled and finished with scallion oil on shared plating station with peanuts nearby.',
    },
    recipe: {
      cookedBeefGrams: 95,
      doChuaGrams: 40,
    },
    defaultFeatured: false,
    supportsNoPeanuts: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },
  {
    id: 'fav-goi-cuon',
    category: 'favorites',
    nameEn: 'Fresh Shrimp & Pork Spring Rolls (2 pcs)',
    nameVi: 'Gỏi Cuốn',
    price: 7.5,
    description:
      'Served chilled in delicate rice paper with herbs & vermicelli, paired with house peanut hoisin dipping sauce.',
    tags: ['Heat Beater'],
    prepMinutes: 3,
    timing: { handsPrepMin: 2.0, burnerMin: 0, handsFinishMin: 0.5 },
    allergyInfo: {
      ingredients: ['Rice paper wrappers', 'Poached shrimp', 'Sliced pork', 'Rice vermicelli', 'Lettuce, mint & chives'],
      sauces: ['House peanut hoisin dipping sauce (contains ground peanuts, hoisin/wheat, soy)'],
      allergens: ['peanuts', 'shellfish', 'gluten'],
      hasPeanutTopping: false,
      containsPeanutSauce: true,
      sharedEquipmentNote: 'Rolled on cold prep mat; house dipping sauce is peanut-based (swap to nước mắm only after kitchen review).',
    },
    recipe: {
      cookedPorkGrams: 45,
      vermicelliGrams: 45,
      ricePaperWrappers: 2,
    },
    defaultFeatured: false,
    supportsNoPeanuts: true,
    supportsNoCilantro: true,
  },
  {
    id: 'fav-cha-gio',
    category: 'favorites',
    nameEn: 'Crispy Imperial Rolls (3 pcs)',
    nameVi: 'Chả Giò',
    price: 8.0,
    description:
      'Golden fried crispy rolls stuffed with savory pork, taro, wood-ear mushroom, and glass noodles.',
    tags: ['Popular'],
    prepMinutes: 4,
    timing: { handsPrepMin: 1.5, burnerMin: 0, handsFinishMin: 1.5 },
    allergyInfo: {
      ingredients: ['Wheat pastry wrapper', 'Ground pork', 'Taro', 'Wood-ear mushroom', 'Glass noodles'],
      sauces: ['Sweet chili nước mắm dip'],
      allergens: ['gluten'],
      sharedEquipmentNote: 'Fried in shared fryer oil.',
    },
    recipe: {
      cookedPorkGrams: 55,
      doChuaGrams: 30,
    },
    defaultFeatured: false,
    supportsNoCilantro: true,
    supportsSpice: true,
  },

  // Desert Refreshers & Specials
  {
    id: 'ref-signature-combo',
    category: 'refreshers',
    nameEn: 'AS Signature Combo (Bánh Mì + Drink)',
    nameVi: 'Combo Bánh Mì & Nước',
    price: 14.5,
    description:
      'Any signature Bánh Mì paired with Vietnamese Iced Coffee (Cà Phê Sữa Đá) or Honey Kumquat Iced Tea.',
    tags: ['Popular', 'Heat Beater'],
    prepMinutes: 5,
    timing: { handsPrepMin: 2.0, burnerMin: 0, handsFinishMin: 1.5 },
    allergyInfo: {
      ingredients: ['Selected Bánh Mì (wheat baguette, protein, pickles)', 'Selected Iced Drink (coffee + condensed milk or kumquat tea)'],
      sauces: ['House garlic mayo / glaze per selected Bánh Mì'],
      allergens: ['gluten', 'dairy'],
      sharedEquipmentNote: 'Combines Bánh Mì station and espresso/tea drink station.',
    },
    recipe: {},
    defaultFeatured: true,
    isCombo: true,
    supportsNoPate: true,
    supportsNoCilantro: true,
    supportsSpice: true,
  },
  {
    id: 'ref-ca-phe-sua-da',
    category: 'refreshers',
    nameEn: 'Vietnamese Iced Coffee',
    nameVi: 'Cà Phê Sữa Đá',
    price: 5.5,
    description:
      'Slow-dripped dark roast phin coffee poured over sweetened condensed milk and crystal ice.',
    tags: ['Popular', 'Heat Beater'],
    prepMinutes: 2,
    timing: { handsPrepMin: 1.0, burnerMin: 0, handsFinishMin: 0.5 },
    allergyInfo: {
      ingredients: ['Dark roast phin coffee', 'Sweetened condensed milk', 'Filtered ice'],
      sauces: [],
      allergens: ['dairy'],
      sharedEquipmentNote: 'Prepared on dedicated beverage counter.',
    },
    recipe: {
      coffeeMl: 280,
    },
    defaultFeatured: true,
  },
  {
    id: 'ref-tra-tac',
    category: 'refreshers',
    nameEn: 'Honey Kumquat Iced Tea',
    nameVi: 'Trà Tắc Mật Ong',
    price: 5.0,
    description:
      'Bright citrus kumquat juice shaken with Arizona wildflower honey, jasmine green tea, and ice.',
    tags: ['Vegan Option', 'Heat Beater'],
    prepMinutes: 2,
    timing: { handsPrepMin: 1.0, burnerMin: 0, handsFinishMin: 0.5 },
    allergyInfo: {
      ingredients: ['Jasmine green tea', 'Fresh kumquat juice', 'Wildflower honey', 'Filtered ice'],
      sauces: [],
      allergens: [],
      sharedEquipmentNote: 'Shaken on beverage station; dairy-free and nut-free.',
    },
    recipe: {
      teaMl: 360,
    },
    defaultFeatured: false,
  },
  {
    id: 'ref-ca-phe-muoi',
    category: 'refreshers',
    nameEn: 'Salted Cream Coffee',
    nameVi: 'Cà Phê Muối',
    price: 6.0,
    description:
      'Rich Vietnamese iced coffee crowned with velvety whipped sea-salt cream foam.',
    tags: ['Popular', 'Heat Beater'],
    prepMinutes: 2,
    timing: { handsPrepMin: 1.2, burnerMin: 0, handsFinishMin: 0.5 },
    allergyInfo: {
      ingredients: ['Dark roast phin coffee', 'Condensed milk', 'Whipped sea-salt dairy cream'],
      sauces: [],
      allergens: ['dairy'],
      sharedEquipmentNote: 'Prepared on beverage station using dairy cream whisk.',
    },
    recipe: {
      coffeeMl: 280,
    },
    defaultFeatured: false,
  },
];

export const COMBO_MAIN_OPTIONS = MENU_ITEMS.filter((m) => m.category === 'banh_mi');
export const COMBO_DRINK_OPTIONS = MENU_ITEMS.filter(
  (m) => m.category === 'refreshers' && !m.isCombo
);

export const BRB_PRESET_MESSAGES = [
  "Baking a fresh batch of crispy baguettes — back in 5 min!",
  "Grabbing fresh ice & supplies — order ahead below!",
  "Sizzling Cơm Niêu in the back — scan or tap to pre-order!",
];

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
  tip?: string;
}

export const KIOSK_FAQS: FaqEntry[] = [
  {
    id: 'faq-com-nieu',
    question: 'What is Cơm Niêu (Claypot Rice)?',
    answer:
      'Cơm Niêu is traditional Vietnamese rice cooked directly in a heated clay pot until the bottom forms a nutty, golden crispy crust (cháy giòn). We serve it sizzling hot with savory braised pork, shaking beef, braised fish, or crispy mushrooms.',
    tip: 'Pro tip: Tap "Extra Crispy Rice Crust" in modifiers if you love crunchy rice!',
  },
  {
    id: 'faq-first-time',
    question: 'First time here — what should I order?',
    answer:
      'For hot Phoenix afternoons, try the AS Signature Combo (BBQ Grilled Pork Bánh Mì + Vietnamese Iced Coffee or Honey Kumquat Iced Tea). For dinner or cooler evenings, our Caramelized Pork & Egg Cơm Niêu is the signature favorite.',
    tip: 'Not a fan of pâté or cilantro? Both can be removed in one tap!',
  },
  {
    id: 'faq-allergies',
    question: 'Allergy Info (Peanuts, Shellfish, Gluten, Dairy)',
    answer:
      '• Peanuts: Bún Thịt Nướng and Bò Lá Lốt have roasted peanut toppings you can skip as a preference. Gỏi Cuốn uses a house peanut hoisin dipping sauce.\n• Declaring an allergy: Use "Tell the kitchen about an allergy" on any item. Your ticket enters visible kitchen review so Anh checks ingredients, sauces, and shared equipment before accepting.\n• Shellfish: Fresh Spring Rolls (Gỏi Cuốn) contain shrimp.\n• Gluten & Dairy: Baguettes contain wheat; Cà Phê Sữa Đá & Cà Phê Muối use dairy.',
  },
  {
    id: 'faq-spice',
    question: 'How spicy is AZ Hot vs Saigon Fire?',
    answer:
      '• No Spice: Zero jalapeños or chili — kid & sensitive-palate friendly.\n• Mild: Standard 2–3 thin fresh jalapeño slices (Bánh Mì) or light black pepper.\n• AZ Hot: Extra fresh jalapeño slices + cracked pepper kick.\n• Saigon Fire: Our house roasted chili-garlic saté oil — bright heat built for serious Arizona spice lovers!',
  },
];

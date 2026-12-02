import type { MenuCategory, MenuItem } from '../types';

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
  },
];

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
      'For hot Phoenix afternoons, try the AS Signature Combo (BBQ Grilled Pork Bánh Mì + Honey Kumquat Iced Tea or Vietnamese Iced Coffee). For dinner or cooler evenings, our Shaking Beef Cơm Niêu or Caramelized Pork & Egg Claypot are customer favorites.',
    tip: 'Not a fan of pâté or cilantro? Both can be removed in one tap!',
  },
  {
    id: 'faq-allergies',
    question: 'Allergy Info (Peanuts, Shellfish, Gluten, Dairy)',
    answer:
      '• Peanuts: Found in Bún Thịt Nướng, Bò Lá Lốt, and Gỏi Cuốn dipping sauce — tap "No Peanuts" and we prepare your dish separately.\n• Shellfish: Fresh Spring Rolls (Gỏi Cuốn) contain shrimp.\n• Gluten: Baguettes and soy/hoisin glazes contain wheat. Bún Thịt Nướng (with fish sauce) and Cơm Niêu can be prepared gluten-friendly on request.\n• Dairy: Cà Phê Sữa Đá & Cà Phê Muối use condensed milk / cream; Trà Tắc & Lemongrass Tofu Bánh Mì are 100% dairy-free.',
  },
  {
    id: 'faq-spice',
    question: 'How spicy is AZ Hot vs Saigon Fire?',
    answer:
      '• No Spice: Zero jalapeños or chili — kid & sensitive-palate friendly.\n• Mild: Standard 2–3 thin fresh jalapeño slices (Bánh Mì) or light black pepper.\n• AZ Hot: Extra fresh jalapeño slices + cracked pepper kick.\n• Saigon Fire: Our house roasted chili-garlic saté oil — bright heat built for serious Arizona spice lovers!',
  },
];

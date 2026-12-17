/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Category, Product, ProductAddon, ProductVariant } from '../types';

export const OFFICIAL_MENU_VERSION = '2026-12-17-v3';

export const SWEET_ADDONS: ProductAddon[] = [
  { id: 'sw-add-1', name: 'Sprinkles', price: 10 },
  { id: 'sw-add-2', name: 'Chocolate Sticks', price: 10 },
  { id: 'sw-add-3', name: 'Chocolate Nuts', price: 20 },
  { id: 'sw-add-4', name: 'Oreo', price: 20 },
  { id: 'sw-add-5', name: 'Kitkat', price: 20 },
  { id: 'sw-add-6', name: 'Chocolate Base', price: 20 },
  { id: 'sw-add-7', name: 'Icecream', price: 30 },
  { id: 'sw-add-8', name: 'Extra Chocolate', price: 30 },
  { id: 'sw-add-9', name: 'Chocolate Balls', price: 30 },
  { id: 'sw-add-10', name: 'Brownie', price: 30 }
];

export const SAVORY_ADDONS: ProductAddon[] = [
  { id: 'sv-add-1', name: 'Cheese', price: 30 },
  { id: 'sv-add-2', name: 'Cheese Slice', price: 20 },
  { id: 'sv-add-3', name: 'Extra Toppings', price: 20 },
  { id: 'sv-add-4', name: 'Mayonnaise Dip', price: 20 },
  { id: 'sv-add-5', name: 'Periperi', price: 20 }
];

export const DEFAULT_CATEGORIES: Category[] = [
  // Main Category: Waffles + Sub-Categories
  { id: 'cat-waffles', name: 'Waffles', sortOrder: 1, icon: '🧇' },
  { id: 'cat-stick-waffles', name: 'Stick Waffles', sortOrder: 2, icon: '🍡', parentId: 'cat-waffles' },
  { id: 'cat-classic-waffles', name: 'Classic Waffles', sortOrder: 3, icon: '🧇', parentId: 'cat-waffles' },
  { id: 'cat-waffle-cakes', name: 'Waffle Cake', sortOrder: 4, icon: '🎂', parentId: 'cat-waffles' },

  // Dessert Categories
  { id: 'cat-chocolate-bowls', name: 'Chocolate Bowl', sortOrder: 5, icon: '🍨' },
  { id: 'cat-pancakes', name: 'Pancake', sortOrder: 6, icon: '🥞' },
  { id: 'cat-doracake', name: 'Doracake', sortOrder: 7, icon: '🥮' },
  { id: 'cat-special', name: 'Special', sortOrder: 8, icon: '🍫' },

  // Main Category: Drinks & Shakes + Sub-Categories
  { id: 'cat-drinks', name: 'Drinks & Shakes', sortOrder: 9, icon: '🥤' },
  { id: 'cat-shakes', name: 'Shakes', sortOrder: 10, icon: '🥤', parentId: 'cat-drinks' },
  { id: 'cat-mocktails', name: 'Mocktail', sortOrder: 11, icon: '🍹', parentId: 'cat-drinks' },
  { id: 'cat-beverages', name: 'Beverages', sortOrder: 12, icon: '💧', parentId: 'cat-drinks' },

  // Savory Categories
  { id: 'cat-pizza', name: 'Pizza', sortOrder: 13, icon: '🍕' },
  { id: 'cat-burgers', name: 'Burger', sortOrder: 14, icon: '🍔' },
  { id: 'cat-fries', name: 'French Fries', sortOrder: 15, icon: '🍟' },

  // Main Category: Momos + Sub-Categories (including Momos Platter)
  { id: 'cat-momos', name: 'Momos', sortOrder: 16, icon: '🥟' },
  { id: 'cat-momos-veg', name: 'Veg Momos', sortOrder: 17, icon: '🥬', parentId: 'cat-momos' },
  { id: 'cat-momos-paneer', name: 'Paneer Momos', sortOrder: 18, icon: '🧀', parentId: 'cat-momos' },
  { id: 'cat-momos-chicken', name: 'Chicken Momos', sortOrder: 19, icon: '🍗', parentId: 'cat-momos' },
  { id: 'cat-momos-platter', name: 'Momos Platter', sortOrder: 20, icon: '🍱', parentId: 'cat-momos' },

  { id: 'cat-spring-roll-cheese-ball', name: 'Spring Roll & Cheese Ball', sortOrder: 21, icon: '🌯' },

  // Main Category: Add Ons + Sub-Categories
  { id: 'cat-addons', name: 'Add Ons', sortOrder: 22, icon: '✨' },
  { id: 'cat-addons-sweet', name: 'Sweet Add-ons', sortOrder: 23, icon: '🍫', parentId: 'cat-addons' },
  { id: 'cat-addons-savory', name: 'Savory Add-ons', sortOrder: 24, icon: '🧀', parentId: 'cat-addons' }
];

function makeItem(
  id: string,
  name: string,
  categoryId: string,
  price: number,
  options?: {
    variants?: ProductVariant[];
    addons?: ProductAddon[];
    description?: string;
    stockQty?: number;
  }
): Product {
  return {
    id,
    name,
    categoryId,
    price,
    costPrice: Math.round(price * 0.4),
    gstRate: 0,
    trackStock: true,
    stockQty: options?.stockQty ?? 50,
    minStockAlert: 10,
    description: options?.description,
    isAvailable: true,
    variants: options?.variants,
    addons: options?.addons
  };
}

function halfFull(halfPrice: number, fullPrice: number): ProductVariant[] {
  return [
    { id: 'v-half', name: 'Half', priceDelta: 0 },
    { id: 'v-full', name: 'Full', priceDelta: fullPrice - halfPrice }
  ];
}

function pcs6_12(price6: number, price12: number): ProductVariant[] {
  return [
    { id: 'v-6pc', name: '6 pc', priceDelta: 0 },
    { id: 'v-12pc', name: '12 pc', priceDelta: price12 - price6 }
  ];
}

function pcs4_8(price4: number, price8: number): ProductVariant[] {
  return [
    { id: 'v-4pc', name: '4 pc', priceDelta: 0 },
    { id: 'v-8pc', name: '8 pc', priceDelta: price8 - price4 }
  ];
}

export const DEFAULT_PRODUCTS: Product[] = [
  // ==================== STICK WAFFLES ====================
  makeItem('prod-sw-1', 'Delight Stick Waffle', 'cat-stick-waffles', 60, { addons: SWEET_ADDONS }),
  makeItem('prod-sw-2', 'Milk Stick Waffle', 'cat-stick-waffles', 70, { addons: SWEET_ADDONS }),
  makeItem('prod-sw-3', 'Dark Stick Waffle', 'cat-stick-waffles', 80, { addons: SWEET_ADDONS }),
  makeItem('prod-sw-4', 'Oreo Stick Waffle', 'cat-stick-waffles', 80, { addons: SWEET_ADDONS }),
  makeItem('prod-sw-5', 'Kitkat Stick Waffle', 'cat-stick-waffles', 90, { addons: SWEET_ADDONS }),
  makeItem('prod-sw-6', 'Red Velvet Stick Waffle', 'cat-stick-waffles', 90, { addons: SWEET_ADDONS }),
  makeItem('prod-sw-7', 'Nutrela Stick Waffle', 'cat-stick-waffles', 100, { addons: SWEET_ADDONS }),
  makeItem('prod-sw-8', 'Biscoff Stick Waffle', 'cat-stick-waffles', 120, { addons: SWEET_ADDONS }),

  // ==================== WAFFLE (Classic Waffles Sub-Category) ====================
  makeItem('prod-waf-1', 'Delight Waffle', 'cat-classic-waffles', 100, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-2', 'Milk Waffle', 'cat-classic-waffles', 110, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-3', 'Dark Waffle', 'cat-classic-waffles', 120, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-4', 'Oreo Waffle', 'cat-classic-waffles', 130, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-5', 'Kitkat Waffle', 'cat-classic-waffles', 140, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-6', 'Red Velvet Waffle', 'cat-classic-waffles', 150, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-7', 'Triple Chocolate Waffle', 'cat-classic-waffles', 160, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-8', 'Nutrela Waffle', 'cat-classic-waffles', 160, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-9', 'Icecream Waffle', 'cat-classic-waffles', 180, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-10', 'Biscoff Waffle', 'cat-classic-waffles', 200, { addons: SWEET_ADDONS }),
  makeItem('prod-waf-11', 'Kunafa Waffle', 'cat-classic-waffles', 250, { addons: SWEET_ADDONS }),

  // ==================== WAFFLE CAKE ====================
  makeItem('prod-wc-1', 'Delight Waffle Cake', 'cat-waffle-cakes', 300, { addons: SWEET_ADDONS, stockQty: 20 }),
  makeItem('prod-wc-2', 'Chocolate Waffle Cake', 'cat-waffle-cakes', 350, { addons: SWEET_ADDONS, stockQty: 20 }),
  makeItem('prod-wc-3', 'Red Velvet Waffle Cake', 'cat-waffle-cakes', 350, { addons: SWEET_ADDONS, stockQty: 20 }),

  // ==================== CHOCOLATE BOWL (HALF / FULL) ====================
  makeItem('prod-cb-1', 'Delight Chocolate Bowl', 'cat-chocolate-bowls', 60, {
    variants: halfFull(60, 100),
    addons: SWEET_ADDONS,
    description: 'Half ₹60 / Full ₹100'
  }),
  makeItem('prod-cb-2', 'Milk Chocolate Bowl', 'cat-chocolate-bowls', 70, {
    variants: halfFull(70, 120),
    addons: SWEET_ADDONS,
    description: 'Half ₹70 / Full ₹120'
  }),
  makeItem('prod-cb-3', 'Dark Chocolate Bowl', 'cat-chocolate-bowls', 70, {
    variants: halfFull(70, 120),
    addons: SWEET_ADDONS,
    description: 'Half ₹70 / Full ₹120'
  }),
  makeItem('prod-cb-4', 'Double Chocolate Bowl', 'cat-chocolate-bowls', 80, {
    variants: halfFull(80, 130),
    addons: SWEET_ADDONS,
    description: 'Half ₹80 / Full ₹130'
  }),
  makeItem('prod-cb-5', 'Oreo Chocolate Bowl', 'cat-chocolate-bowls', 80, {
    variants: halfFull(80, 130),
    addons: SWEET_ADDONS,
    description: 'Half ₹80 / Full ₹130'
  }),
  makeItem('prod-cb-6', 'Kitkat Chocolate Bowl', 'cat-chocolate-bowls', 90, {
    variants: halfFull(90, 150),
    addons: SWEET_ADDONS,
    description: 'Half ₹90 / Full ₹150'
  }),
  makeItem('prod-cb-7', 'Triple Chocolate Bowl', 'cat-chocolate-bowls', 100, {
    variants: halfFull(100, 160),
    addons: SWEET_ADDONS,
    description: 'Half ₹100 / Full ₹160'
  }),
  makeItem('prod-cb-8', 'Nutrela Chocolate Bowl', 'cat-chocolate-bowls', 110, {
    variants: halfFull(110, 190),
    addons: SWEET_ADDONS,
    description: 'Half ₹110 / Full ₹190'
  }),
  makeItem('prod-cb-9', 'Biscoff Chocolate Bowl', 'cat-chocolate-bowls', 150, {
    variants: halfFull(150, 250),
    addons: SWEET_ADDONS,
    description: 'Half ₹150 / Full ₹250'
  }),
  makeItem('prod-cb-10', 'Mango Chocolate Bowl', 'cat-chocolate-bowls', 150, {
    variants: halfFull(150, 250),
    addons: SWEET_ADDONS,
    description: 'Half ₹150 / Full ₹250'
  }),
  makeItem('prod-cb-11', 'Strawberry Chocolate Bowl', 'cat-chocolate-bowls', 150, {
    variants: halfFull(150, 250),
    addons: SWEET_ADDONS,
    description: 'Half ₹150 / Full ₹250'
  }),
  makeItem('prod-cb-12', 'Blueberry Chocolate Bowl', 'cat-chocolate-bowls', 150, {
    variants: halfFull(150, 250),
    addons: SWEET_ADDONS,
    description: 'Half ₹150 / Full ₹250'
  }),
  makeItem('prod-cb-13', 'Kunafa Chocolate Bowl', 'cat-chocolate-bowls', 200, {
    variants: halfFull(200, 390),
    addons: SWEET_ADDONS,
    description: 'Half ₹200 / Full ₹390'
  }),

  // ==================== PANCAKE (6pc / 12pc) ====================
  makeItem('prod-pan-1', 'Delight Pancake', 'cat-pancakes', 60, {
    variants: pcs6_12(60, 100),
    addons: SWEET_ADDONS,
    description: '6 pc ₹60 / 12 pc ₹100'
  }),
  makeItem('prod-pan-2', 'Chocolate Pancake', 'cat-pancakes', 70, {
    variants: pcs6_12(70, 120),
    addons: SWEET_ADDONS,
    description: '6 pc ₹70 / 12 pc ₹120'
  }),
  makeItem('prod-pan-3', 'Oreo Pancake', 'cat-pancakes', 80, {
    variants: pcs6_12(80, 130),
    addons: SWEET_ADDONS,
    description: '6 pc ₹80 / 12 pc ₹130'
  }),
  makeItem('prod-pan-4', 'Kitkat Pancake', 'cat-pancakes', 90, {
    variants: pcs6_12(90, 140),
    addons: SWEET_ADDONS,
    description: '6 pc ₹90 / 12 pc ₹140'
  }),
  makeItem('prod-pan-5', 'Red Velvet Pancake', 'cat-pancakes', 90, {
    variants: pcs6_12(90, 140),
    addons: SWEET_ADDONS,
    description: '6 pc ₹90 / 12 pc ₹140'
  }),
  makeItem('prod-pan-6', 'Nutrela Pancake', 'cat-pancakes', 100, {
    variants: pcs6_12(100, 150),
    addons: SWEET_ADDONS,
    description: '6 pc ₹100 / 12 pc ₹150'
  }),
  makeItem('prod-pan-7', 'Biscoff Pancake', 'cat-pancakes', 100, {
    variants: pcs6_12(100, 170),
    addons: SWEET_ADDONS,
    description: '6 pc ₹100 / 12 pc ₹170'
  }),
  makeItem('prod-pan-8', 'Brownie Triple Chocolate Pancake', 'cat-pancakes', 100, {
    variants: pcs6_12(100, 170),
    addons: SWEET_ADDONS,
    description: '6 pc ₹100 / 12 pc ₹170'
  }),

  // ==================== SPECIAL ====================
  makeItem('prod-spc-1', 'Chocolava Cake', 'cat-special', 100, { addons: SWEET_ADDONS }),
  makeItem('prod-spc-2', 'Strawberry Chocolate Tub', 'cat-special', 180, { addons: SWEET_ADDONS }),
  makeItem('prod-spc-3', 'Mango Chocolate Tub', 'cat-special', 180, { addons: SWEET_ADDONS }),

  // ==================== DORACAKE ====================
  makeItem('prod-dor-1', 'Delight Doracake', 'cat-doracake', 100, { addons: SWEET_ADDONS }),
  makeItem('prod-dor-2', 'Oreo Doracake', 'cat-doracake', 120, { addons: SWEET_ADDONS }),
  makeItem('prod-dor-3', 'Kitkat Doracake', 'cat-doracake', 130, { addons: SWEET_ADDONS }),
  makeItem('prod-dor-4', 'Nutrela Doracake', 'cat-doracake', 160, { addons: SWEET_ADDONS }),
  makeItem('prod-dor-5', 'Biscoff Doracake', 'cat-doracake', 200, { addons: SWEET_ADDONS }),
  makeItem('prod-dor-6', 'Brownie Triple Chocolate Doracake', 'cat-doracake', 200, { addons: SWEET_ADDONS }),

  // ==================== SHAKES ====================
  makeItem('prod-shk-1', 'Cold Coffee', 'cat-shakes', 50, { addons: SWEET_ADDONS }),
  makeItem('prod-shk-10', 'Hot Chocolate', 'cat-shakes', 60, { addons: SWEET_ADDONS }),
  makeItem('prod-shk-2', 'Chocolate Shake', 'cat-shakes', 60, { addons: SWEET_ADDONS }),
  makeItem('prod-shk-3', 'Oreo Shake', 'cat-shakes', 70, { addons: SWEET_ADDONS }),
  makeItem('prod-shk-4', 'Kitkat Shake', 'cat-shakes', 80, { addons: SWEET_ADDONS }),
  makeItem('prod-shk-5', 'Brownie Shake', 'cat-shakes', 90, { addons: SWEET_ADDONS }),
  makeItem('prod-shk-6', 'Banana Shake', 'cat-shakes', 90, { addons: SWEET_ADDONS }),
  makeItem('prod-shk-7', 'Strawberry Shake', 'cat-shakes', 120, { addons: SWEET_ADDONS }),
  makeItem('prod-shk-8', 'Mango Shake', 'cat-shakes', 120, { addons: SWEET_ADDONS }),

  // ==================== PIZZA ====================
  makeItem('prod-piz-1', 'Delight Pizza', 'cat-pizza', 100, { addons: SAVORY_ADDONS }),
  makeItem('prod-piz-2', 'Corn Pizza', 'cat-pizza', 120, { addons: SAVORY_ADDONS }),
  makeItem('prod-piz-3', 'Paneer Pizza', 'cat-pizza', 130, { addons: SAVORY_ADDONS }),
  makeItem('prod-piz-4', 'Cheese Pizza', 'cat-pizza', 150, { addons: SAVORY_ADDONS }),
  makeItem('prod-piz-5', 'Veggies Loaded Pizza', 'cat-pizza', 160, { addons: SAVORY_ADDONS }),
  makeItem('prod-piz-6', 'Veg Tandoori Pizza', 'cat-pizza', 200, { addons: SAVORY_ADDONS }),
  makeItem('prod-piz-7', 'Paneer Tandoori Pizza', 'cat-pizza', 250, { addons: SAVORY_ADDONS }),
  makeItem('prod-piz-8', 'Delux Pizza', 'cat-pizza', 300, { addons: SAVORY_ADDONS }),

  // ==================== BURGER ====================
  makeItem('prod-brg-1', 'Aloo Tikki Burger', 'cat-burgers', 60, { addons: SAVORY_ADDONS }),
  makeItem('prod-brg-2', 'Cheese Burger', 'cat-burgers', 70, { addons: SAVORY_ADDONS }),
  makeItem('prod-brg-3', 'Tandoori Burger', 'cat-burgers', 90, { addons: SAVORY_ADDONS }),
  makeItem('prod-brg-4', 'Paneer Burger', 'cat-burgers', 100, { addons: SAVORY_ADDONS }),
  makeItem('prod-brg-5', 'Cheese Paneer Burger', 'cat-burgers', 120, { addons: SAVORY_ADDONS }),
  makeItem('prod-brg-6', 'Tandoori Paneer Burger', 'cat-burgers', 140, { addons: SAVORY_ADDONS }),
  makeItem('prod-brg-7', 'Chicken Burger', 'cat-burgers', 100, { addons: SAVORY_ADDONS }),
  makeItem('prod-brg-8', 'Cheese Chicken Burger', 'cat-burgers', 120, { addons: SAVORY_ADDONS }),
  makeItem('prod-brg-9', 'Tandoori Chicken Burger', 'cat-burgers', 140, { addons: SAVORY_ADDONS }),

  // ==================== FRENCH FRIES ====================
  makeItem('prod-fry-1', 'French Fries', 'cat-fries', 50, { addons: SAVORY_ADDONS }),
  makeItem('prod-fry-2', 'Periperi French Fries', 'cat-fries', 60, { addons: SAVORY_ADDONS }),
  makeItem('prod-fry-3', 'Cheesy French Fries', 'cat-fries', 100, { addons: SAVORY_ADDONS }),

  // ==================== MOMOS (Veg / Paneer / Chicken Sub-Categories, 4pc / 8pc) ====================
  makeItem('prod-mom-1', 'Veg Momos', 'cat-momos-veg', 40, {
    variants: pcs4_8(40, 70),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹40 / 8 pc ₹70'
  }),
  makeItem('prod-mom-2', 'Veg Fried Momos', 'cat-momos-veg', 50, {
    variants: pcs4_8(50, 80),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹50 / 8 pc ₹80'
  }),
  makeItem('prod-mom-3', 'Veg Periperi Momos', 'cat-momos-veg', 60, {
    variants: pcs4_8(60, 100),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹60 / 8 pc ₹100'
  }),
  makeItem('prod-mom-4', 'Veg Kurkure Momos', 'cat-momos-veg', 60, {
    variants: pcs4_8(60, 100),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹60 / 8 pc ₹100'
  }),
  makeItem('prod-mom-5', 'Veg Tandoori Momos', 'cat-momos-veg', 80, {
    variants: pcs4_8(80, 150),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹80 / 8 pc ₹150'
  }),
  makeItem('prod-mom-6', 'Veg Chilly Momos', 'cat-momos-veg', 80, {
    variants: pcs4_8(80, 150),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹80 / 8 pc ₹150'
  }),
  makeItem('prod-mom-7', 'Paneer Momos', 'cat-momos-paneer', 60, {
    variants: pcs4_8(60, 100),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹60 / 8 pc ₹100'
  }),
  makeItem('prod-mom-8', 'Paneer Fried Momos', 'cat-momos-paneer', 70, {
    variants: pcs4_8(70, 120),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹70 / 8 pc ₹120'
  }),
  makeItem('prod-mom-9', 'Paneer Periperi Momos', 'cat-momos-paneer', 80, {
    variants: pcs4_8(80, 130),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹80 / 8 pc ₹130'
  }),
  makeItem('prod-mom-10', 'Paneer Kurkure Momos', 'cat-momos-paneer', 80, {
    variants: pcs4_8(80, 130),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹80 / 8 pc ₹130'
  }),
  makeItem('prod-mom-11', 'Paneer Tandoori Momos', 'cat-momos-paneer', 100, {
    variants: pcs4_8(100, 180),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹100 / 8 pc ₹180'
  }),
  makeItem('prod-mom-12', 'Paneer Chilly Momos', 'cat-momos-paneer', 100, {
    variants: pcs4_8(100, 180),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹100 / 8 pc ₹180'
  }),
  makeItem('prod-mom-13', 'Chicken Momos', 'cat-momos-chicken', 60, {
    variants: pcs4_8(60, 100),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹60 / 8 pc ₹100'
  }),
  makeItem('prod-mom-14', 'Chicken Fried Momos', 'cat-momos-chicken', 70, {
    variants: pcs4_8(70, 120),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹70 / 8 pc ₹120'
  }),
  makeItem('prod-mom-15', 'Chicken Periperi Momos', 'cat-momos-chicken', 80, {
    variants: pcs4_8(80, 130),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹80 / 8 pc ₹130'
  }),
  makeItem('prod-mom-16', 'Chicken Kurkure Momos', 'cat-momos-chicken', 80, {
    variants: pcs4_8(80, 130),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹80 / 8 pc ₹130'
  }),
  makeItem('prod-mom-17', 'Chicken Tandoori Momos', 'cat-momos-chicken', 100, {
    variants: pcs4_8(100, 180),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹100 / 8 pc ₹180'
  }),
  makeItem('prod-mom-18', 'Chicken Chilly Momos', 'cat-momos-chicken', 100, {
    variants: pcs4_8(100, 180),
    addons: SAVORY_ADDONS,
    description: '4 pc ₹100 / 8 pc ₹180'
  }),

  // ==================== MOMOS PLATTER (10 pcs) ====================
  makeItem('prod-mp-1', 'Veg Momos Platter', 'cat-momos-platter', 160, {
    addons: SAVORY_ADDONS,
    description: '10 pcs (2 Steamed, 2 Fried, 2 Peri Peri, 2 Chilly, 2 Tandoori)'
  }),
  makeItem('prod-mp-2', 'Paneer Momos Platter', 'cat-momos-platter', 200, {
    addons: SAVORY_ADDONS,
    description: '10 pcs (2 Steamed, 2 Fried, 2 Peri Peri, 2 Chilly, 2 Tandoori)'
  }),
  makeItem('prod-mp-3', 'Chicken Momos Platter', 'cat-momos-platter', 200, {
    addons: SAVORY_ADDONS,
    description: '10 pcs (2 Steamed, 2 Fried, 2 Peri Peri, 2 Chilly, 2 Tandoori)'
  }),

  // ==================== SPRING ROLL & CHEESE BALL ====================
  makeItem('prod-srcb-1', 'Veg Spring Roll', 'cat-spring-roll-cheese-ball', 80, { addons: SAVORY_ADDONS }),
  makeItem('prod-srcb-2', 'Veg Periperi Spring Roll', 'cat-spring-roll-cheese-ball', 90, { addons: SAVORY_ADDONS }),
  makeItem('prod-srcb-3', 'Veg Kurkure Spring Roll', 'cat-spring-roll-cheese-ball', 120, { addons: SAVORY_ADDONS }),
  makeItem('prod-srcb-4', 'Cheese Ball', 'cat-spring-roll-cheese-ball', 100, { addons: SAVORY_ADDONS }),
  makeItem('prod-srcb-5', 'Cheese Periperi Ball', 'cat-spring-roll-cheese-ball', 110, { addons: SAVORY_ADDONS }),

  // ==================== MOCKTAIL ====================
  makeItem('prod-mck-1', 'Mint Mocktail', 'cat-mocktails', 60),
  makeItem('prod-mck-2', 'Guava Mocktail', 'cat-mocktails', 60),
  makeItem('prod-mck-3', 'Lemon Mocktail', 'cat-mocktails', 60),
  makeItem('prod-mck-4', 'Orange Mocktail', 'cat-mocktails', 60),
  makeItem('prod-mck-5', 'Lychee Mocktail', 'cat-mocktails', 60),

  // ==================== BEVERAGES (MRP) ====================
  makeItem('prod-bev-1', 'Water Bottle', 'cat-beverages', 20, {
    description: 'MRP',
    stockQty: 100,
    variants: [
      { id: 'v-500ml', name: '500ml (MRP ₹10)', priceDelta: -10 },
      { id: 'v-1l', name: '1 Litre (MRP ₹20)', priceDelta: 0 }
    ]
  }),
  makeItem('prod-bev-2', 'Cold Drinks', 'cat-beverages', 20, {
    description: 'MRP',
    stockQty: 100,
    variants: [
      { id: 'v-250', name: 'Small (MRP ₹20)', priceDelta: 0 },
      { id: 'v-500', name: 'Medium (MRP ₹40)', priceDelta: 20 },
      { id: 'v-750', name: 'Large (MRP ₹45)', priceDelta: 25 }
    ]
  }),

  // ==================== ADD ONS (Sweet & Savory Sub-Categories) ====================
  makeItem('prod-add-1', 'Sprinkles', 'cat-addons-sweet', 10, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-2', 'Chocolate Sticks', 'cat-addons-sweet', 10, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-3', 'Chocolate Nuts', 'cat-addons-sweet', 20, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-4', 'Oreo (Add-on)', 'cat-addons-sweet', 20, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-5', 'Kitkat (Add-on)', 'cat-addons-sweet', 20, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-6', 'Chocolate Base', 'cat-addons-sweet', 20, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-7', 'Icecream', 'cat-addons-sweet', 30, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-8', 'Extra Chocolate', 'cat-addons-sweet', 30, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-9', 'Chocolate Balls', 'cat-addons-sweet', 30, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-10', 'Brownie', 'cat-addons-sweet', 30, { description: 'Sweet Add-on', stockQty: 100 }),
  makeItem('prod-add-11', 'Cheese', 'cat-addons-savory', 30, { description: 'Savory Add-on', stockQty: 100 }),
  makeItem('prod-add-12', 'Cheese Slice', 'cat-addons-savory', 20, { description: 'Savory Add-on', stockQty: 100 }),
  makeItem('prod-add-13', 'Extra Toppings', 'cat-addons-savory', 20, { description: 'Savory Add-on', stockQty: 100 }),
  makeItem('prod-add-14', 'Mayonnaise Dip', 'cat-addons-savory', 20, { description: 'Savory Add-on', stockQty: 100 }),
  makeItem('prod-add-15', 'Periperi', 'cat-addons-savory', 20, { description: 'Savory Add-on', stockQty: 100 })
];

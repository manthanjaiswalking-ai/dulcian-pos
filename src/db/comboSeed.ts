/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Combo, ComboOptionItem } from '../types';

export const LEGACY_STARTER_COMBO_ID = 'combo-dulcian-custom';

function buildFriesOptions(prefix: string): ComboOptionItem[] {
  return [
    {
      id: `${prefix}-fry-1`,
      productId: 'prod-fry-1',
      productName: 'French Fries',
      extraCharge: 0,
      isAvailable: true
    },
    {
      id: `${prefix}-fry-2`,
      productId: 'prod-fry-2',
      productName: 'Periperi French Fries',
      extraCharge: 10,
      isAvailable: true
    },
    {
      id: `${prefix}-fry-3`,
      productId: 'prod-fry-3',
      productName: 'Cheesy French Fries',
      extraCharge: 50,
      isAvailable: true
    }
  ];
}

function buildDrinkMocktailShakeOptions(prefix: string): ComboOptionItem[] {
  return [
    {
      id: `${prefix}-drk-1`,
      productId: 'prod-bev-2',
      productName: 'Cold Drinks',
      extraCharge: 0,
      isAvailable: true
    },
    {
      id: `${prefix}-mck-1`,
      productId: 'prod-mck-1',
      productName: 'Mint Mocktail',
      extraCharge: 40,
      isAvailable: true
    },
    {
      id: `${prefix}-mck-2`,
      productId: 'prod-mck-2',
      productName: 'Guava Mocktail',
      extraCharge: 40,
      isAvailable: true
    },
    {
      id: `${prefix}-mck-3`,
      productId: 'prod-mck-3',
      productName: 'Lemon Mocktail',
      extraCharge: 40,
      isAvailable: true
    },
    {
      id: `${prefix}-mck-4`,
      productId: 'prod-mck-4',
      productName: 'Orange Mocktail',
      extraCharge: 40,
      isAvailable: true
    },
    {
      id: `${prefix}-mck-5`,
      productId: 'prod-mck-5',
      productName: 'Lychee Mocktail',
      extraCharge: 40,
      isAvailable: true
    },
    {
      id: `${prefix}-shk-2`,
      productId: 'prod-shk-2',
      productName: 'Chocolate Shake',
      extraCharge: 40,
      isAvailable: true
    },
    {
      id: `${prefix}-shk-3`,
      productId: 'prod-shk-3',
      productName: 'Oreo Shake',
      extraCharge: 50,
      isAvailable: true
    },
    {
      id: `${prefix}-shk-4`,
      productId: 'prod-shk-4',
      productName: 'Kitkat Shake',
      extraCharge: 60,
      isAvailable: true
    },
    {
      id: `${prefix}-shk-5`,
      productId: 'prod-shk-5',
      productName: 'Brownie Shake',
      extraCharge: 70,
      isAvailable: true
    },
    {
      id: `${prefix}-shk-6`,
      productId: 'prod-shk-6',
      productName: 'Banana Shake',
      extraCharge: 70,
      isAvailable: true
    },
    {
      id: `${prefix}-shk-7`,
      productId: 'prod-shk-7',
      productName: 'Strawberry Shake',
      extraCharge: 100,
      isAvailable: true
    },
    {
      id: `${prefix}-shk-8`,
      productId: 'prod-shk-8',
      productName: 'Mango Shake',
      extraCharge: 100,
      isAvailable: true
    }
  ];
}

export const DEFAULT_COMBOS: Combo[] = [
  {
    id: 'combo-burger-meal',
    name: 'BURGER COMBO',
    description:
      'Choose any Burger, French Fries variety, and a Cold Drink, Mocktail, or Shake from the menu.',
    basePrice: 119,
    isActive: true,
    groups: [
      {
        id: 'cg-bc-burger',
        title: 'Choose 1 Burger',
        minSelect: 1,
        maxSelect: 1,
        allowSubstitution: true,
        items: [
          {
            id: 'coi-bc-brg-1',
            productId: 'prod-brg-1',
            productName: 'Aloo Tikki Burger',
            extraCharge: 0,
            isAvailable: true
          },
          {
            id: 'coi-bc-brg-2',
            productId: 'prod-brg-2',
            productName: 'Cheese Burger',
            extraCharge: 10,
            isAvailable: true
          },
          {
            id: 'coi-bc-brg-3',
            productId: 'prod-brg-3',
            productName: 'Tandoori Burger',
            extraCharge: 30,
            isAvailable: true
          },
          {
            id: 'coi-bc-brg-4',
            productId: 'prod-brg-4',
            productName: 'Paneer Burger',
            extraCharge: 40,
            isAvailable: true
          },
          {
            id: 'coi-bc-brg-5',
            productId: 'prod-brg-5',
            productName: 'Cheese Paneer Burger',
            extraCharge: 60,
            isAvailable: true
          },
          {
            id: 'coi-bc-brg-6',
            productId: 'prod-brg-6',
            productName: 'Tandoori Paneer Burger',
            extraCharge: 80,
            isAvailable: true
          },
          {
            id: 'coi-bc-brg-7',
            productId: 'prod-brg-7',
            productName: 'Chicken Burger',
            extraCharge: 40,
            isAvailable: true
          },
          {
            id: 'coi-bc-brg-8',
            productId: 'prod-brg-8',
            productName: 'Cheese Chicken Burger',
            extraCharge: 60,
            isAvailable: true
          },
          {
            id: 'coi-bc-brg-9',
            productId: 'prod-brg-9',
            productName: 'Tandoori Chicken Burger',
            extraCharge: 80,
            isAvailable: true
          }
        ]
      },
      {
        id: 'cg-bc-fries',
        title: 'Choose 1 French Fries',
        minSelect: 1,
        maxSelect: 1,
        allowSubstitution: true,
        items: buildFriesOptions('coi-bc')
      },
      {
        id: 'cg-bc-drink',
        title: 'Choose 1 Cold Drink / Mocktail / Shake',
        minSelect: 1,
        maxSelect: 1,
        allowSubstitution: true,
        items: buildDrinkMocktailShakeOptions('coi-bc')
      }
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'combo-pizza-meal',
    name: 'PIZZA COMBO',
    description:
      'Choose any Pizza, French Fries variety, and a Cold Drink, Mocktail, or Shake from the menu.',
    basePrice: 159,
    isActive: true,
    groups: [
      {
        id: 'cg-pc-pizza',
        title: 'Choose 1 Pizza',
        minSelect: 1,
        maxSelect: 1,
        allowSubstitution: true,
        items: [
          {
            id: 'coi-pc-piz-1',
            productId: 'prod-piz-1',
            productName: 'Delight Pizza',
            extraCharge: 0,
            isAvailable: true
          },
          {
            id: 'coi-pc-piz-2',
            productId: 'prod-piz-2',
            productName: 'Corn Pizza',
            extraCharge: 20,
            isAvailable: true
          },
          {
            id: 'coi-pc-piz-3',
            productId: 'prod-piz-3',
            productName: 'Paneer Pizza',
            extraCharge: 30,
            isAvailable: true
          },
          {
            id: 'coi-pc-piz-4',
            productId: 'prod-piz-4',
            productName: 'Cheese Pizza',
            extraCharge: 50,
            isAvailable: true
          },
          {
            id: 'coi-pc-piz-5',
            productId: 'prod-piz-5',
            productName: 'Veggies Loaded Pizza',
            extraCharge: 60,
            isAvailable: true
          },
          {
            id: 'coi-pc-piz-6',
            productId: 'prod-piz-6',
            productName: 'Veg Tandoori Pizza',
            extraCharge: 100,
            isAvailable: true
          },
          {
            id: 'coi-pc-piz-7',
            productId: 'prod-piz-7',
            productName: 'Paneer Tandoori Pizza',
            extraCharge: 150,
            isAvailable: true
          },
          {
            id: 'coi-pc-piz-8',
            productId: 'prod-piz-8',
            productName: 'Delux Pizza',
            extraCharge: 200,
            isAvailable: true
          }
        ]
      },
      {
        id: 'cg-pc-fries',
        title: 'Choose 1 French Fries',
        minSelect: 1,
        maxSelect: 1,
        allowSubstitution: true,
        items: buildFriesOptions('coi-pc')
      },
      {
        id: 'cg-pc-drink',
        title: 'Choose 1 Cold Drink / Mocktail / Shake',
        minSelect: 1,
        maxSelect: 1,
        allowSubstitution: true,
        items: buildDrinkMocktailShakeOptions('coi-pc')
      }
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

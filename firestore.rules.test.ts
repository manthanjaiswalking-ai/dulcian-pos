/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Phase 0/5 Security Test Specification for DULCIAN POS Firestore Rules.
 * Verifies that all 12 "Dirty Dozen" adversarial payloads are rejected.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: { uid: string; email?: string; email_verified?: boolean } | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Store Read',
    actor: null,
    operation: 'get',
    path: '/stores/owner-uid-1',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 2,
    name: 'Unverified Email Write',
    actor: { uid: 'owner-uid-1', email: 'owner@example.com', email_verified: false },
    operation: 'create',
    path: '/stores/owner-uid-1',
    payload: {
      ownerId: 'owner-uid-1',
      ownerEmail: 'owner@example.com',
      businessName: 'DULCIAN',
      settings: {}
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 3,
    name: 'Cross-Tenant PII Theft (Customer Read)',
    actor: { uid: 'attacker-uid-2', email: 'attacker@example.com', email_verified: true },
    operation: 'get',
    path: '/stores/owner-uid-1/customers/cust-1',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 4,
    name: 'Cross-Tenant List Scraping (Invoices)',
    actor: { uid: 'attacker-uid-2', email: 'attacker@example.com', email_verified: true },
    operation: 'list',
    path: '/stores/owner-uid-1/invoices',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 5,
    name: 'Owner Identity Spoofing on Product Create',
    actor: { uid: 'attacker-uid-2', email: 'attacker@example.com', email_verified: true },
    operation: 'create',
    path: '/stores/attacker-uid-2/products/prod-spoof',
    payload: {
      id: 'prod-spoof',
      ownerId: 'owner-uid-1',
      name: 'Spoof Waffle',
      categoryId: 'cat-waffles',
      price: 100,
      costPrice: 40,
      gstRate: 5,
      trackStock: true,
      stockQty: 10,
      minStockAlert: 5,
      isAvailable: true
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 6,
    name: 'Shadow Field Injection (Ghost Field isAdmin)',
    actor: { uid: 'owner-uid-1', email: 'owner@example.com', email_verified: true },
    operation: 'create',
    path: '/stores/owner-uid-1/products/prod-ghost',
    payload: {
      id: 'prod-ghost',
      ownerId: 'owner-uid-1',
      name: 'Ghost Waffle',
      categoryId: 'cat-waffles',
      price: 100,
      costPrice: 40,
      gstRate: 5,
      trackStock: true,
      stockQty: 10,
      minStockAlert: 5,
      isAvailable: true,
      isAdmin: true
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 7,
    name: 'Resource Poisoning via Oversized / Invalid Document ID',
    actor: { uid: 'owner-uid-1', email: 'owner@example.com', email_verified: true },
    operation: 'create',
    path: `/stores/owner-uid-1/categories/${'a'.repeat(200)}`,
    payload: {
      id: 'a'.repeat(200),
      ownerId: 'owner-uid-1',
      name: 'Bad Category',
      sortOrder: 1
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 8,
    name: 'Denial-of-Wallet Oversized String Field',
    actor: { uid: 'owner-uid-1', email: 'owner@example.com', email_verified: true },
    operation: 'create',
    path: '/stores/owner-uid-1/products/prod-huge',
    payload: {
      id: 'prod-huge',
      ownerId: 'owner-uid-1',
      name: 'W'.repeat(500),
      categoryId: 'cat-waffles',
      price: 100,
      costPrice: 40,
      gstRate: 5,
      trackStock: true,
      stockQty: 10,
      minStockAlert: 5,
      isAvailable: true
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery on Create',
    actor: { uid: 'owner-uid-1', email: 'owner@example.com', email_verified: true },
    operation: 'create',
    path: '/stores/owner-uid-1/categories/cat-forged',
    payload: {
      id: 'cat-forged',
      ownerId: 'owner-uid-1',
      name: 'Forged Time',
      sortOrder: 99,
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 10,
    name: 'Immutable ownerId Tampering on Update',
    actor: { uid: 'owner-uid-1', email: 'owner@example.com', email_verified: true },
    operation: 'update',
    path: '/stores/owner-uid-1/products/prod-1',
    payload: {
      ownerId: 'attacker-uid-2'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 11,
    name: 'Terminal State Violation on Paid Invoice',
    actor: { uid: 'owner-uid-1', email: 'owner@example.com', email_verified: true },
    operation: 'update',
    path: '/stores/owner-uid-1/invoices/inv-paid-1',
    payload: {
      grandTotal: 1
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 12,
    name: 'Invalid Empty / Non-Map Invoice Items Array',
    actor: { uid: 'owner-uid-1', email: 'owner@example.com', email_verified: true },
    operation: 'create',
    path: '/stores/owner-uid-1/invoices/inv-bad-items',
    payload: {
      id: 'inv-bad-items',
      ownerId: 'owner-uid-1',
      invoiceNumber: 'DUL-9999',
      date: '2026-12-12T00:00:00.000Z',
      items: ['not-a-map'],
      subtotal: 100,
      discountType: 'flat',
      discountValue: 0,
      totalDiscount: 0,
      taxDetails: { cgst: 2.5, sgst: 2.5, totalTax: 5 },
      grandTotal: 100,
      roundOff: 0,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      amountReceived: 100,
      changeDue: 0,
      costTotal: 40,
      profit: 60
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 13,
    name: 'Shadow Field Injection on Combo Create',
    actor: { uid: 'owner-uid-1', email: 'owner@example.com', email_verified: true },
    operation: 'create',
    path: '/stores/owner-uid-1/combos/combo-ghost',
    payload: {
      id: 'combo-ghost',
      ownerId: 'owner-uid-1',
      name: 'Ghost Combo',
      basePrice: 129,
      isActive: true,
      groups: [],
      extraAdminFlag: true
    },
    expected: 'PERMISSION_DENIED'
  }
];

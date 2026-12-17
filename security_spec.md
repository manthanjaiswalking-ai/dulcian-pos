# DULCIAN POS Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Store Ownership Gate**: Every POS record lives inside `/stores/{storeId}` (where `storeId == request.auth.uid`) and must carry `ownerId == request.auth.uid`.
2. **Master Gate Relational Sync**: No subcollection document (`categories`, `products`, `combos`, `invoices`, `customers`, `customer_transactions`, `expenses`, `suppliers`, `purchases`, `stock_adjustments`) may be read or written unless the parent `/stores/{storeId}` document exists and its `ownerId == request.auth.uid`.
3. **Verified Identity Only**: Every read and write requires an authenticated user with `request.auth.token.email_verified == true`.
4. **PII Isolation**: Customer phone/email/address, supplier contacts, and invoice customer details are strictly private to the verified store owner (`storeId == request.auth.uid && resource.data.ownerId == request.auth.uid`). No cross-user reads or blanket `isSignedIn()` reads exist.
5. **Immutable Audit & Ownership Fields**: `ownerId`, `id`, and `createdAt` can never be changed on update. Timestamps `createdAt` and `updatedAt` must equal `request.time`.
6. **Terminal State Locking**: Paid invoices (`paymentStatus == 'paid'`) and paid purchase orders (`paymentStatus == 'paid'`) are immutable once settled; only `'pending'` invoices/purchases can transition to `'paid'`.
7. **Strict Schema & Array Bounds**: Every entity enforces `hasAll` + `hasOnly` keys, string `.size()` limits, regex ID validation (`^[a-zA-Z0-9_\-]+$`), and bounded arrays (`items.size() <= 100`, `variants.size() <= 20`, `addons.size() <= 50`, `variations.size() <= 20`, `groups.size() <= 30`).

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Store Read**: Unauthenticated client attempts `get(/stores/uid-owner)`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/stores/uid-owner`. Expected: `PERMISSION_DENIED`.
3. **Cross-Tenant PII Theft**: Authenticated verified user `uid-attacker` attempts `get(/stores/uid-owner/customers/cust-1)`. Expected: `PERMISSION_DENIED`.
4. **Cross-Tenant List Scraping**: Authenticated verified user `uid-attacker` attempts `list(/stores/uid-owner/invoices)`. Expected: `PERMISSION_DENIED`.
5. **Owner Identity Spoofing**: `uid-attacker` attempts to create `/stores/uid-attacker/products/prod-1` with `ownerId: "uid-owner"`. Expected: `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Owner attempts to create `/stores/uid-owner/products/prod-1` with extra ghost field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
7. **Resource Poisoning via Oversized ID**: Owner attempts to create `/stores/uid-owner/categories/<200-char-id>` or invalid characters (`../hack`). Expected: `PERMISSION_DENIED`.
8. **Denial-of-Wallet Oversized String**: Owner attempts to create a product with a 5,000-char `name` or 50,000-char `description`. Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Owner attempts to create an invoice with backdated `createdAt` != `request.time`. Expected: `PERMISSION_DENIED`.
10. **Immutable Owner/CreatedAt Tampering**: Owner attempts to update a product changing `ownerId` or `createdAt`. Expected: `PERMISSION_DENIED`.
11. **Terminal State Violation (Paid Invoice Tampering)**: Owner attempts to modify `grandTotal` on an invoice whose `paymentStatus == 'paid'`. Expected: `PERMISSION_DENIED`.
12. **Unbounded Array / Invalid Array Element Type**: Owner attempts to create an invoice with `items: []` or `items: ["not-a-map"]` or `items.size() > 100`. Expected: `PERMISSION_DENIED`.

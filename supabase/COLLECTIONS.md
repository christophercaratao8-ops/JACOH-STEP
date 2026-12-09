# db.js collections → Supabase tables

Source of truth: `src/services/db.js` (localStorage prefix `jacoh-step-v<DATA_VERSION>-`).
camelCase fields become snake_case columns. Every row also gets `id uuid`, `organization_id`,
`legacy_id` (the old id such as `p3`), `created_at`, `updated_at`.

| db.js collection | Supabase table | Fields (db.js → column) | Relationships |
|---|---|---|---|
| `organization` | `organizations` | name, businessName→business_name, tagline, address, phone, email, status, `settings{taxRate, currency, lowStockThreshold, receiptHeader, receiptFooter, paymentMethods[], couriers[{name,shippingFee,estimatedDays}], freeShippingMinimum, dailySyncTime}`→jsonb; **new:** slug | tenant root |
| `staff` | `staff_members` (+ `profiles`) | name, email, phone, role (owner/staff), status (active/pending/pending-setup); **dropped:** passwordHash, setupToken | org; `profile_id`→profiles→auth.users |
| `customers` | `customers` (+ `profiles`) | firstName, lastName, email, phone, address, city, province, dateOfBirth, gender, generation, type (Registered/Walk-in), isWalkIn, status; **dropped:** passwordHash | org; `profile_id` (NULL for walk-ins) |
| `categories` | `categories` | name | org |
| `brands` | `brands` | name, description, logo (always = name today)→logo_path (NULL), status | org |
| `suppliers` | `suppliers` + `supplier_brands` | name, usualCourier, brandIds[]→join table | org; many-to-many brands |
| `products` | `products` + `product_images` | name, brandId, categoryId, gender (Male/Female/Unisex/Kids), ageGroup, price, costPrice, description, materials{upper,lining,outsole}, keyFeatures[], fit, care, status, **images[]** and **colorGalleries{Color:[paths]}**→`product_images` rows | brand, category |
| `productVariants` | `product_variants` | productId, size (EU), color, sku, stockQty | product (unique product+size+color) |
| `stockMovements` | `stock_movements` | variantId, type, qty, orderedQty, date, staffId, transactionId, supplierId, shippedBy, courier, trackingNumber, dateShipped, dateReceived, deliveryStatus, note | variant, staff, transaction, supplier |
| `transactions` | `transactions` | recordNumber, channel (online-order/walk-in-sale), customerId, walkInName, staffId, date, subtotal, discount, shippingFee, tax, total, paymentMethod, status, notes, cancelReason, voidReason, delivery*, contactNumber, courier, trackingNumber, shippedAt, deliveredAt, trackingStage | customer, staff |
| `transactionItems` | `transaction_items` | transactionId, variantId, qty, unitPrice | transaction, variant |
| `orderStatusHistory` | `order_status_history` | transactionId, status, changedByStaffId, changedByRole, date, note | transaction, staff |
| `reviews` | `reviews` | productId, customerId, rating, comment, date, reply, repliedByStaffId, repliedAt | product, customer (unique pair) |
| `inquiries` | `inquiries` | customerId, subject, message, date, status, reply, repliedByStaffId, repliedAt, orderId, productId | customer, order, product |
| `activityLogs` (your "logs") | `activity_logs` | staffId, customerId, role, action, detail, module, date | staff / customer |
| `companySyncLog` | `company_sync_log` | period, revenue, profit, transactions, itemsSold, lowStockCount, pendingOnlineOrders, syncedAt (empty in seed) | org |
| `stockOrders` | `stock_orders` | poNumber, supplierId, dateOrdered, expectedArrival, notes, status, shippedBy, dateShipped, courier, trackingNumber, autoUpdate, courierStatus, courierUpdatedAt, supplierToken, receivedAt | supplier |
| `stockOrderItems` | `stock_order_items` | stockOrderId, variantId, orderedQty, receivedQty | stock order, variant |
| `stockOrderHistory` | `stock_order_history` | stockOrderId, status, actor, date, note | stock order |
| `stockReceived` | `stock_received` | stockOrderId, variantId, supplierId, courier, trackingNumber, quantityReceived, dateReceived, reference | stock order, variant, supplier |
| key `cart-<customerId>` | `cart_items` | JSON array of {variantId, qty} → one row per variant | customer, variant |
| *(does not exist)* | `wishlist_items` | **db.js has no wishlist** — table is ready for when the UI exists | customer, product |

## Browser-only keys that are NOT business data (stay in the browser)
`seeded`, `dataVersion` (obsolete once Supabase is the source), `jacoh-session` (replaced by Supabase Auth session),
`jacoh-pending-action`, `jacoh-reset-email`, `jacoh-demo-accounts-dismissed`, `jacoh-notifications-read-<userId>`.

## Things worth knowing about the current seed
* 28 products; 530 variants; 600 transactions but only **200** stock movements (db.js slices to 200 and they are all `sale` rows),
  and variant stock is not reduced by the 600 seeded sales — stock numbers are demo values, not a ledger.
* Category "Kids" (c5) has no products: Kids shoes are identified by `gender = 'Kids'` + `age_group`.

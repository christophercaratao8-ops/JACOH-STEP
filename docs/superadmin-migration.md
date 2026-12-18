# JACOH STEP — Superadmin Migration Reference

## 1. Supabase Connection Details
- **SUPABASE_URL:** `https://peruyzxslipmlqzazjql.supabase.co` (configured in `.env` as `VITE_SUPABASE_URL`, read in `src/services/supabase.js`).
- **RLS & Key Requirement:** Row Level Security (RLS) is enabled on all tables.
  - The **`anon` key** can only read public catalog tables (`organizations`, `categories`, `brands`, `products`, `product_images`, `product_variants`, `reviews`). It is **blocked** (`permission denied`) on `customers`, `transactions`, `transaction_items`, `refunds`, `order_status_history`, `inventory_batches`, `staff_members`, and `profiles`.
  - The centralized Superadmin backend **must use the `service_role` key** (server-side only; never expose to the browser) to read all tables across the division.

---

## 2. Exact Database Schema

### Categories (`public.categories`)
- `id` (`uuid`, PK)
- `organization_id` (`uuid`, FK → `public.organizations(id)`)
- `name` (`text`, NOT NULL)
- `slug` (`text`)
- `status` (`text`, default `'active'`)
- `created_at`, `updated_at` (`timestamptz`)

### Products (`public.products`)
- `id` (`uuid`, PK)
- `organization_id` (`uuid`, FK → `public.organizations(id)`)
- `name` (`text`, NOT NULL)
- `brand_id` (`uuid`, FK → `public.brands(id)`)
- `category_id` (`uuid`, FK → `public.categories(id)`)
- `gender` (`text` — `Male` | `Female` | `Unisex`)
- `price` (`numeric`, NOT NULL)
- `cost_price` (`numeric`, NOT NULL)
- `description` (`text`)
- `materials` (`jsonb`)
- `key_features` (`jsonb`)
- `fit` (`text`)
- `care` (`text`)
- `status` (`text`, default `'active'`)
- `created_at`, `updated_at` (`timestamptz`)
- *Images (`public.product_images`):* `id`, `organization_id`, `product_id` (FK → `products(id)`), `url`, `sort_order`.

### Product Variants (`public.product_variants`)
- `id` (`uuid`, PK)
- `organization_id` (`uuid`, FK → `public.organizations(id)`)
- `product_id` (`uuid`, FK → `public.products(id)`)
- `size` (`int`, NOT NULL)
- `color` (`text`, NOT NULL)
- `sku` (`text`, NOT NULL)
- `created_at`, `updated_at` (`timestamptz`)

### Inventory / Stock (`public.inventory_batches` & `public.v_variant_stock_status`)
- **`public.inventory_batches`:**
  - `id` (`uuid`, PK)
  - `organization_id` (`uuid`, FK → `public.organizations(id)`)
  - `variant_id` (`uuid`, FK → `public.product_variants(id)`)
  - `batch_code` (`text`, NOT NULL)
  - `date_received` (`timestamptz`, NOT NULL)
  - `initial_qty` (`int`, NOT NULL)
  - `remaining_qty` (`int`, NOT NULL)
  - `unit_cost` (`numeric`, NOT NULL)
  - `source_stock_received_id` (`uuid`, nullable, FK → `public.stock_received(id)`)
  - `created_at`, `updated_at` (`timestamptz`)
- **`public.v_variant_stock_status` (view):** `variant_id`, `organization_id`, `product_id`, `sku`, `size`, `color`, `on_hand` (`SUM(remaining_qty)`), `threshold`, `stock_state` (`In stock` | `Low stock` | `Out of stock`).

### Customers (`public.customers`)
- `id` (`uuid`, PK)
- `organization_id` (`uuid`, FK → `public.organizations(id)`)
- `profile_id` (`uuid`, nullable, FK → `auth.users(id)`)
- `first_name` (`text`)
- `last_name` (`text`)
- `email` (`text`)
- `phone` (`text`)
- `address` (`text`)
- `city` (`text`)
- `province` (`text`)
- `type` (`text` — `Registered` | `Walk-in`)
- `is_walk_in` (`boolean`)
- `status` (`text`, default `'active'`)
- `created_at`, `updated_at` (`timestamptz`)

### Transactions / Orders (`public.transactions`)
- `id` (`uuid`, PK)
- `organization_id` (`uuid`, FK → `public.organizations(id)`)
- `record_number` (`text`, NOT NULL — e.g. `ORD-0001`, `SEED-2023-0001`)
- `channel` (`text`, NOT NULL — `online-order` | `walk-in-sale`)
- `customer_id` (`uuid`, nullable, FK → `public.customers(id)`)
- `walk_in_name` (`text`)
- `staff_id` (`uuid`, nullable, FK → `public.staff_members(id)`)
- `date` (`timestamptz`, NOT NULL)
- `subtotal`, `discount`, `shipping_fee`, `tax`, `total` (`numeric`, NOT NULL)
- `payment_method` (`text`)
- `status` (`text`, NOT NULL)
- `fulfillment_stage` (`text`, nullable — for online orders)
- `notes`, `cancel_reason`, `void_reason` (`text`)
- `delivery_address`, `delivery_city`, `delivery_province`, `contact_number` (`text`)
- `courier`, `tracking_number` (`text`)
- `shipped_at`, `delivered_at` (`timestamptz`, nullable)
- `tracking_stage` (`integer`)
- `is_test` (`boolean`)
- `created_at`, `updated_at` (`timestamptz`)

### Transaction / Order Items (`public.transaction_items`)
- `id` (`uuid`, PK)
- `organization_id` (`uuid`, FK → `public.organizations(id)`)
- `transaction_id` (`uuid`, NOT NULL, FK → `public.transactions(id)`)
- `variant_id` (`uuid`, NOT NULL, FK → `public.product_variants(id)`)
- `qty` (`integer`, NOT NULL)
- `unit_price` (`numeric`, NOT NULL)
- `created_at`, `updated_at` (`timestamptz`)

### Users / Staff (`public.profiles` & `public.staff_members`)
- **`public.profiles`:** `id` (`uuid`, PK → `auth.users(id)`), `organization_id` (`uuid`), `role` (`user_role` enum), `full_name` (`text`), `email` (`text`), `phone` (`text`), `status` (`text`), `created_at`, `updated_at`.
- **`public.staff_members`:** `id` (`uuid`, PK), `organization_id` (`uuid`), `profile_id` (`uuid` → `auth.users(id)`), `name` (`text`), `email` (`text`), `phone` (`text`), `role` (`text`), `status` (`text`), `created_at`, `updated_at`.

---

## 3. Enum / Allowed Values
- **Products `status`:** `'active'`, `'inactive'`
- **Transactions `status` (stored):** `'Pending'`, `'Processing'`, `'Completed'`, `'Cancelled'`, `'Refunded'`
- **Transactions `fulfillment_stage` (online orders):** `'Placed'`, `'Packed'`, `'Shipped'`, `'Delivered'` (mapped via `public.order_status_map`)
- **Users `user_role` enum (`profiles.role`):** `'org_owner'`, `'org_staff'`, `'customer'`, `'super_admin'`
- **Payment Methods (`payment_method`):**
  - Online: `'GCash'`, `'Maya'`, `'Cash on Delivery'`
  - Walk-in POS: `'Cash'`, `'GCash'`, `'Maya'`, `'QR Ph'`

---

## 4. Organization Details (`public.organizations`)
- **ID:** `00000000-0000-4000-8000-000000000001`
- **Name:** `JACOH STEP`
- **Slug:** `jacoh-step`
- **Tagline:** `Step into your style`
- **Address:** `Bacolod City, Negros Occidental`
- **Phone:** `+63 917 555 0190`
- **Email:** `hello@jacohstep.com`
- **Status:** `active`

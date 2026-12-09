# Moving JACOH STEP to a real, multi-tenant Supabase database

Phase 1 = **database design only**. Nothing in `src/` was changed, no packages installed, no `.env` created.
The app keeps running on localStorage until Phase 2.

> **Not tested against a live Postgres.** The SQL was written carefully but never executed here.
> Run it first in a **throwaway Supabase project**, fix any error, then repeat in the real one.

## Files

| File | Purpose |
|---|---|
| `schema.sql` | 24 tables, constraints, indexes, helper functions, triggers |
| `policies.sql` | Row Level Security, table grants, Storage bucket + policies |
| `seed.sql` | **Superseded** (replaced by `supabase/seed/01-*.sql` and `02-*.sql`) |
| `seed/01-organizations-categories.sql` | JACOH STEP org, categories, brands, suppliers, products, product_images (~117.5 KB) |
| `seed/02-product_variants.sql` | Product variants + starting `stock_qty` (~72.8 KB) |
| `generate-seed.mjs` | Rebuilds `seed.sql` from the real `db.js`: `node supabase/generate-seed.mjs` |
| `COLLECTIONS.md` | Every db.js collection → table/columns/relationships |

## 1. Seed numbers (answer to "why 28?")

**28 products** = Male 8 + Female 7 + Unisex 8 + Kids 5, **15 brands**, 6 categories, 530 variants,
120 customers, 3 staff, 600 transactions.

Why 28 and not the number you may expect: the "final list of 24" you sent contained **26 names**
(7 Male + 6 Female + 8 Unisex + 5 Kids — it never really was 24). Afterwards you asked me to add
*Women's Premium 6-Inch Waterproof Boot* and *UNO Glide-Step*, which makes 28. (The gender split
also moved because *Desert Boot* became Unisex and the old *6-Inch Premium Boot* became the Male
*Men's Premium 6-Inch Waterproof Boot*.) If you want exactly 24, tell me which to drop — it is a one-line change per product in `db.js`, then re-run the generator.

## 2. Design decisions

**Gallery storage: a `product_images` table (one row per photo), not jsonb.**
Columns: `product_id, color (NULL = single gallery), sort_order (0 = MAIN), path, object_position`.
* Per-photo `object-position` (e.g. `50% 90%`) is just a column; today it is hard-coded by filename in `App.tsx`.
* Photos can be reordered/replaced with one `UPDATE`, and RLS/Storage cleanup work per photo.
* "Show the main photo for color X" is `WHERE color = 'X' AND sort_order = 0` — no JSON digging.
* `products.default_color` says which gallery is shown first. The adapter rebuilds the old
  `images[]` + `colorGalleries{}` shape in memory, so `App.tsx` does not have to change.
* jsonb would be simpler to load but cannot be indexed/ordered/constrained per photo and
  every edit rewrites the whole product row.

**Users:** passwords live only in `auth.users`. `profiles` (1:1 with auth user) holds `role` + `organization_id`.
Business records stay in `staff_members` / `customers` and link via `profile_id`.
Customers have **no fixed organization** (they can shop at several); staff/owners belong to exactly one.
A DB constraint enforces: super_admin ⇒ no org; org_owner/org_staff ⇒ org required.
The new-user trigger **always** creates `customer`; roles are never read from client metadata.

**Security model** (full detail in `policies.sql`): super admin everything · owner everything in own org ·
staff read org + create/update sales · customer only own record/cart/wishlist/orders/reviews/inquiries ·
public reads active orgs, brands, categories, active products with photos/variants, reviews.
Column guard triggers stop customers editing status/money/reply fields on their own rows.
Role/org on `profiles` cannot be changed from the client at all (only full_name, phone).

## 3. Order of steps

1. Create a Supabase project (note the project URL and anon key; keep the `service_role` key secret, never in the app).
2. Run **schema.sql**, then **policies.sql**, then the catalog seed files in `supabase/seed/` in order:
   1. `supabase/seed/01-organizations-categories.sql` (117.5 KB)
   2. `supabase/seed/02-product_variants.sql` (72.8 KB)
   * Both are under 150 KB and safe to paste directly into the Supabase SQL Editor, and both use `ON CONFLICT DO NOTHING`.
3. Verify:
   ```sql
   select (select count(*) from products)  as products,   -- 28
          (select count(*) from brands)    as brands,     -- 15
          (select count(*) from product_variants) as variants, -- 530
          (select count(*) from transactions) as tx;      -- 600
   ```
4. Create the first super admin and owner (section 4).
5. Test RLS from SQL (section 4, last block) before touching the app.
6. Phase 2+ (section 6).

## 4. First super admin, first org owner

Create the users in the **dashboard** so you choose the passwords there (the old demo passwords were never exported):
Authentication → Users → **Add user** → email + password → tick *Auto confirm*. The trigger creates a `customer` profile.

**Super admin** (replace the email):
```sql
update public.profiles
   set role = 'super_admin', organization_id = null, full_name = 'Platform Admin'
 where email = 'you@yourcompany.com';
```

**First org owner of JACOH STEP** (user `admin@jacohstep.com` already exists as a seed staff row):
```sql
update public.profiles
   set role = 'org_owner',
       organization_id = '00000000-0000-4000-8000-000000000001',
       full_name = 'Alex Rivera'
 where email = 'admin@jacohstep.com';   -- role and org MUST change in the same UPDATE

update public.staff_members
   set profile_id = (select id from public.profiles where email = 'admin@jacohstep.com'),
       status = 'active'
 where organization_id = '00000000-0000-4000-8000-000000000001'
   and email = 'admin@jacohstep.com';
```
Staff member: same two statements with `role = 'org_staff'` and `staff@jacohstep.com`.
Sam Reyes (`pending-setup`): use **Invite user** in the dashboard, then link the same way.
Seed customers have no login; when someone signs up the app inserts their `customers` row with `profile_id = auth.uid()`
(allowed by policy). To link the demo shopper: `update customers set profile_id = (select id from profiles where email='customer@jacohstep.com') where email='customer@jacohstep.com';`

**A new organization** (super admin only, until a UI exists): `insert into organizations (slug, name, ...)`, create the owner
in Auth, then the `profiles` + `staff_members` statements above with the new org id.

**RLS smoke test** (SQL editor):
```sql
begin; set local role anon;
select count(*) from products;        -- 28  (active only)
select count(*) from transactions;    -- ERROR permission denied  (correct)
rollback;
```

## 5. Storage buckets (product photos)

`policies.sql` already creates the public bucket **`product-images`** and policies:
anyone can read; only the owner of the org whose id is the **first folder** of the path can write.
* Path convention: `product-images/<organization_id>/<product_legacy_or_uuid>/<color>-<n>.webp`
* Upload with the owner's session (`supabase.storage.from('product-images').upload(path, file)`), then set
  `product_images.path` to the public URL (or store the path and build the URL in the adapter).
* Today's `public/` files have awkward names (`img-x-1 .png`, `*.png.png`, `.jfif`, `.jxl`). Rename while uploading;
  `.jfif`/`.jxl` are not supported by every browser — convert to `.webp`/`.jpg`.
* Existing `/img-*.png` paths in the seed keep working while the app still serves `public/`.
* Optional later: a `brand-logos` bucket (brand logos are mapped by name from `public/` today; `brands.logo_path` is ready).
* In the dashboard set file-size limit (e.g. 2 MB) and allowed MIME types (`image/webp, image/jpeg, image/png`).

## 6. Connecting `db.js` later (minimal `App.tsx` changes)

`App.tsx` talks to `db.js` only through `list/one/add/update/remove` + a dozen domain functions. Keep those signatures and swap the inside:

1. **Setup:** `npm i @supabase/supabase-js`; `.env` with `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (and `VITE_ORG_SLUG=jacoh-step` for the storefront). New `src/services/supabase.js` creates the client.
2. **Load on startup:** `seed()` becomes `loadAll()`: resolve the organization (profile org for staff, slug for shoppers), fetch each table **with pagination** (Supabase returns max 1000 rows/request), convert snake_case→camelCase and uuid→id, and assemble `images` / `colorGalleries` / `objectPosition` from `product_images`. Store in an in-memory cache; `list(table)` reads the cache (so App.tsx's `tables` array and `refresh()` stay as is).
3. **Write-through:** `add/update/remove` update the cache immediately, send the change to Supabase, and **roll back + throw** a readable error on failure (App.tsx already shows toasts).
4. **Multi-step operations become Postgres functions (RPC)** called from `saveSale`, `changeOrder`, `adjustStock`, `createStockOrder`, `updateStockOrderStatus`: create order + items + stock decrement + history + log in **one transaction**, with per-organization sequence numbers for `ORD-/SAL-/PO-` (counting rows client-side, as today, races between users).
5. **Auth:** `login/signup` → `supabase.auth.signInWithPassword/signUp`; build the app's `user` object from `profiles` + `staff_members`/`customers` (`org_owner→owner`, `org_staff→staff`, `customer→customer`, `super_admin→` new role). Replace the `jacoh-session` handling in `App.tsx` (~lines 520–680) with `supabase.auth.onAuthStateChange`.
6. **Loading + errors:** `App.tsx` already has the loading screen and a `loadError` screen; change its button from "Reset data" to **"Retry"** (calls `refresh()`), and show the Supabase error text. Offline/unreachable → that screen, never a blank page.
7. **Cart:** `saveCart/getCart` → `cart_items`.
8. **Photo framing:** replace the filename checks in `objectPos1461()` with `image.objectPosition` from the data.
9. **Cutover:** run both side by side behind a flag (`VITE_USE_SUPABASE`), then delete the localStorage code and `DATA_VERSION`.

Suggested phases: **1** (this) schema/policies/seed → **2** read-only storefront from Supabase → **3** Auth swap → **4** RPCs for sales/stock → **5** back-office writes + Storage uploads → **6** super-admin console (organizations, owners) → **7** cutover.

## 7. Risks and open questions

* **Untested SQL** (see top). Expect small fixes on first run, especially storage policies (they require running as the project owner).
* **Customers cannot write stock** by design. Until the order RPC exists (phase 4), online checkout against Supabase will fail — that is intentional, not a bug.
* **Reviews page shows reviewer names**, but the public cannot read `customers`. You will need a view/RPC (e.g. `public_reviews` returning first name + last initial).
* **Public sees `stock_qty`** (needed for "in stock"). If you want it hidden, expose a boolean `in_stock` view instead.
* **One email = one Auth account globally.** A person cannot be staff of org A and a customer of org B with the same email. Decide if that matters.
* **Walk-in customers have no account** (`profile_id` NULL) — they only exist as business records.
* **Demo accounts are not migrated.** Passwords/tokens were deliberately not exported; the "demo accounts" hint in the UI will be wrong after cutover. `supplier_token` values in the seed are demo tokens; real supplier links should go through an Edge Function.
* **Seed dates are relative to the moment you generate it**, and the seed data itself is inconsistent (600 sales, 200 movements, stock not reduced) — fine for demo, not for production reporting.
* **Everything is loaded into memory today.** With real volume, `transactions`/`stock_movements`/`activity_logs` need server-side pagination and date filters.
* **No super-admin UI yet.** Organizations and owners are created with SQL until phase 6; role changes also need SQL/service role by design.
* **Backups/cost:** free Supabase projects pause when idle and have limited backups — fine for development, not for a live shop.

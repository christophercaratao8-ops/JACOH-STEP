-- =====================================================================
-- JACOH STEP — centralized, multi-tenant schema for Supabase (PostgreSQL)
-- Run order: 1) schema.sql  2) policies.sql  3) seed.sql
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
--
-- Conventions
--   * Every table has: id uuid PK, created_at, updated_at (+ legacy_id for
--     migrated rows: the old localStorage id such as 'p3', 'u17', 't42').
--   * Every business table has organization_id (the tenant). Child tables
--     repeat it on purpose so RLS can filter without joins.
--   * Images are stored as text paths/URLs only (never blobs).
--   * NO passwords or password hashes anywhere: login is Supabase Auth
--     (auth.users). `profiles` links an auth user to a role + organization.
-- =====================================================================

-- ---------- Roles -----------------------------------------------------
do $$ begin
  create type public.user_role as enum
    ('super_admin', 'org_owner', 'org_staff', 'customer');
exception when duplicate_object then null; end $$;

-- ---------- Organizations (tenants) -----------------------------------
create table if not exists public.organizations (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,               -- used in URLs / storefront lookup
  name          text not null,
  business_name text,
  tagline       text,
  address       text,
  phone         text,
  email         text,
  status        text not null default 'active'
                check (status in ('active', 'suspended', 'inactive')),
  -- taxRate, currency, lowStockThreshold, receiptHeader/Footer, paymentMethods[],
  -- couriers[{name,shippingFee,estimatedDays}], freeShippingMinimum, dailySyncTime
  settings      jsonb not null default '{}'::jsonb,
  legacy_id     text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------- Profiles (1:1 with auth.users) ----------------------------
-- Customers may shop at several organizations, so their profile has NO
-- fixed organization (organization_id is NULL); their per-organization
-- record lives in `customers`. Owners/staff belong to exactly one org.
create table if not exists public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete restrict,
  role            public.user_role not null default 'customer',
  full_name       text,
  email           text,
  phone           text,
  status          text not null default 'active'
                  check (status in ('active', 'inactive')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint profiles_role_org_chk check (
    (role = 'super_admin' and organization_id is null)
    or (role in ('org_owner', 'org_staff') and organization_id is not null)
    or (role = 'customer')
  )
);
create index if not exists profiles_org_idx on public.profiles (organization_id);

-- ---------- Staff members (business record of owners/staff) -----------
create table if not exists public.staff_members (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  profile_id      uuid unique references public.profiles (id) on delete set null,
  name            text not null,
  email           text,
  phone           text,
  role            text not null default 'staff' check (role in ('owner', 'staff')),
  status          text not null default 'active'
                  check (status in ('active', 'pending', 'pending-setup', 'inactive')),
  invited_at      timestamptz,                       -- replaces the old setupToken
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists staff_org_idx on public.staff_members (organization_id);

-- ---------- Customers (per-organization record) -----------------------
create table if not exists public.customers (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  profile_id      uuid references public.profiles (id) on delete set null, -- NULL for walk-ins
  first_name      text not null default '',
  last_name       text not null default '',
  email           text,
  phone           text,
  address         text,
  city            text,
  province        text,
  date_of_birth   date,
  gender          text,
  generation      text,
  type            text not null default 'Registered'
                  check (type in ('Registered', 'Walk-in')),
  is_walk_in      boolean not null default false,
  status          text not null default 'active' check (status in ('active', 'inactive')),
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, profile_id)
);
create index if not exists customers_org_idx on public.customers (organization_id);
create index if not exists customers_profile_idx on public.customers (profile_id);

-- ---------- Catalog ---------------------------------------------------
create table if not exists public.categories (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name            text not null,
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, name)
);

create table if not exists public.brands (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name            text not null,
  description     text,
  logo_path       text,   -- optional override; the storefront maps name -> /public logo file today
  status          text not null default 'active' check (status in ('active', 'inactive')),
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, name)
);

create table if not exists public.suppliers (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name            text not null,
  usual_courier   text,
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.supplier_brands (
  supplier_id     uuid not null references public.suppliers (id) on delete cascade,
  brand_id        uuid not null references public.brands (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  primary key (supplier_id, brand_id)
);

create table if not exists public.products (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name            text not null,
  brand_id        uuid not null references public.brands (id) on delete restrict,
  category_id     uuid not null references public.categories (id) on delete restrict,
  gender          text not null check (gender in ('Male', 'Female', 'Unisex', 'Kids')),
  age_group       text check (age_group in ('Infant', 'Toddler', 'Little Kid', 'Big Kid')),
  price           numeric(12, 2) not null check (price > 0),
  cost_price      numeric(12, 2) not null default 0 check (cost_price >= 0),
  description     text,
  materials       jsonb not null default '{}'::jsonb,   -- {upper, lining, outsole}
  key_features    text[] not null default '{}',
  fit             text,
  care            text,
  default_color   text,                                 -- which color gallery is shown first
  status          text not null default 'active' check (status in ('active', 'inactive')),
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint products_kids_age_chk check (gender <> 'Kids' or age_group is not null)
);
create index if not exists products_org_idx on public.products (organization_id);
create index if not exists products_filter_idx
  on public.products (organization_id, status, gender, category_id, brand_id);

-- Gallery: ONE ROW PER PHOTO (see PLAN.md for why this beats a jsonb column).
--   color IS NULL  -> product has a single gallery (no per-color galleries)
--   color = 'Black' -> photo belongs to that color's gallery
--   sort_order 0   -> MAIN photo (shop card + first photo on the product page)
create table if not exists public.product_images (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id      uuid not null references public.products (id) on delete cascade,
  color           text,
  sort_order      int not null default 0,
  path            text not null,        -- '/img-x.png' today, Storage path or public URL later
  object_position text,                 -- CSS object-position, e.g. '50% 90%' (NULL = centered)
  alt             text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index if not exists product_images_order_uq
  on public.product_images (product_id, coalesce(color, ''), sort_order);
create index if not exists product_images_org_idx on public.product_images (organization_id);

create table if not exists public.product_variants (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id      uuid not null references public.products (id) on delete cascade,
  size            int not null check (size > 0),   -- EU size
  color           text not null,
  sku             text not null,
  stock_qty       int not null default 0 check (stock_qty >= 0),
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (product_id, size, color)
);
create index if not exists variants_org_idx on public.product_variants (organization_id);
create index if not exists variants_sku_idx on public.product_variants (organization_id, sku);

-- ---------- Sales -----------------------------------------------------
create table if not exists public.transactions (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  record_number     text not null,                 -- ORD-0001 / SAL-0001
  channel           text not null check (channel in ('online-order', 'walk-in-sale')),
  customer_id       uuid references public.customers (id) on delete set null,
  walk_in_name      text not null default '',
  staff_id          uuid references public.staff_members (id) on delete set null,
  date              timestamptz not null default now(),
  subtotal          numeric(12, 2) not null default 0,
  discount          numeric(12, 2) not null default 0,
  shipping_fee      numeric(12, 2) not null default 0,
  tax               numeric(12, 2) not null default 0,
  total             numeric(12, 2) not null default 0,
  payment_method    text,
  status            text not null default 'Pending'
                    check (status in ('Pending', 'Packed', 'Processing', 'Shipped',
                                      'Delivered', 'Completed', 'Cancelled', 'Voided', 'Refunded')),
  notes             text not null default '',
  cancel_reason     text not null default '',
  void_reason       text not null default '',
  delivery_address  text not null default '',
  delivery_city     text not null default '',
  delivery_province text not null default '',
  contact_number    text,
  courier           text not null default '',
  tracking_number   text not null default '',
  shipped_at        timestamptz,
  delivered_at      timestamptz,
  tracking_stage    int not null default 0,
  legacy_id         text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, record_number)
);
create index if not exists tx_org_date_idx on public.transactions (organization_id, date desc);
create index if not exists tx_customer_idx on public.transactions (customer_id);

create table if not exists public.transaction_items (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  transaction_id  uuid not null references public.transactions (id) on delete cascade,
  variant_id      uuid not null references public.product_variants (id) on delete restrict,
  qty             int not null check (qty > 0),
  unit_price      numeric(12, 2) not null,
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists tx_items_tx_idx on public.transaction_items (transaction_id);

create table if not exists public.order_status_history (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  transaction_id      uuid not null references public.transactions (id) on delete cascade,
  status              text not null,
  changed_by_staff_id uuid references public.staff_members (id) on delete set null,
  changed_by_role     text,
  date                timestamptz not null default now(),
  note                text,
  legacy_id           text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists osh_tx_idx on public.order_status_history (transaction_id);

-- ---------- Inventory -------------------------------------------------
create table if not exists public.stock_movements (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  variant_id      uuid not null references public.product_variants (id) on delete cascade,
  type            text not null,          -- sale | return | stock-in | adjustment ...
  qty             int not null,           -- negative = stock out
  ordered_qty     int,
  date            timestamptz not null default now(),
  staff_id        uuid references public.staff_members (id) on delete set null,
  transaction_id  uuid references public.transactions (id) on delete set null,
  supplier_id     uuid references public.suppliers (id) on delete set null,
  shipped_by      text,
  courier         text,
  tracking_number text,
  date_shipped    timestamptz,
  date_received   timestamptz,
  delivery_status text,
  note            text,
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists sm_org_idx on public.stock_movements (organization_id, date desc);
create index if not exists sm_variant_idx on public.stock_movements (variant_id);

create table if not exists public.stock_orders (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations (id) on delete cascade,
  po_number          text not null,
  supplier_id        uuid references public.suppliers (id) on delete set null,
  date_ordered       date,
  expected_arrival   date,
  notes              text,
  status             text not null default 'Ordered',
  shipped_by         text,
  date_shipped       date,
  courier            text,
  tracking_number    text,
  auto_update        boolean not null default true,
  courier_status     text,
  courier_updated_at timestamptz,
  supplier_token     text,                -- capability token for the supplier link (service-side use only)
  received_at        timestamptz,
  legacy_id          text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (organization_id, po_number)
);

create table if not exists public.stock_order_items (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  stock_order_id  uuid not null references public.stock_orders (id) on delete cascade,
  variant_id      uuid not null references public.product_variants (id) on delete restrict,
  ordered_qty     int not null,
  received_qty    int,
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.stock_order_history (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  stock_order_id  uuid not null references public.stock_orders (id) on delete cascade,
  status          text not null,
  actor           text,
  date            timestamptz not null default now(),
  note            text,
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.stock_received (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  stock_order_id    uuid references public.stock_orders (id) on delete set null,
  variant_id        uuid not null references public.product_variants (id) on delete restrict,
  supplier_id       uuid references public.suppliers (id) on delete set null,
  courier           text,
  tracking_number   text,
  quantity_received int not null,
  date_received     timestamptz not null default now(),
  reference         text,
  legacy_id         text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- ---------- Customer feedback & shopping ------------------------------
create table if not exists public.reviews (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  product_id          uuid not null references public.products (id) on delete cascade,
  customer_id         uuid not null references public.customers (id) on delete cascade,
  rating              int not null check (rating between 1 and 5),
  comment             text,
  date                timestamptz not null default now(),
  reply               text not null default '',
  replied_by_staff_id uuid references public.staff_members (id) on delete set null,
  replied_at          timestamptz,
  legacy_id           text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (customer_id, product_id)
);
create index if not exists reviews_product_idx on public.reviews (product_id);

create table if not exists public.inquiries (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  customer_id         uuid not null references public.customers (id) on delete cascade,
  subject             text not null,
  message             text not null,
  date                timestamptz not null default now(),
  status              text not null default 'Open' check (status in ('Open', 'Resolved')),
  reply               text not null default '',
  replied_by_staff_id uuid references public.staff_members (id) on delete set null,
  replied_at          timestamptz,
  order_id            uuid references public.transactions (id) on delete set null,
  product_id          uuid references public.products (id) on delete set null,
  legacy_id           text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- db.js keeps the cart as a JSON array under 'cart-<customerId>'.
create table if not exists public.cart_items (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  customer_id     uuid not null references public.customers (id) on delete cascade,
  variant_id      uuid not null references public.product_variants (id) on delete cascade,
  qty             int not null check (qty > 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (customer_id, variant_id)
);

-- NOTE: the current app has NO wishlist (nothing in db.js/App.tsx stores one).
-- Table included because you asked for it; it stays empty until the UI exists.
create table if not exists public.wishlist_items (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  customer_id     uuid not null references public.customers (id) on delete cascade,
  product_id      uuid not null references public.products (id) on delete cascade,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (customer_id, product_id)
);

-- ---------- Audit / sync ----------------------------------------------
-- db.js calls this 'activityLogs'.
create table if not exists public.activity_logs (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  staff_id        uuid references public.staff_members (id) on delete set null,
  customer_id     uuid references public.customers (id) on delete set null,
  role            text,                 -- owner | staff | customer | system
  action          text not null,
  detail          text,
  module          text,
  date            timestamptz not null default now(),
  legacy_id       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists logs_org_date_idx on public.activity_logs (organization_id, date desc);

create table if not exists public.company_sync_log (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations (id) on delete cascade,
  period                text,
  revenue               numeric(14, 2),
  profit                numeric(14, 2),
  transactions          int,
  items_sold            int,
  low_stock_count       int,
  pending_online_orders int,
  synced_at             timestamptz not null default now(),
  legacy_id             text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- =====================================================================
-- Helper functions used by policies (SECURITY DEFINER so they can read
-- profiles/customers without recursing through RLS).
-- =====================================================================
create or replace function public.current_org_id() returns uuid
language sql stable security definer set search_path = public as $$
  select organization_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select role = 'super_admin' and status = 'active'
       from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_org_member(org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and organization_id = org and status = 'active'
      and role in ('org_owner', 'org_staff'))
$$;

create or replace function public.is_org_owner(org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and organization_id = org and status = 'active'
      and role = 'org_owner')
$$;

create or replace function public.my_customer_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.customers where profile_id = auth.uid()
$$;

-- =====================================================================
-- Triggers
-- =====================================================================
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  for t in select unnest(array[
    'organizations','profiles','staff_members','customers','categories','brands',
    'suppliers','products','product_images','product_variants','transactions',
    'transaction_items','order_status_history','stock_movements','stock_orders',
    'stock_order_items','stock_order_history','stock_received','reviews','inquiries',
    'cart_items','wishlist_items','activity_logs','company_sync_log'])
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- Create a profile for every new auth user. ALWAYS role = customer:
-- roles are never taken from client-supplied metadata.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''), 'customer')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Column guards for tables where customers may edit their own row but must
-- not touch status / money / reply fields.
--   protect_staff_columns(cols...) : only org staff/owner or super admin may change them
--   protect_super_columns(cols...) : only super admin may change them
-- auth.uid() IS NULL (SQL editor, service role, migrations) is always allowed.
create or replace function public.protect_staff_columns() returns trigger
language plpgsql security definer set search_path = public as $$
declare col text;
begin
  if auth.uid() is null or public.is_super_admin()
     or public.is_org_member(old.organization_id) then
    return new;
  end if;
  foreach col in array tg_argv loop
    if (to_jsonb(new) -> col) is distinct from (to_jsonb(old) -> col) then
      raise exception 'Column "%" can only be changed by organization staff.', col;
    end if;
  end loop;
  return new;
end $$;

create or replace function public.protect_super_columns() returns trigger
language plpgsql security definer set search_path = public as $$
declare col text;
begin
  if auth.uid() is null or public.is_super_admin() then
    return new;
  end if;
  foreach col in array tg_argv loop
    if (to_jsonb(new) -> col) is distinct from (to_jsonb(old) -> col) then
      raise exception 'Column "%" can only be changed by a super admin.', col;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists protect_cols on public.customers;
create trigger protect_cols before update on public.customers
  for each row execute function public.protect_staff_columns(
    'status', 'type', 'is_walk_in', 'organization_id', 'profile_id');

drop trigger if exists protect_cols on public.reviews;
create trigger protect_cols before update on public.reviews
  for each row execute function public.protect_staff_columns(
    'reply', 'replied_by_staff_id', 'replied_at',
    'organization_id', 'customer_id', 'product_id');

drop trigger if exists protect_cols on public.transactions;
create trigger protect_cols before update on public.transactions
  for each row execute function public.protect_staff_columns(
    'organization_id', 'record_number', 'channel', 'customer_id', 'staff_id', 'date',
    'subtotal', 'discount', 'shipping_fee', 'tax', 'total', 'payment_method',
    'courier', 'tracking_number', 'tracking_stage', 'shipped_at', 'delivered_at',
    'void_reason', 'delivery_address', 'delivery_city', 'delivery_province',
    'contact_number');

drop trigger if exists protect_cols on public.organizations;
create trigger protect_cols before update on public.organizations
  for each row execute function public.protect_super_columns('slug', 'status');

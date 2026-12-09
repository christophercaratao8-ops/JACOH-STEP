-- =====================================================================
-- FIFO Inventory Batches Migration (CREATE / ALTER / INSERT only)
-- Do NOT execute until confirmed. No DROP, TRUNCATE, or DELETE.
-- =====================================================================

-- 1. Create inventory_batches table
create table if not exists public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  batch_code text not null,
  date_received timestamptz not null default now(),
  initial_qty int not null check (initial_qty >= 0),
  remaining_qty int not null check (remaining_qty >= 0),
  unit_cost numeric(12, 2) default 0,
  source_stock_received_id uuid null references public.stock_received (id) on delete set null,
  is_test boolean default false,
  created_at timestamptz default now()
);

create index if not exists inventory_batches_fifo_idx
  on public.inventory_batches (variant_id, date_received);

create index if not exists inventory_batches_org_idx
  on public.inventory_batches (organization_id);

-- 2. Enable RLS scoped by organization_id (matching policies.sql)
alter table public.inventory_batches enable row level security;

create policy "super admin all" on public.inventory_batches
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

create policy "members read inventory batches" on public.inventory_batches
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy "owner writes inventory batches" on public.inventory_batches
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

-- 3. Opening balance (idempotent: skips any variant that already has an OPENING batch)
insert into public.inventory_batches (
  organization_id,
  variant_id,
  batch_code,
  date_received,
  initial_qty,
  remaining_qty,
  unit_cost,
  is_test
)
select
  v.organization_id,
  v.id,
  'OPENING-' || v.sku,
  '2025-12-01T00:00:00Z'::timestamptz,
  v.stock_qty,
  v.stock_qty,
  coalesce(p.cost_price, 0),
  false
from public.product_variants v
join public.products p on p.id = v.product_id
where v.stock_qty > 0
  and not exists (
    select 1
      from public.inventory_batches b
     where b.variant_id = v.id
       and b.batch_code like 'OPENING-%'
  );

-- 4. Keep product_variants.stock_qty synced with SUM(remaining_qty)
create or replace function public.sync_variant_stock_from_batches()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_variant_id uuid;
begin
  v_variant_id := coalesce(new.variant_id, old.variant_id);
  update public.product_variants
     set stock_qty = coalesce(
       (select sum(remaining_qty) from public.inventory_batches where variant_id = v_variant_id),
       0
     )
   where id = v_variant_id;
  return null;
end $$;

create trigger trg_sync_variant_stock_from_batches
  after insert or update or delete on public.inventory_batches
  for each row
  execute function public.sync_variant_stock_from_batches();

-- 5. Validation queries
select
  (select coalesce(sum(stock_qty), 0) from public.product_variants) as sum_stock_qty_variants,
  (select coalesce(sum(remaining_qty), 0) from public.inventory_batches) as sum_remaining_qty_batches,
  (select count(*) from public.inventory_batches where batch_code like 'OPENING-%') as opening_batches_created,
  (select count(*) from public.product_variants where stock_qty = 0) as zero_stock_variants;

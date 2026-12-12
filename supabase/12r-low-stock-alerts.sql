-- =====================================================================
-- 12r: Shared Low-Stock View (security_invoker) + admin_stock_alerts
-- Note: sync_variant_stock_alert and triggers are limited to JACOH STEP
-- (00000000-0000-4000-8000-000000000001) on purpose.
-- =====================================================================

begin;

create index if not exists inventory_batches_variant_id_idx
  on public.inventory_batches (variant_id);

-- 1. Shared stock status view (security_invoker = true so RLS applies)
create or replace view public.v_variant_stock_status
with (security_invoker = true) as
select
  v.id as variant_id,
  v.organization_id,
  v.product_id,
  v.sku,
  v.size,
  v.color,
  coalesce((
    select sum(b.remaining_qty)::int
      from public.inventory_batches b
     where b.variant_id = v.id
       and b.organization_id = v.organization_id
  ), 0) as on_hand,
  case
    when (o.settings->>'lowStockThreshold') ~ '^[0-9]+$'
     and (o.settings->>'lowStockThreshold')::int >= 1
    then (o.settings->>'lowStockThreshold')::int
    else 5
  end as threshold,
  case
    when coalesce((
      select sum(b.remaining_qty)::int
        from public.inventory_batches b
       where b.variant_id = v.id
         and b.organization_id = v.organization_id
    ), 0) = 0 then 'Out of stock'
    when coalesce((
      select sum(b.remaining_qty)::int
        from public.inventory_batches b
       where b.variant_id = v.id
         and b.organization_id = v.organization_id
    ), 0) <= (
      case
        when (o.settings->>'lowStockThreshold') ~ '^[0-9]+$'
         and (o.settings->>'lowStockThreshold')::int >= 1
        then (o.settings->>'lowStockThreshold')::int
        else 5
      end
    ) then 'Low stock'
    else 'In stock'
  end as stock_state
from public.product_variants v
join public.organizations o on o.id = v.organization_id;

grant select on public.v_variant_stock_status to authenticated;

-- 2. admin_stock_alerts table
create table if not exists public.admin_stock_alerts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  state text not null check (state in ('Low stock', 'Out of stock')),
  on_hand int not null,
  read_by uuid[] not null default '{}',
  cleared_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists admin_stock_alerts_one_active_idx
  on public.admin_stock_alerts (variant_id)
  where cleared_at is null;

alter table public.admin_stock_alerts enable row level security;

revoke insert, update, delete on public.admin_stock_alerts from authenticated, anon;
grant select on public.admin_stock_alerts to authenticated;

drop policy if exists "org members read stock alerts" on public.admin_stock_alerts;
create policy "org members read stock alerts"
  on public.admin_stock_alerts
  for select
  to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());

-- 3. Mark alert as read per user (security definer)
create or replace function public.mark_stock_alert_read(p_alert_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
begin
  select organization_id into v_org_id from public.admin_stock_alerts where id = p_alert_id;
  if v_org_id is null then return; end if;
  if not public.is_org_member(v_org_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;
  update public.admin_stock_alerts
     set read_by = array_append(read_by, auth.uid())
   where id = p_alert_id
     and not (auth.uid() = any(read_by));
end $$;

revoke execute on function public.mark_stock_alert_read(uuid) from public, anon;
grant execute on function public.mark_stock_alert_read(uuid) to authenticated;

-- 4. Sync alert for a variant (security definer, limited to JACOH STEP on purpose)
create or replace function public.sync_variant_stock_alert(p_variant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_on_hand int;
  v_thresh int;
  v_new_state text;
  v_active public.admin_stock_alerts%rowtype;
begin
  select v.organization_id,
         coalesce((select sum(b.remaining_qty)::int from public.inventory_batches b where b.variant_id = v.id), 0),
         case
           when (o.settings->>'lowStockThreshold') ~ '^[0-9]+$'
            and (o.settings->>'lowStockThreshold')::int >= 1
           then (o.settings->>'lowStockThreshold')::int
           else 5
         end
    into v_org_id, v_on_hand, v_thresh
    from public.product_variants v
    join public.organizations o on o.id = v.organization_id
   where v.id = p_variant_id;

  if v_org_id <> '00000000-0000-4000-8000-000000000001'::uuid then
    return;
  end if;

  if v_on_hand = 0 then
    v_new_state := 'Out of stock';
  elsif v_on_hand <= v_thresh then
    v_new_state := 'Low stock';
  else
    v_new_state := null;
  end if;

  select * into v_active
    from public.admin_stock_alerts
   where variant_id = p_variant_id and cleared_at is null
   limit 1;

  if v_new_state is null then
    if v_active.id is not null then
      update public.admin_stock_alerts set cleared_at = now() where id = v_active.id;
    end if;
  else
    if v_active.id is null then
      insert into public.admin_stock_alerts (organization_id, variant_id, state, on_hand)
      values (v_org_id, p_variant_id, v_new_state, v_on_hand)
      on conflict (variant_id) where cleared_at is null do nothing;
    elsif v_active.state is distinct from v_new_state then
      update public.admin_stock_alerts set cleared_at = now() where id = v_active.id;
      insert into public.admin_stock_alerts (organization_id, variant_id, state, on_hand)
      values (v_org_id, p_variant_id, v_new_state, v_on_hand)
      on conflict (variant_id) where cleared_at is null do nothing;
    elsif v_active.on_hand is distinct from v_on_hand then
      update public.admin_stock_alerts set on_hand = v_on_hand where id = v_active.id;
    end if;
  end if;
end $$;

revoke execute on function public.sync_variant_stock_alert(uuid) from public, anon, authenticated;

-- 5. Trigger on inventory_batches
create or replace function public.trg_fn_sync_stock_alert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sync_variant_stock_alert(coalesce(new.variant_id, old.variant_id));
  return coalesce(new, old);
end $$;

revoke execute on function public.trg_fn_sync_stock_alert() from public, anon, authenticated;

drop trigger if exists trg_sync_stock_alert on public.inventory_batches;
create trigger trg_sync_stock_alert
  after insert or update of remaining_qty or delete on public.inventory_batches
  for each row
  execute function public.trg_fn_sync_stock_alert();

-- 6. Trigger on organizations.settings (recalculate when lowStockThreshold changes)
create or replace function public.trg_fn_recalc_org_stock_alerts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vid uuid;
begin
  if new.id = '00000000-0000-4000-8000-000000000001'::uuid
     and (old.settings->>'lowStockThreshold' is distinct from new.settings->>'lowStockThreshold') then
    for v_vid in
      select id from public.product_variants where organization_id = new.id
    loop
      perform public.sync_variant_stock_alert(v_vid);
    end loop;
  end if;
  return new;
end $$;

revoke execute on function public.trg_fn_recalc_org_stock_alerts() from public, anon, authenticated;

drop trigger if exists trg_recalc_org_stock_alerts on public.organizations;
create trigger trg_recalc_org_stock_alerts
  after update of settings on public.organizations
  for each row
  execute function public.trg_fn_recalc_org_stock_alerts();

-- 7. One-time backfill for current Low/Out variants in JACOH STEP
insert into public.admin_stock_alerts (organization_id, variant_id, state, on_hand)
select organization_id, variant_id, stock_state, on_hand
  from public.v_variant_stock_status
 where organization_id = '00000000-0000-4000-8000-000000000001'::uuid
   and stock_state in ('Low stock', 'Out of stock')
on conflict (variant_id) where cleared_at is null do nothing;

commit;

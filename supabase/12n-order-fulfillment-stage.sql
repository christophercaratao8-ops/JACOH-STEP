-- =====================================================================
-- 12n: JACOH STEP fulfillment_stage, order_status_map, advance_order_stage
-- =====================================================================

begin;

-- 1. Add nullable fulfillment_stage column
alter table public.transactions
  add column if not exists fulfillment_stage text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'transactions_fulfillment_stage_check'
  ) then
    alter table public.transactions
      add constraint transactions_fulfillment_stage_check
      check (
        fulfillment_stage is null
        or (status = 'Pending' and fulfillment_stage = 'Placed')
        or (status = 'Processing' and fulfillment_stage in ('Packed', 'Shipped'))
        or (status = 'Completed' and fulfillment_stage = 'Delivered')
        or (status in ('Cancelled', 'Refunded'))
      ) not valid;
  end if;
end $$;

-- 2. Backfill JACOH STEP online orders only (idempotent)
update public.transactions
   set fulfillment_stage = case
     when status = 'Pending' then 'Placed'
     when status = 'Processing' then 'Packed'
     when status = 'Completed' then 'Delivered'
   end
 where organization_id = '00000000-0000-4000-8000-000000000001'::uuid
   and channel = 'online-order'
   and status in ('Pending', 'Processing', 'Completed')
   and fulfillment_stage is null;

-- 3. Canonical mapping view
create or replace view public.order_status_map as
select
  t.id,
  t.organization_id,
  t.channel,
  t.status as stored_status,
  t.fulfillment_stage,
  case
    when t.status in ('Pending', 'Processing', 'Completed', 'Cancelled', 'Refunded') then t.status
    else t.status
  end as canonical_status
from public.transactions t;

-- 4. advance_order_stage RPC
create or replace function public.advance_order_stage(
  p_order_id uuid,
  p_next_stage text,
  p_courier text default null,
  p_tracking_number text default null
) returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.transactions%rowtype;
  v_cur_stage text;
  v_next_status text;
  v_staff_id uuid;
  v_role text := 'staff';
begin
  select * into v_tx from public.transactions where id = p_order_id for update;
  if v_tx.id is null then
    raise exception 'Order not found.';
  end if;
  if not public.is_org_member(v_tx.organization_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;

  v_cur_stage := coalesce(
    v_tx.fulfillment_stage,
    case
      when v_tx.status = 'Pending' then 'Placed'
      when v_tx.status = 'Processing' then 'Packed'
      when v_tx.status = 'Completed' then 'Delivered'
    end
  );

  if v_cur_stage = 'Placed' and p_next_stage = 'Packed' then
    v_next_status := 'Processing';
  elsif v_cur_stage = 'Packed' and p_next_stage = 'Shipped' then
    if trim(coalesce(p_courier, v_tx.courier, '')) = '' then
      raise exception 'Courier is required to mark as Shipped.';
    end if;
    v_next_status := 'Processing';
  elsif v_cur_stage = 'Shipped' and p_next_stage = 'Delivered' then
    v_next_status := 'Completed';
  else
    raise exception 'Invalid move from % to %.', coalesce(v_cur_stage, v_tx.status), p_next_stage;
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = v_tx.organization_id
   limit 1;
  if public.is_org_owner(v_tx.organization_id) then
    v_role := 'owner';
  end if;

  update public.transactions
     set status = v_next_status,
         fulfillment_stage = p_next_stage,
         courier = coalesce(nullif(trim(p_courier), ''), courier),
         tracking_number = coalesce(nullif(trim(p_tracking_number), ''), tracking_number),
         shipped_at = case when p_next_stage = 'Shipped' then coalesce(shipped_at, now()) else shipped_at end,
         delivered_at = case when p_next_stage = 'Delivered' then coalesce(delivered_at, now()) else delivered_at end
   where id = v_tx.id
   returning * into v_tx;

  insert into public.order_status_history (
    organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
  ) values (
    v_tx.organization_id, v_tx.id, v_next_status, v_staff_id, v_role,
    'Stage moved to ' || p_next_stage
  );

  return v_tx;
end $$;

revoke execute on function public.advance_order_stage(uuid, text, text, text) from anon;

-- 5. Block direct browser updates of status or fulfillment_stage (JACOH STEP only)
create or replace function public.guard_jacoh_status_stage_direct()
returns trigger
language plpgsql
as $$
begin
  if new.organization_id = '00000000-0000-4000-8000-000000000001'::uuid
     and current_user <> 'postgres' then
    if (new.status is distinct from old.status) or (new.fulfillment_stage is distinct from old.fulfillment_stage) then
      raise exception 'Use advance_order_stage or cancel_order to change order status.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_jacoh_status_stage_direct on public.transactions;
create trigger trg_guard_jacoh_status_stage_direct
  before update on public.transactions
  for each row
  execute function public.guard_jacoh_status_stage_direct();

-- 6. Extend notify_jacoh_order_status to fire on status OR fulfillment_stage change (once)
create or replace function public.notify_jacoh_order_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_label text;
begin
  if new.organization_id = '00000000-0000-4000-8000-000000000001'::uuid
     and new.channel = 'online-order'
     and new.customer_id is not null
     and new.status <> 'Refunded'
     and ((old.status is distinct from new.status) or (old.fulfillment_stage is distinct from new.fulfillment_stage)) then
    v_label := coalesce(new.fulfillment_stage, new.status);
    insert into public.customer_notifications (customer_id, organization_id, transaction_id, title, body)
    values (
      new.customer_id,
      new.organization_id,
      new.id,
      'Order ' || coalesce(new.record_number, left(new.id::text, 8)) || ' ' || v_label,
      'Your order status is now ' || v_label || '.'
    );
  end if;
  return new;
end $$;

drop trigger if exists trg_notify_jacoh_order_status on public.transactions;
create trigger trg_notify_jacoh_order_status
  after update of status, fulfillment_stage on public.transactions
  for each row
  execute function public.notify_jacoh_order_status();

commit;

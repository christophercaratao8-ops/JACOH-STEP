-- =====================================================================
-- 12j: Stock Order Receive & Cancel RPCs
-- =====================================================================

begin;

alter table public.stock_order_items
  add column if not exists unit_cost numeric(12, 2);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'stock_order_items_unit_cost_pos'
  ) then
    alter table public.stock_order_items
      add constraint stock_order_items_unit_cost_pos check (unit_cost > 0) not valid;
  end if;
end $$;

alter table public.stock_orders
  add column if not exists created_by uuid references auth.users(id) default auth.uid(),
  add column if not exists created_by_role text,
  add column if not exists received_by uuid references auth.users(id),
  add column if not exists received_by_role text,
  add column if not exists cancel_reason text,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references auth.users(id),
  add column if not exists cancelled_by_role text;

create or replace function public.receive_stock_order(p_order_id uuid)
returns public.stock_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.stock_orders%rowtype;
  v_item record;
  v_rec_id uuid;
  v_count int := 0;
  v_role text := 'staff';
begin
  select * into v_order from public.stock_orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'Stock order not found.'; end if;
  if not public.is_org_member(v_order.organization_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;
  if v_order.status <> 'Ordered' then
    raise exception 'Only Ordered stock orders can be received.';
  end if;
  if public.is_org_owner(v_order.organization_id) then v_role := 'owner'; end if;

  for v_item in
    select * from public.stock_order_items where stock_order_id = v_order.id
  loop
    v_count := v_count + 1;
    if coalesce(v_item.unit_cost, 0) <= 0 then
      raise exception 'Unit cost must be greater than 0 for all items.';
    end if;

    insert into public.stock_received (
      organization_id, stock_order_id, variant_id, supplier_id,
      courier, tracking_number, quantity_received, date_received, reference
    ) values (
      v_order.organization_id, v_order.id, v_item.variant_id, v_order.supplier_id,
      v_order.courier, v_order.tracking_number, v_item.ordered_qty, now(), v_order.po_number
    ) returning id into v_rec_id;

    insert into public.inventory_batches (
      organization_id, variant_id, batch_code, date_received,
      initial_qty, remaining_qty, unit_cost, source_stock_received_id
    ) values (
      v_order.organization_id, v_item.variant_id,
      'RCV-' || coalesce(v_order.po_number, left(v_order.id::text, 8)),
      now(), v_item.ordered_qty, v_item.ordered_qty, v_item.unit_cost, v_rec_id
    );

    update public.stock_order_items
       set received_qty = ordered_qty
     where id = v_item.id;
  end loop;

  if v_count = 0 then
    raise exception 'Cannot receive a stock order with 0 items.';
  end if;

  update public.stock_orders
     set status = 'Received',
         received_at = now(),
         received_by = auth.uid(),
         received_by_role = v_role
   where id = v_order.id
   returning * into v_order;

  insert into public.stock_order_history (
    organization_id, stock_order_id, status, note
  ) values (
    v_order.organization_id, v_order.id, 'Received', 'Stock order received'
  );

  return v_order;
end $$;

create or replace function public.cancel_stock_order(p_order_id uuid, p_reason text)
returns public.stock_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.stock_orders%rowtype;
  v_role text := 'staff';
begin
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Cancel reason is required.';
  end if;
  select * into v_order from public.stock_orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'Stock order not found.'; end if;
  if not public.is_org_member(v_order.organization_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;
  if v_order.status not in ('Draft', 'Ordered') then
    raise exception 'Only Draft or Ordered stock orders can be cancelled.';
  end if;
  if public.is_org_owner(v_order.organization_id) then v_role := 'owner'; end if;

  update public.stock_orders
     set status = 'Cancelled',
         cancel_reason = trim(p_reason),
         cancelled_at = now(),
         cancelled_by = auth.uid(),
         cancelled_by_role = v_role
   where id = v_order.id
   returning * into v_order;

  insert into public.stock_order_history (
    organization_id, stock_order_id, status, note
  ) values (
    v_order.organization_id, v_order.id, 'Cancelled', trim(p_reason)
  );

  return v_order;
end $$;

revoke execute on function public.receive_stock_order(uuid) from anon;
revoke execute on function public.cancel_stock_order(uuid, text) from anon;

commit;

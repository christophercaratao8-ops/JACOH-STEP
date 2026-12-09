-- =====================================================================
-- 12: Suppliers, Low-Stock Alerts, & Receive Stock (FIFO Batches)
-- =====================================================================

-- 1. Security: revoke direct execute on deduct_stock_fifo
revoke execute on function public.deduct_stock_fifo(uuid, int, uuid) from public, anon, authenticated;

-- 1b. Add FOR UPDATE to request_refund transaction select
create or replace function public.request_refund(
  p_transaction_id uuid,
  p_amount numeric,
  p_reason text
) returns public.refunds
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.transactions%rowtype;
  v_refund public.refunds%rowtype;
  v_approved_total numeric(12, 2);
  v_staff_id uuid;
  v_role text := 'staff';
begin
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Refund reason is required.';
  end if;

  select * into v_tx
    from public.transactions
   where id = p_transaction_id
   for update;

  if v_tx.id is null then
    raise exception 'Transaction not found.';
  end if;

  if not public.is_org_member(v_tx.organization_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;

  if exists (
    select 1
      from public.refunds r
     where r.transaction_id = v_tx.id
       and r.status in ('Pending', 'Approved')
  ) then
    raise exception 'A Pending or Approved refund already exists for this order.';
  end if;

  if v_tx.status <> 'Completed' then
    raise exception 'Only Completed orders can be refunded.';
  end if;

  select coalesce(sum(r.amount), 0)
    into v_approved_total
    from public.refunds r
   where r.transaction_id = v_tx.id
     and r.status = 'Approved';

  if p_amount is null or p_amount <= 0 or (v_approved_total + p_amount) > v_tx.total then
    raise exception 'Refund amount must be positive and total refunded cannot exceed order total.';
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = v_tx.organization_id
   limit 1;

  if public.is_org_owner(v_tx.organization_id) then
    v_role := 'owner';
  end if;

  insert into public.refunds (
    organization_id, transaction_id, amount, reason, status, requested_by
  ) values (
    v_tx.organization_id, v_tx.id, p_amount, trim(p_reason), 'Pending', auth.uid()
  ) returning * into v_refund;

  insert into public.order_status_history (
    organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
  ) values (
    v_tx.organization_id, v_tx.id, 'Completed', v_staff_id, v_role,
    'Refund requested: ' || trim(p_reason) || ' (' || to_char(p_amount, 'FM999999990.00') || ')'
  );

  return v_refund;
end $$;

-- 2. Suppliers columns
alter table public.suppliers
  add column if not exists contact_person text not null default '',
  add column if not exists phone text not null default '',
  add column if not exists email text not null default '',
  add column if not exists address text not null default '',
  add column if not exists is_test boolean not null default false;

-- 3. Receive stock (owner only, FIFO batch + stock_received + stock_movements)
create or replace function public.receive_stock(
  p_variant_id uuid,
  p_qty int,
  p_unit_cost numeric,
  p_supplier_id uuid default null,
  p_reference text default ''
) returns public.inventory_batches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_variant public.product_variants%rowtype;
  v_staff_id uuid;
  v_rec_id uuid;
  v_seq int;
  v_batch public.inventory_batches%rowtype;
begin
  if p_qty is null or p_qty <= 0 then
    raise exception 'Quantity must be positive.';
  end if;

  if p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'Unit cost cannot be negative.';
  end if;

  select * into v_variant
    from public.product_variants
   where id = p_variant_id
   for update;

  if v_variant.id is null then
    raise exception 'Variant not found.';
  end if;

  if not public.is_org_owner(v_variant.organization_id) and not public.is_super_admin() then
    raise exception 'Only the organization owner can receive stock.';
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = v_variant.organization_id
   limit 1;

  insert into public.stock_received (
    organization_id, variant_id, supplier_id, quantity_received, date_received, reference
  ) values (
    v_variant.organization_id, v_variant.id, p_supplier_id, p_qty, now(), coalesce(p_reference, '')
  ) returning id into v_rec_id;

  select count(*) + 1 into v_seq
    from public.inventory_batches
   where organization_id = v_variant.organization_id
     and batch_code like 'RCV-' || to_char(now(), 'YYYYMMDD') || '-%';

  insert into public.inventory_batches (
    organization_id, variant_id, batch_code, date_received,
    initial_qty, remaining_qty, unit_cost, source_stock_received_id
  ) values (
    v_variant.organization_id,
    v_variant.id,
    'RCV-' || to_char(now(), 'YYYYMMDD') || '-' || v_seq::text,
    now(),
    p_qty,
    p_qty,
    p_unit_cost,
    v_rec_id
  ) returning * into v_batch;

  insert into public.stock_movements (
    organization_id, variant_id, type, qty, staff_id, supplier_id, note
  ) values (
    v_variant.organization_id,
    v_variant.id,
    'restock',
    p_qty,
    v_staff_id,
    p_supplier_id,
    'Stock received: ' || coalesce(nullif(trim(p_reference), ''), v_batch.batch_code)
  );

  return v_batch;
end $$;

-- 8. Seed 4 test suppliers (is_test = true) linked to existing brands
do $$
declare
  v_org_id uuid := '00000000-0000-4000-8000-000000000001';
  v_s1 uuid;
  v_s2 uuid;
  v_s3 uuid;
  v_s4 uuid;
  v_brand record;
  v_idx int := 0;
begin
  if not exists (select 1 from public.suppliers where organization_id = v_org_id and is_test = true) then
    insert into public.suppliers (organization_id, name, usual_courier, contact_person, phone, email, address, is_test)
    values (v_org_id, 'Manila Footwear Distributors', 'J&T Express', 'Marco Santos', '+639171110001', 'marco@manilafootwear.ph', 'Makati City, Metro Manila', true)
    returning id into v_s1;

    insert into public.suppliers (organization_id, name, usual_courier, contact_person, phone, email, address, is_test)
    values (v_org_id, 'Cebu Athletic Supply', 'LBC Express', 'Elena Reyes', '+639171110002', 'elena@cebuathletic.ph', 'Cebu City, Cebu', true)
    returning id into v_s2;

    insert into public.suppliers (organization_id, name, usual_courier, contact_person, phone, email, address, is_test)
    values (v_org_id, 'Metro Sole Trading', 'Ninja Van', 'Paolo Cruz', '+639171110003', 'paolo@metrosole.ph', 'Quezon City, Metro Manila', true)
    returning id into v_s3;

    insert into public.suppliers (organization_id, name, usual_courier, contact_person, phone, email, address, is_test)
    values (v_org_id, 'Luzon Trail Imports', 'Flash Express', 'Carla Mendoza', '+639171110004', 'carla@luzontrail.ph', 'Pasig City, Metro Manila', true)
    returning id into v_s4;

    for v_brand in
      select id from public.brands where organization_id = v_org_id order by name asc
    loop
      v_idx := v_idx + 1;
      insert into public.supplier_brands (organization_id, supplier_id, brand_id)
      values (
        v_org_id,
        case ((v_idx - 1) % 4)
          when 0 then v_s1
          when 1 then v_s2
          when 2 then v_s3
          else v_s4
        end,
        v_brand.id
      )
      on conflict do nothing;
    end loop;
  end if;
end $$;

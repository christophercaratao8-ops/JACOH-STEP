-- =====================================================================
-- Order Lifecycle Migration (FIFO batches, Cancel, Refund)
-- Do NOT execute until confirmed. No DROP TABLE, TRUNCATE, or DELETE.
-- =====================================================================

-- 1. Unify transaction statuses: Pending, Processing, Completed, Cancelled, Refunded
alter table public.transactions
  drop constraint if exists transactions_status_check;

alter table public.transactions
  add constraint transactions_status_check
  check (status in ('Pending', 'Processing', 'Completed', 'Cancelled', 'Refunded'));

-- 2. New tables: transaction_item_batches & refunds
create table if not exists public.transaction_item_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  transaction_item_id uuid not null references public.transaction_items (id) on delete cascade,
  batch_id uuid not null references public.inventory_batches (id) on delete restrict,
  qty int not null check (qty > 0),
  created_at timestamptz not null default now()
);

create index if not exists transaction_item_batches_item_idx
  on public.transaction_item_batches (transaction_item_id);

create index if not exists transaction_item_batches_batch_idx
  on public.transaction_item_batches (batch_id);

alter table public.transaction_item_batches enable row level security;

drop policy if exists "super admin all" on public.transaction_item_batches;
create policy "super admin all" on public.transaction_item_batches
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "members read transaction item batches" on public.transaction_item_batches;
create policy "members read transaction item batches" on public.transaction_item_batches
  for select to authenticated
  using (public.is_org_member(organization_id));

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  reason text not null,
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected')),
  requested_by uuid references auth.users (id) on delete set null,
  requested_at timestamptz not null default now(),
  processed_by uuid references auth.users (id) on delete set null,
  processed_at timestamptz
);

create index if not exists refunds_org_tx_idx
  on public.refunds (organization_id, transaction_id);

alter table public.refunds enable row level security;

drop policy if exists "super admin all" on public.refunds;
create policy "super admin all" on public.refunds
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "members read refunds" on public.refunds;
create policy "members read refunds" on public.refunds
  for select to authenticated
  using (public.is_org_member(organization_id));

-- 3. FIFO deduction helper
create or replace function public.deduct_stock_fifo(
  p_variant_id uuid,
  p_qty int,
  p_transaction_item_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_needed int := p_qty;
  v_take int;
  v_batch record;
  v_item record;
begin
  if p_qty is null or p_qty <= 0 then
    raise exception 'Quantity must be positive.';
  end if;

  select ti.id, ti.organization_id, ti.transaction_id
    into v_item
    from public.transaction_items ti
   where ti.id = p_transaction_item_id;

  if v_item.id is null then
    raise exception 'Transaction item not found.';
  end if;

  for v_batch in
    select id, remaining_qty
      from public.inventory_batches
     where variant_id = p_variant_id
       and organization_id = v_item.organization_id
       and remaining_qty > 0
     order by date_received asc, id asc
     for update
  loop
    exit when v_needed <= 0;

    v_take := least(v_needed, v_batch.remaining_qty);

    update public.inventory_batches
       set remaining_qty = remaining_qty - v_take
     where id = v_batch.id;

    insert into public.transaction_item_batches (
      organization_id, transaction_item_id, batch_id, qty
    ) values (
      v_item.organization_id, p_transaction_item_id, v_batch.id, v_take
    );

    insert into public.stock_movements (
      organization_id, variant_id, type, qty, transaction_id, note
    ) values (
      v_item.organization_id, p_variant_id, 'sale', -v_take, v_item.transaction_id, 'FIFO batch deduction'
    );

    v_needed := v_needed - v_take;
  end loop;

  if v_needed > 0 then
    raise exception 'Insufficient stock in inventory batches for variant % (short by %).', p_variant_id, v_needed;
  end if;
end $$;

-- 4. Replace place_online_order (FIFO, no direct stock_qty update, no tax)
create or replace function public.place_online_order(
  p_org_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_courier text,
  p_delivery_address text,
  p_delivery_city text,
  p_delivery_province text,
  p_contact_number text,
  p_discount numeric default 0
) returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer_id uuid;
  v_org public.organizations%rowtype;
  v_item jsonb;
  v_variant public.product_variants%rowtype;
  v_product public.products%rowtype;
  v_qty int;
  v_subtotal numeric(12, 2) := 0;
  v_shipping numeric(12, 2) := 0;
  v_total numeric(12, 2) := 0;
  v_seq int;
  v_tx public.transactions%rowtype;
  v_tx_item_id uuid;
begin
  select id into v_customer_id
    from public.customers
   where profile_id = auth.uid() and organization_id = p_org_id and status = 'active'
   limit 1;
  if v_customer_id is null then
    raise exception 'Customer record not found for this organization.';
  end if;

  select * into v_org from public.organizations where id = p_org_id and status = 'active';
  if v_org.id is null then
    raise exception 'Organization is unavailable.';
  end if;

  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Add at least one item.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::int;
    if v_qty is null or v_qty < 1 then
      raise exception 'Invalid item quantity.';
    end if;
    select * into v_variant
      from public.product_variants
     where id = (v_item ->> 'variant_id')::uuid and organization_id = p_org_id;
    if v_variant.id is null then
      raise exception 'Variant not found.';
    end if;
    select * into v_product
      from public.products
     where id = v_variant.product_id and status = 'active';
    if v_product.id is null then
      raise exception 'Product is unavailable.';
    end if;
    v_subtotal := v_subtotal + (v_product.price * v_qty);
  end loop;

  if p_discount < 0 or p_discount > v_subtotal then
    raise exception 'Invalid discount.';
  end if;

  select count(*) + 1 into v_seq
    from public.transactions
   where organization_id = p_org_id and channel = 'online-order';

  v_total := v_subtotal - p_discount + v_shipping;

  insert into public.transactions (
    organization_id, record_number, channel, customer_id, subtotal, discount,
    shipping_fee, tax, total, payment_method, status, delivery_address,
    delivery_city, delivery_province, contact_number, courier
  ) values (
    p_org_id, 'ORD-' || lpad(v_seq::text, 4, '0'), 'online-order', v_customer_id,
    v_subtotal, p_discount, v_shipping, 0, v_total, p_payment_method, 'Pending',
    p_delivery_address, p_delivery_city, p_delivery_province, p_contact_number, p_courier
  ) returning * into v_tx;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::int;
    select * into v_variant from public.product_variants where id = (v_item ->> 'variant_id')::uuid;
    select * into v_product from public.products where id = v_variant.product_id;

    insert into public.transaction_items (organization_id, transaction_id, variant_id, qty, unit_price)
    values (p_org_id, v_tx.id, v_variant.id, v_qty, v_product.price)
    returning id into v_tx_item_id;

    perform public.deduct_stock_fifo(v_variant.id, v_qty, v_tx_item_id);
  end loop;

  insert into public.order_status_history (organization_id, transaction_id, status, changed_by_role, note)
  values (p_org_id, v_tx.id, 'Pending', 'customer', 'Order placed');

  return v_tx;
end $$;

-- 5. Replace record_walk_in_sale (FIFO, no direct stock_qty update, no tax)
create or replace function public.record_walk_in_sale(
  p_org_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_customer_id uuid default null,
  p_walk_in_name text default '',
  p_discount numeric default 0
) returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff_id uuid;
  v_item jsonb;
  v_variant public.product_variants%rowtype;
  v_product public.products%rowtype;
  v_qty int;
  v_subtotal numeric(12, 2) := 0;
  v_total numeric(12, 2) := 0;
  v_seq int;
  v_tx public.transactions%rowtype;
  v_tx_item_id uuid;
begin
  if not public.is_org_member(p_org_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = p_org_id
   limit 1;

  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Add at least one item.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::int;
    if v_qty is null or v_qty < 1 then
      raise exception 'Invalid item quantity.';
    end if;
    select * into v_variant
      from public.product_variants
     where id = (v_item ->> 'variant_id')::uuid and organization_id = p_org_id;
    if v_variant.id is null then
      raise exception 'Variant not found.';
    end if;
    select * into v_product from public.products where id = v_variant.product_id;
    v_subtotal := v_subtotal + (v_product.price * v_qty);
  end loop;

  if p_discount < 0 or p_discount > v_subtotal then
    raise exception 'Invalid discount.';
  end if;

  select count(*) + 1 into v_seq
    from public.transactions
   where organization_id = p_org_id and channel = 'walk-in-sale';

  v_total := v_subtotal - p_discount;

  insert into public.transactions (
    organization_id, record_number, channel, customer_id, walk_in_name, staff_id,
    subtotal, discount, shipping_fee, tax, total, payment_method, status
  ) values (
    p_org_id, 'SAL-' || lpad(v_seq::text, 4, '0'), 'walk-in-sale', p_customer_id,
    coalesce(p_walk_in_name, ''), v_staff_id, v_subtotal, p_discount, 0, 0,
    v_total, p_payment_method, 'Completed'
  ) returning * into v_tx;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::int;
    select * into v_variant from public.product_variants where id = (v_item ->> 'variant_id')::uuid;
    select * into v_product from public.products where id = v_variant.product_id;

    insert into public.transaction_items (organization_id, transaction_id, variant_id, qty, unit_price)
    values (p_org_id, v_tx.id, v_variant.id, v_qty, v_product.price)
    returning id into v_tx_item_id;

    perform public.deduct_stock_fifo(v_variant.id, v_qty, v_tx_item_id);
  end loop;

  insert into public.order_status_history (organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note)
  values (p_org_id, v_tx.id, 'Completed', v_staff_id, 'staff', 'Walk-in sale');

  return v_tx;
end $$;

-- 6. cancel_order: Pending/Processing for staff/owner; Pending only for owning customer
create or replace function public.cancel_order(
  p_transaction_id uuid,
  p_reason text
) returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.transactions%rowtype;
  v_staff_id uuid;
  v_is_customer_owner boolean := false;
  v_role text := 'staff';
  v_rec record;
begin
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Cancellation reason is required.';
  end if;

  select * into v_tx
    from public.transactions
   where id = p_transaction_id
   for update;

  if v_tx.id is null then
    raise exception 'Order not found.';
  end if;

  if v_tx.status = 'Cancelled' then
    raise exception 'Order is already cancelled.';
  end if;

  select exists (
    select 1
      from public.customers c
     where c.id = v_tx.customer_id
       and c.profile_id = auth.uid()
  ) into v_is_customer_owner;

  if public.is_org_member(v_tx.organization_id) or public.is_super_admin() then
    if v_tx.status not in ('Pending', 'Processing') then
      raise exception 'Only Pending or Processing orders can be cancelled.';
    end if;
    select id into v_staff_id
      from public.staff_members
     where profile_id = auth.uid() and organization_id = v_tx.organization_id
     limit 1;
    if public.is_org_owner(v_tx.organization_id) then
      v_role := 'owner';
    end if;
  elsif v_is_customer_owner then
    if v_tx.status <> 'Pending' then
      raise exception 'Customers can only cancel Pending orders.';
    end if;
    v_role := 'customer';
  else
    raise exception 'Access denied.';
  end if;

  for v_rec in
    select tib.batch_id, tib.qty, ti.variant_id
      from public.transaction_item_batches tib
      join public.transaction_items ti on ti.id = tib.transaction_item_id
     where ti.transaction_id = v_tx.id
  loop
    update public.inventory_batches
       set remaining_qty = remaining_qty + v_rec.qty
     where id = v_rec.batch_id;

    insert into public.stock_movements (
      organization_id, variant_id, type, qty, staff_id, transaction_id, note
    ) values (
      v_tx.organization_id, v_rec.variant_id, 'return', v_rec.qty, v_staff_id, v_tx.id,
      'Order cancelled: ' || trim(p_reason)
    );
  end loop;

  update public.transactions
     set status = 'Cancelled',
         cancel_reason = trim(p_reason)
   where id = v_tx.id
   returning * into v_tx;

  insert into public.order_status_history (
    organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
  ) values (
    v_tx.organization_id, v_tx.id, 'Cancelled', v_staff_id, v_role, trim(p_reason)
  );

  return v_tx;
end $$;

-- 7. request_refund: Completed only, no existing Pending/Approved refund, Approved total <= order total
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
begin
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Refund reason is required.';
  end if;

  select * into v_tx
    from public.transactions
   where id = p_transaction_id;

  if v_tx.id is null then
    raise exception 'Transaction not found.';
  end if;

  if not public.is_org_member(v_tx.organization_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;

  if v_tx.status <> 'Completed' then
    raise exception 'Only Completed orders can be refunded.';
  end if;

  if exists (
    select 1
      from public.refunds r
     where r.transaction_id = v_tx.id
       and r.status in ('Pending', 'Approved')
  ) then
    raise exception 'A Pending or Approved refund already exists for this order.';
  end if;

  select coalesce(sum(r.amount), 0)
    into v_approved_total
    from public.refunds r
   where r.transaction_id = v_tx.id
     and r.status = 'Approved';

  if p_amount is null or p_amount <= 0 or (v_approved_total + p_amount) > v_tx.total then
    raise exception 'Refund amount must be positive and total refunded cannot exceed order total.';
  end if;

  insert into public.refunds (
    organization_id, transaction_id, amount, reason, status, requested_by
  ) values (
    v_tx.organization_id, v_tx.id, p_amount, trim(p_reason), 'Pending', auth.uid()
  ) returning * into v_refund;

  return v_refund;
end $$;

-- 8. decide_refund: owner (org_admin) only
create or replace function public.decide_refund(
  p_refund_id uuid,
  p_approve boolean
) returns public.refunds
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refund public.refunds%rowtype;
  v_staff_id uuid;
begin
  select * into v_refund
    from public.refunds
   where id = p_refund_id
   for update;

  if v_refund.id is null then
    raise exception 'Refund request not found.';
  end if;

  if not public.is_org_owner(v_refund.organization_id) and not public.is_super_admin() then
    raise exception 'Only the organization owner can approve or reject refunds.';
  end if;

  if v_refund.status <> 'Pending' then
    raise exception 'Refund request has already been processed.';
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = v_refund.organization_id
   limit 1;

  update public.refunds
     set status = case when p_approve then 'Approved' else 'Rejected' end,
         processed_by = auth.uid(),
         processed_at = now()
   where id = v_refund.id
   returning * into v_refund;

  if p_approve then
    update public.transactions
       set status = 'Refunded'
     where id = v_refund.transaction_id;

    insert into public.order_status_history (
      organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
    ) values (
      v_refund.organization_id, v_refund.transaction_id, 'Refunded', v_staff_id, 'owner',
      'Refund approved (' || v_refund.amount::text || '): ' || v_refund.reason
    );
  end if;

  return v_refund;
end $$;

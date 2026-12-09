-- =====================================================================
-- PROPOSAL ONLY (Stage B) — NOT assumed to be run yet.
-- SECURITY DEFINER RPC functions for atomic order placement and
-- walk-in sales, including safe variant stock decrement.
-- =====================================================================

-- 1) Customer places an online order
create or replace function public.place_online_order(
  p_org_id uuid,
  p_items jsonb, -- [{ "variant_id": "...", "qty": 1 }]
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
  v_tax numeric(12, 2) := 0;
  v_total numeric(12, 2) := 0;
  v_seq int;
  v_tx public.transactions%rowtype;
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

  -- Validate stock & lock variant rows
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::int;
    if v_qty is null or v_qty < 1 then
      raise exception 'Invalid item quantity.';
    end if;
    select * into v_variant
      from public.product_variants
     where id = (v_item ->> 'variant_id')::uuid and organization_id = p_org_id
     for update;
    if v_variant.id is null or v_variant.stock_qty < v_qty then
      raise exception 'Insufficient stock for %.', coalesce(v_variant.sku, 'item');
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

  -- Sequence number per organization
  select count(*) + 1 into v_seq
    from public.transactions
   where organization_id = p_org_id and channel = 'online-order';

  v_tax := round(((v_subtotal - p_discount + v_shipping) * coalesce((v_org.settings ->> 'taxRate')::numeric, 12)) / 100.0, 2);
  v_total := v_subtotal - p_discount + v_shipping + v_tax;

  insert into public.transactions (
    organization_id, record_number, channel, customer_id, subtotal, discount,
    shipping_fee, tax, total, payment_method, status, delivery_address,
    delivery_city, delivery_province, contact_number, courier
  ) values (
    p_org_id, 'ORD-' || lpad(v_seq::text, 4, '0'), 'online-order', v_customer_id,
    v_subtotal, p_discount, v_shipping, v_tax, v_total, p_payment_method, 'Pending',
    p_delivery_address, p_delivery_city, p_delivery_province, p_contact_number, p_courier
  ) returning * into v_tx;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::int;
    select * into v_variant from public.product_variants where id = (v_item ->> 'variant_id')::uuid;
    select * into v_product from public.products where id = v_variant.product_id;

    update public.product_variants
       set stock_qty = stock_qty - v_qty
     where id = v_variant.id;

    insert into public.transaction_items (organization_id, transaction_id, variant_id, qty, unit_price)
    values (p_org_id, v_tx.id, v_variant.id, v_qty, v_product.price);

    insert into public.stock_movements (organization_id, variant_id, type, qty, transaction_id, note)
    values (p_org_id, v_variant.id, 'sale', -v_qty, v_tx.id, 'Order placed');
  end loop;

  insert into public.order_status_history (organization_id, transaction_id, status, changed_by_role, note)
  values (p_org_id, v_tx.id, 'Pending', 'customer', 'Order placed');

  return v_tx;
end $$;

-- 2) Staff/Owner records a walk-in sale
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
  v_org public.organizations%rowtype;
  v_item jsonb;
  v_variant public.product_variants%rowtype;
  v_product public.products%rowtype;
  v_qty int;
  v_subtotal numeric(12, 2) := 0;
  v_tax numeric(12, 2) := 0;
  v_total numeric(12, 2) := 0;
  v_seq int;
  v_tx public.transactions%rowtype;
begin
  if not public.is_org_member(p_org_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = p_org_id
   limit 1;

  select * into v_org from public.organizations where id = p_org_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::int;
    select * into v_variant
      from public.product_variants
     where id = (v_item ->> 'variant_id')::uuid and organization_id = p_org_id
     for update;
    if v_variant.id is null or v_variant.stock_qty < v_qty then
      raise exception 'Insufficient stock for %.', coalesce(v_variant.sku, 'item');
    end if;
    select * into v_product from public.products where id = v_variant.product_id;
    v_subtotal := v_subtotal + (v_product.price * v_qty);
  end loop;

  select count(*) + 1 into v_seq
    from public.transactions
   where organization_id = p_org_id and channel = 'walk-in-sale';

  v_tax := round(((v_subtotal - p_discount) * coalesce((v_org.settings ->> 'taxRate')::numeric, 12)) / 100.0, 2);
  v_total := v_subtotal - p_discount + v_tax;

  insert into public.transactions (
    organization_id, record_number, channel, customer_id, walk_in_name, staff_id,
    subtotal, discount, shipping_fee, tax, total, payment_method, status
  ) values (
    p_org_id, 'SAL-' || lpad(v_seq::text, 4, '0'), 'walk-in-sale', p_customer_id,
    coalesce(p_walk_in_name, ''), v_staff_id, v_subtotal, p_discount, 0, v_tax,
    v_total, p_payment_method, 'Completed'
  ) returning * into v_tx;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::int;
    select * into v_variant from public.product_variants where id = (v_item ->> 'variant_id')::uuid;
    select * into v_product from public.products where id = v_variant.product_id;

    update public.product_variants
       set stock_qty = stock_qty - v_qty
     where id = v_variant.id;

    insert into public.transaction_items (organization_id, transaction_id, variant_id, qty, unit_price)
    values (p_org_id, v_tx.id, v_variant.id, v_qty, v_product.price);

    insert into public.stock_movements (organization_id, variant_id, type, qty, staff_id, transaction_id, note)
    values (p_org_id, v_variant.id, 'sale', -v_qty, v_staff_id, v_tx.id, 'Walk-in sale');
  end loop;

  insert into public.order_status_history (organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note)
  values (p_org_id, v_tx.id, 'Completed', v_staff_id, 'staff', 'Walk-in sale');

  return v_tx;
end $$;

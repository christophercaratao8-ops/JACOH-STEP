BEGIN;

UPDATE public.organizations
SET settings = jsonb_set(
  COALESCE(settings, '{}'::jsonb),
  '{promoSale}',
  COALESCE(
    settings->'promoSale',
    '{"enabled":false,"title":"","startDate":"","endDate":"","minSpend":0,"discountAmount":0}'::jsonb
  ),
  true
)
WHERE id = '00000000-0000-4000-8000-000000000001';

CREATE OR REPLACE FUNCTION public.get_active_promo_discount(
  p_org_id uuid,
  p_subtotal numeric
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_promo jsonb;
  v_today date := (now() AT TIME ZONE 'Asia/Manila')::date;
  v_enabled boolean := false;
  v_start date;
  v_end date;
  v_min numeric;
  v_disc numeric;
BEGIN
  SELECT settings->'promoSale' INTO v_promo
  FROM public.organizations
  WHERE id = p_org_id;

  IF v_promo IS NULL THEN
    RETURN 0;
  END IF;

  BEGIN
    v_enabled := COALESCE((v_promo->>'enabled')::boolean, false);
    IF NOT v_enabled THEN
      RETURN 0;
    END IF;
    IF NULLIF(v_promo->>'startDate', '') IS NULL OR NULLIF(v_promo->>'endDate', '') IS NULL THEN
      RETURN 0;
    END IF;
    v_start := (v_promo->>'startDate')::date;
    v_end := (v_promo->>'endDate')::date;
    v_min := COALESCE((v_promo->>'minSpend')::numeric, 0);
    v_disc := COALESCE((v_promo->>'discountAmount')::numeric, 0);
  EXCEPTION WHEN OTHERS THEN
    RETURN 0;
  END;

  IF v_end < v_start OR v_min < 0 OR v_disc <= 0 THEN
    RETURN 0;
  END IF;

  IF v_today >= v_start AND v_today <= v_end AND p_subtotal >= v_min THEN
    RETURN LEAST(v_disc, p_subtotal);
  END IF;

  RETURN 0;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_active_promo_discount(uuid, numeric) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.place_online_order(p_org_id uuid, p_items jsonb, p_payment_method text, p_courier text, p_delivery_address text, p_delivery_city text, p_delivery_province text, p_contact_number text, p_discount numeric DEFAULT 0)
 RETURNS transactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_customer_id uuid;
  v_org public.organizations%rowtype;
  v_item jsonb;
  v_variant public.product_variants%rowtype;
  v_product public.products%rowtype;
  v_qty int;
  v_subtotal numeric(12, 2) := 0;
  v_discount numeric(12, 2) := 0;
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

  v_discount := public.get_active_promo_discount(p_org_id, v_subtotal);

  select count(*) + 1 into v_seq
    from public.transactions
   where organization_id = p_org_id and channel = 'online-order';

  v_total := GREATEST(0, v_subtotal - v_discount + v_shipping);

  insert into public.transactions (
    organization_id, record_number, channel, customer_id, subtotal, discount,
    shipping_fee, tax, total, payment_method, status, delivery_address,
    delivery_city, delivery_province, contact_number, courier
  ) values (
    p_org_id, 'ORD-' || lpad(v_seq::text, 4, '0'), 'online-order', v_customer_id,
    v_subtotal, v_discount, v_shipping, 0, v_total, p_payment_method, 'Pending',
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
end $function$;

COMMIT;

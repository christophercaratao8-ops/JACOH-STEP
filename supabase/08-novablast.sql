-- =====================================================================
-- Update "Gel-Nimbus 26 Women's" -> "Novablast 6 Women's" (idempotent)
-- Paste into Supabase Dashboard -> SQL Editor -> New query -> Run.
-- =====================================================================

begin;

do $$
declare
  v_prod_id uuid;
  v_org_id uuid;
begin
  select id, organization_id
    into v_prod_id, v_org_id
    from public.products
   where name in ('Gel-Nimbus 26 Women''s', 'Novablast 6 Women''s')
   limit 1;

  if v_prod_id is null then
    raise exception 'Product not found.';
  end if;

  -- 1. Update product details
  update public.products
     set name = 'Novablast 6 Women''s',
         price = 9490,
         cost_price = round(9490 * 0.65, 2),
         description = 'Cushioned, bouncy women''s road running shoe built with responsive foam for energetic daily miles.',
         default_color = 'White'
   where id = v_prod_id;

  -- 2. Replace this product's images
  delete from public.product_images where product_id = v_prod_id;

  insert into public.product_images (organization_id, product_id, color, sort_order, path, object_position, alt)
  values
    (v_org_id, v_prod_id, 'White', 0, '/img-novablast-white-1.webp', null, 'Novablast 6 Women''s (White)'),
    (v_org_id, v_prod_id, 'White', 1, '/img-novablast-white-2.webp', null, 'Novablast 6 Women''s (White)'),
    (v_org_id, v_prod_id, 'White', 2, '/img-novablast-white-3.webp', null, 'Novablast 6 Women''s (White)'),
    (v_org_id, v_prod_id, 'White', 3, '/img-novablast-white-4.webp', null, 'Novablast 6 Women''s (White)'),
    (v_org_id, v_prod_id, 'White', 4, '/img-novablast-white-5.jfif', null, 'Novablast 6 Women''s (White)'),
    (v_org_id, v_prod_id, 'Black', 0, '/img-novablast-black-1.jfif', null, 'Novablast 6 Women''s (Black)'),
    (v_org_id, v_prod_id, 'Black', 1, '/img-novablast-black-2.jfif', null, 'Novablast 6 Women''s (Black)'),
    (v_org_id, v_prod_id, 'Black', 2, '/img-novablast-black-3.jfif', null, 'Novablast 6 Women''s (Black)'),
    (v_org_id, v_prod_id, 'Black', 3, '/img-novablast-black-4.webp', null, 'Novablast 6 Women''s (Black)'),
    (v_org_id, v_prod_id, 'Black', 4, '/img-novablast-black-5.jfif', null, 'Novablast 6 Women''s (Black)')
  on conflict do nothing;

  -- 3. Keep White variants, add Black variants from White, remove Pink variants
  insert into public.product_variants (organization_id, product_id, size, color, sku, stock_qty)
  select organization_id,
         product_id,
         size,
         'Black',
         regexp_replace(sku, '-[A-Z]{2}$', '-BL'),
         stock_qty
    from public.product_variants
   where product_id = v_prod_id
     and color = 'White'
  on conflict (product_id, size, color) do nothing;

  delete from public.product_variants
   where product_id = v_prod_id
     and color not in ('White', 'Black');
end $$;

commit;

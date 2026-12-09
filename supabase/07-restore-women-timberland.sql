-- =====================================================================
-- Restore both Timberland boots as separate products (idempotent)
-- Paste into Supabase Dashboard -> SQL Editor -> New query -> Run.
-- =====================================================================

begin;

-- 1. Ensure Men's boot is named "Men's Premium 6-Inch Waterproof Boot" (Male)
update public.products
   set name = 'Men''s Premium 6-Inch Waterproof Boot',
       gender = 'Male'
 where name = '6-Inch Premium Boot';

-- 2. Re-create "Women's Premium 6-Inch Waterproof Boot" (Female)
do $$
declare
  v_org_id uuid := '00000000-0000-4000-8000-000000000001';
  v_brand_id uuid;
  v_cat_id uuid;
  v_prod_id uuid;
  v_sz int;
begin
  select id into v_brand_id from public.brands where organization_id = v_org_id and name = 'Timberland' limit 1;
  select id into v_cat_id from public.categories where organization_id = v_org_id and name = 'Boots' limit 1;

  select id into v_prod_id from public.products where organization_id = v_org_id and name = 'Women''s Premium 6-Inch Waterproof Boot' limit 1;
  if v_prod_id is null then
    insert into public.products (
      organization_id, name, brand_id, category_id, gender, price, cost_price,
      description, materials, key_features, fit, care, status
    ) values (
      v_org_id,
      'Women''s Premium 6-Inch Waterproof Boot',
      v_brand_id,
      v_cat_id,
      'Female',
      16995,
      round(16995 * 0.65, 2),
      'Classic waterproof leather lace-up boot for women with seam-sealed construction and lugged outsole.',
      '{"upper":"Waterproof nubuck leather","lining":"Soft textile","outsole":"Rubber"}'::jsonb,
      array['Seam-sealed waterproof build','Padded leather collar','Durable lugged outsole'],
      'True to size',
      'Wipe with a damp cloth and apply leather conditioner.',
      'active'
    ) returning id into v_prod_id;
  end if;

  insert into public.product_images (organization_id, product_id, color, sort_order, path, object_position, alt)
  values
    (v_org_id, v_prod_id, null, 0, '/img-timberland-women-tan-1.webp', '50% 85%', 'Women''s Premium 6-Inch Waterproof Boot'),
    (v_org_id, v_prod_id, null, 1, '/img-timberland-women-tan-2.jxl', null, 'Women''s Premium 6-Inch Waterproof Boot'),
    (v_org_id, v_prod_id, null, 2, '/img-timberland-women-tan-3.jxl', null, 'Women''s Premium 6-Inch Waterproof Boot'),
    (v_org_id, v_prod_id, null, 3, '/img-timberland-women-tan-4.avif', '50% 85%', 'Women''s Premium 6-Inch Waterproof Boot'),
    (v_org_id, v_prod_id, null, 4, '/img-timberland-women-tan-5.avif', null, 'Women''s Premium 6-Inch Waterproof Boot')
  on conflict do nothing;

  for v_sz in 35..42 loop
    insert into public.product_variants (organization_id, product_id, size, color, sku, stock_qty)
    values (
      v_org_id,
      v_prod_id,
      v_sz,
      'Tan',
      'JS-TW-' || v_sz || '-TA',
      12
    )
    on conflict (product_id, size, color) do nothing;
  end loop;
end $$;

commit;

-- 3. Verification queries
select p.name as product, b.name as brand, c.name as category, p.gender
  from public.products p
  join public.brands b on b.id = p.brand_id
  join public.categories c on c.id = p.category_id
 order by p.gender, c.name, p.name;

select p.gender, count(*) as product_count
  from public.products p
 group by p.gender
 order by p.gender;

select c.name as category, count(p.id) as product_count
  from public.categories c
  left join public.products p on p.category_id = c.id
 group by c.name
 order by c.name;

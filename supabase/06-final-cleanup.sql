-- =====================================================================
-- Final catalog cleanup (idempotent, wrapped in begin/commit)
-- Run in Supabase SQL Editor AFTER 05-merge-timberland.sql.
-- =====================================================================

begin;

-- 1. Set Desert Boot (Clarks) gender to 'Male'
update public.products
   set gender = 'Male'
 where name = 'Desert Boot'
   and gender <> 'Male';

-- 2. Delete UNO Glide-Step (Skechers) and its child rows
delete from public.product_images
 where product_id in (select id from public.products where name = 'UNO Glide-Step');

delete from public.product_variants
 where product_id in (select id from public.products where name = 'UNO Glide-Step');

delete from public.products
 where name = 'UNO Glide-Step';

-- 3. Remove any leftover Women's Timberland images/variants
delete from public.product_images
 where path like '/img-timberland-women-%'
    or product_id in (select id from public.products where name = 'Women''s Premium 6-Inch Waterproof Boot');

delete from public.product_variants
 where product_id in (select id from public.products where name = 'Women''s Premium 6-Inch Waterproof Boot');

delete from public.products
 where name = 'Women''s Premium 6-Inch Waterproof Boot';

commit;

-- 4. Verification queries
select p.name as product, b.name as brand, c.name as category, p.gender
  from public.products p
  join public.brands b on b.id = p.brand_id
  join public.categories c on c.id = p.category_id
 order by p.gender, c.name, p.name;

select b.name as brand, count(p.id) as product_count
  from public.brands b
  left join public.products p on p.brand_id = b.id
 group by b.name
 order by product_count asc, b.name;

select p.gender, count(*) as product_count
  from public.products p
 group by p.gender
 order by p.gender;

select c.name as category, count(p.id) as product_count
  from public.categories c
  left join public.products p on p.category_id = c.id
 group by c.name
 order by c.name;

-- =====================================================================
-- Merge Men's & Women's Timberland boots into one Unisex "6-Inch Premium Boot"
-- Run in Supabase SQL Editor.
-- =====================================================================

begin;

-- 1. Rename Men's Premium 6-Inch Waterproof Boot -> 6-Inch Premium Boot (Unisex)
update public.products
   set name = '6-Inch Premium Boot',
       gender = 'Unisex',
       price = 16995,
       cost_price = round(16995 * 0.65, 2),
       description = 'Classic waterproof leather lace-up boot with seam-sealed construction and rugged lugged outsole.'
 where name = 'Men''s Premium 6-Inch Waterproof Boot';

-- 2. Remove Women's Premium 6-Inch Waterproof Boot (cascades to product_images & product_variants)
delete from public.products
 where name = 'Women''s Premium 6-Inch Waterproof Boot';

commit;

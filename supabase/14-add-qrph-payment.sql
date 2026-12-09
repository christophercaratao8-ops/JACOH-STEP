-- =====================================================================
-- 14: Add 'QR Ph' to organizations.payment_methods and settings
-- =====================================================================

alter table public.organizations
  alter column payment_methods set default '["Cash","Cash on Delivery","GCash","Maya","QR Ph"]'::jsonb;

update public.organizations
   set payment_methods = payment_methods || '["QR Ph"]'::jsonb
 where not (payment_methods @> '["QR Ph"]'::jsonb);

update public.organizations
   set settings = jsonb_set(
     settings,
     '{paymentMethods}',
     (settings->'paymentMethods') || '["QR Ph"]'::jsonb
   )
 where settings ? 'paymentMethods'
   and not ((settings->'paymentMethods') @> '["QR Ph"]'::jsonb);

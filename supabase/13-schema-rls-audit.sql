-- =====================================================================
-- 13: Safe Additive Schema & RLS Audit Fixes
-- =====================================================================

-- 1. Add organizations.payment_methods jsonb if missing
alter table public.organizations
  add column if not exists payment_methods jsonb not null default '["Cash","Cash on Delivery","GCash","Maya"]'::jsonb;

-- 2. Ensure organizations RLS allows org_owner to update their own organization
drop policy if exists "owner updates own organization" on public.organizations;
create policy "owner updates own organization" on public.organizations
  for update to authenticated
  using (public.is_org_owner(id))
  with check (public.is_org_owner(id));

-- 3. Remove 'Card' and 'Bank Transfer' from existing organization settings->paymentMethods
update public.organizations
   set settings = jsonb_set(
     settings,
     '{paymentMethods}',
     coalesce(
       (
         select jsonb_agg(m)
           from jsonb_array_elements_text(settings->'paymentMethods') m
          where m not in ('Card', 'Bank Transfer')
       ),
       '["Cash","Cash on Delivery","GCash","Maya"]'::jsonb
     )
   )
 where settings ? 'paymentMethods';

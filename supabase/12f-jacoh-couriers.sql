-- =====================================================================
-- 12f: JACOH STEP Couriers (J&T Express, LBC Express, Ninja Van only)
-- Preserves existing shippingFee/estimatedDays; disables Lalamove & Own Delivery.
-- =====================================================================

begin;

update public.organizations
   set settings = jsonb_set(
     settings,
     '{couriers}',
     (
       select jsonb_agg(
         case
           when elem->>'name' = 'LBC' then elem || '{"name":"LBC Express","enabled":true}'::jsonb
           when elem->>'name' in ('Lalamove', 'Own Delivery') then elem || '{"enabled":false}'::jsonb
           else elem || '{"enabled":true}'::jsonb
         end
       )
       from jsonb_array_elements(settings->'couriers') as elem
     )
   )
 where id = '00000000-0000-4000-8000-000000000001'::uuid;

create or replace function public.guard_jacoh_online_courier()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.organization_id = '00000000-0000-4000-8000-000000000001'::uuid
     and new.channel = 'online-order'
     and new.courier not in ('J&T Express', 'LBC Express', 'Ninja Van') then
    raise exception 'Courier "%" is disabled for JACOH STEP.', coalesce(new.courier, '');
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_jacoh_online_courier on public.transactions;
create trigger trg_guard_jacoh_online_courier
  before insert on public.transactions
  for each row
  execute function public.guard_jacoh_online_courier();

commit;

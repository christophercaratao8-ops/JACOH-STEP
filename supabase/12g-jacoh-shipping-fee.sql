-- =====================================================================
-- 12g: JACOH STEP Server-Side Shipping Fee + Free Shipping Minimum (0 = OFF)
-- Runs on INSERT only; status updates on old orders never fire it.
-- =====================================================================

begin;

-- 1. Set JACOH STEP freeShippingMinimum to 0 (OFF)
update public.organizations
   set settings = jsonb_set(settings, '{freeShippingMinimum}', '0'::jsonb)
 where id = '00000000-0000-4000-8000-000000000001'::uuid;

-- 2. Trigger function (INSERT only)
create or replace function public.guard_jacoh_online_courier()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fee numeric(12, 2);
  v_min numeric(12, 2);
begin
  if new.organization_id = '00000000-0000-4000-8000-000000000001'::uuid
     and new.channel = 'online-order' then
    if new.courier not in ('J&T Express', 'LBC Express', 'Ninja Van') then
      raise exception 'Courier "%" is disabled for JACOH STEP.', coalesce(new.courier, '');
    end if;

    select coalesce(nullif(o.settings->>'freeShippingMinimum', '')::numeric, 0)
      into v_min
      from public.organizations o
     where o.id = new.organization_id;

    select coalesce((elem->>'shippingFee')::numeric, 0)
      into v_fee
      from public.organizations o,
           jsonb_array_elements(o.settings->'couriers') as elem
     where o.id = new.organization_id
       and elem->>'name' = new.courier
       and coalesce((elem->>'enabled')::boolean, true) = true
     limit 1;

    if v_fee is null then
      raise exception 'Courier "%" is disabled or missing in settings.', coalesce(new.courier, '');
    end if;

    if v_min > 0 and coalesce(new.subtotal, 0) >= v_min then
      v_fee := 0;
    end if;

    new.shipping_fee := v_fee;
    new.total := greatest(0, coalesce(new.subtotal, 0) - coalesce(new.discount, 0) + v_fee);
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_jacoh_online_courier on public.transactions;
create trigger trg_guard_jacoh_online_courier
  before insert on public.transactions
  for each row
  execute function public.guard_jacoh_online_courier();

commit;

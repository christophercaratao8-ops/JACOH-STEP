-- =====================================================================
-- 12e: Safe Customer Profile & JACOH STEP Customer Record Provisioning
-- No broad INSERT/UPDATE on profiles; only (full_name, phone) updatable.
-- =====================================================================

begin;

-- 1. Column-restricted UPDATE grant on profiles (never role or organization_id)
grant update (full_name, phone) on public.profiles to authenticated;

-- 2. Security-definer RPC to ensure profile (role='customer') + JACOH STEP customer row
create or replace function public.ensure_jacoh_customer_profile()
returns public.customers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jacoh_org constant uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_uid uuid := auth.uid();
  v_email text;
  v_name text;
  v_first text;
  v_last text;
  v_phone text;
  v_cust public.customers%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if exists (select 1 from public.staff_members s where s.profile_id = v_uid) then
    raise exception 'Staff accounts cannot use customer provisioning.';
  end if;

  if exists (select 1 from public.profiles p where p.id = v_uid and p.role <> 'customer') then
    raise exception 'Non-customer accounts cannot use customer provisioning.';
  end if;

  select
    u.email,
    coalesce(
      nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
      nullif(trim(u.raw_user_meta_data->>'name'), ''),
      split_part(coalesce(u.email, ''), '@', 1),
      'Customer'
    ),
    coalesce(nullif(trim(u.raw_user_meta_data->>'phone'), ''), '')
  into v_email, v_name, v_phone
  from auth.users u
  where u.id = v_uid;

  v_first := split_part(v_name, ' ', 1);
  v_last := coalesce(nullif(trim(substring(v_name from length(v_first) + 2)), ''), '-');

  insert into public.profiles (id, email, full_name, phone, role, organization_id)
  values (v_uid, v_email, v_name, v_phone, 'customer', v_jacoh_org)
  on conflict (id) do nothing;

  select * into v_cust
    from public.customers c
   where c.organization_id = v_jacoh_org
     and c.profile_id = v_uid
   limit 1;

  if v_cust.id is null then
    insert into public.customers (
      organization_id, profile_id, first_name, last_name, email, phone, is_walk_in, type, status
    ) values (
      v_jacoh_org, v_uid, v_first, v_last, v_email, v_phone, false, 'Registered', 'active'
    )
    returning * into v_cust;
  end if;

  return v_cust;
end $$;

grant execute on function public.ensure_jacoh_customer_profile() to authenticated;

commit;

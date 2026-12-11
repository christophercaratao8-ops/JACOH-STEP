-- =====================================================================
-- 12d: JACOH STEP Refund Flow (Rules 1-9)
-- Scoped to JACOH STEP organization_id = 00000000-0000-4000-8000-000000000001
-- Other organizations retain exact existing behavior.
-- =====================================================================

begin;

-- 1. Add nullable columns to public.refunds (no new status value)
alter table public.refunds
  add column if not exists staff_note text,
  add column if not exists forwarded_at timestamptz,
  add column if not exists forwarded_by uuid references auth.users(id);

-- 2. Allow customers to read refunds on their own orders (JACOH STEP only)
drop policy if exists "customers read own refunds jacoh" on public.refunds;
create policy "customers read own refunds jacoh"
  on public.refunds
  for select
  to authenticated
  using (
    organization_id = '00000000-0000-4000-8000-000000000001'::uuid
    and exists (
      select 1
        from public.transactions t
        join public.customers c on c.id = t.customer_id
       where t.id = refunds.transaction_id
         and c.profile_id = auth.uid()
    )
  );

-- 3. Update request_refund (keep exact name & parameters)
create or replace function public.request_refund(
  p_transaction_id uuid,
  p_amount numeric,
  p_reason text
) returns public.refunds
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jacoh_org constant uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_tx public.transactions%rowtype;
  v_refund public.refunds%rowtype;
  v_approved_total numeric(12, 2);
  v_staff_id uuid;
  v_role text := 'staff';
  v_is_customer boolean := false;
  v_is_member boolean := false;
begin
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Refund reason is required.';
  end if;

  select * into v_tx
    from public.transactions
   where id = p_transaction_id;

  if v_tx.id is null then
    raise exception 'Transaction not found.';
  end if;

  if v_tx.organization_id = v_jacoh_org then
    v_is_member := public.is_org_member(v_tx.organization_id);
    select exists (
      select 1
        from public.customers c
       where c.id = v_tx.customer_id
         and c.profile_id = auth.uid()
    ) into v_is_customer;

    if not v_is_member and not v_is_customer and not public.is_super_admin() then
      raise exception 'Access denied.';
    end if;

    if v_is_customer and not v_is_member and not public.is_super_admin() then
      if v_tx.channel <> 'online-order' then
        raise exception 'Customers can only request refunds for online orders.';
      end if;
    elsif v_is_member and not public.is_super_admin() then
      if v_tx.channel = 'walk-in-sale' then
        raise exception 'Walk-in sales can only be refunded directly by the Owner.';
      end if;
    end if;
  else
    if not public.is_org_member(v_tx.organization_id) and not public.is_super_admin() then
      raise exception 'Access denied.';
    end if;
  end if;

  if exists (
    select 1
      from public.refunds r
     where r.transaction_id = v_tx.id
       and r.status in ('Pending', 'Approved')
  ) then
    raise exception 'A Pending or Approved refund already exists for this order.';
  end if;

  if v_tx.status <> 'Completed' then
    raise exception 'Only Completed orders can be refunded.';
  end if;

  select coalesce(sum(r.amount), 0)
    into v_approved_total
    from public.refunds r
   where r.transaction_id = v_tx.id
     and r.status = 'Approved';

  if p_amount is null or p_amount <= 0 or (v_approved_total + p_amount) > v_tx.total then
    raise exception 'Refund amount must be positive and total refunded cannot exceed order total.';
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = v_tx.organization_id
   limit 1;

  if v_is_customer and not v_is_member then
    v_role := 'customer';
  elsif public.is_org_owner(v_tx.organization_id) then
    v_role := 'owner';
  end if;

  insert into public.refunds (
    organization_id, transaction_id, amount, reason, status, requested_by
  ) values (
    v_tx.organization_id, v_tx.id, p_amount, trim(p_reason), 'Pending', auth.uid()
  ) returning * into v_refund;

  insert into public.order_status_history (
    organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
  ) values (
    v_tx.organization_id, v_tx.id, 'Completed', v_staff_id, v_role,
    'Refund requested: ' || trim(p_reason) || ' (' || to_char(p_amount, 'FM999999990.00') || ')'
  );

  return v_refund;
end $$;



-- 4. New RPC: forward_refund (Staff adds note and forwards Pending refund to Owner)
create or replace function public.forward_refund(
  p_refund_id uuid,
  p_staff_note text
) returns public.refunds
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jacoh_org constant uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_refund public.refunds%rowtype;
  v_staff_id uuid;
  v_role text := 'staff';
begin
  if trim(coalesce(p_staff_note, '')) = '' then
    raise exception 'Staff note is required to forward a refund.';
  end if;

  select * into v_refund
    from public.refunds
   where id = p_refund_id
   for update;

  if v_refund.id is null then
    raise exception 'Refund request not found.';
  end if;

  if v_refund.organization_id <> v_jacoh_org then
    raise exception 'Forwarding is only enabled for JACOH STEP.';
  end if;

  if not public.is_org_member(v_refund.organization_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;

  if v_refund.status <> 'Pending' then
    raise exception 'Only Pending refund requests can be forwarded.';
  end if;

  if v_refund.forwarded_at is not null then
    raise exception 'Refund request has already been forwarded.';
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = v_refund.organization_id
   limit 1;

  if public.is_org_owner(v_refund.organization_id) then
    v_role := 'owner';
  end if;

  update public.refunds
     set staff_note = trim(p_staff_note),
         forwarded_at = now(),
         forwarded_by = auth.uid()
   where id = v_refund.id
   returning * into v_refund;

  insert into public.order_status_history (
    organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
  ) values (
    v_refund.organization_id, v_refund.transaction_id, 'Completed', v_staff_id, v_role,
    'Refund forwarded to owner: ' || trim(p_staff_note)
  );

  return v_refund;
end $$;



-- 5. Update decide_refund (keep exact name & parameters)
create or replace function public.decide_refund(
  p_refund_id uuid,
  p_approve boolean
) returns public.refunds
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jacoh_org constant uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_refund public.refunds%rowtype;
  v_staff_id uuid;
begin
  select * into v_refund
    from public.refunds
   where id = p_refund_id
   for update;

  if v_refund.id is null then
    raise exception 'Refund request not found.';
  end if;

  if not public.is_org_owner(v_refund.organization_id) and not public.is_super_admin() then
    raise exception 'Only the organization owner can approve or reject refunds.';
  end if;

  if v_refund.status <> 'Pending' then
    raise exception 'Refund request has already been processed.';
  end if;

  if v_refund.organization_id = v_jacoh_org and v_refund.forwarded_at is null then
    raise exception 'Refund request must be forwarded by Staff before Owner can approve or reject.';
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = v_refund.organization_id
   limit 1;

  update public.refunds
     set status = case when p_approve then 'Approved' else 'Rejected' end,
         processed_by = auth.uid(),
         processed_at = now()
   where id = v_refund.id
   returning * into v_refund;

  if p_approve then
    update public.transactions
       set status = 'Refunded'
     where id = v_refund.transaction_id;

    insert into public.order_status_history (
      organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
    ) values (
      v_refund.organization_id, v_refund.transaction_id, 'Refunded', v_staff_id, 'owner',
      'Refund approved: ' || to_char(v_refund.amount, 'FM999999990.00')
    );
  else
    insert into public.order_status_history (
      organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
    ) values (
      v_refund.organization_id, v_refund.transaction_id, 'Completed', v_staff_id, 'owner',
      'Refund rejected'
    );
  end if;

  return v_refund;
end $$;

commit;
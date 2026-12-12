-- =====================================================================
-- 12p: Allow refunds on Cancelled paid online orders (GCash, Maya, QR Ph)
-- =====================================================================

begin;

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

  select * into v_tx from public.transactions where id = p_transaction_id;
  if v_tx.id is null then
    raise exception 'Transaction not found.';
  end if;

  if v_tx.organization_id = v_jacoh_org then
    v_is_member := public.is_org_member(v_tx.organization_id);
    select exists (
      select 1 from public.customers c where c.id = v_tx.customer_id and c.profile_id = auth.uid()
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
    select 1 from public.refunds r where r.transaction_id = v_tx.id and r.status in ('Pending', 'Approved')
  ) then
    raise exception 'A Pending or Approved refund already exists for this order.';
  end if;

  if v_tx.organization_id = v_jacoh_org and v_tx.status = 'Cancelled' then
    if v_tx.channel <> 'online-order' or v_tx.payment_method not in ('GCash', 'Maya', 'QR Ph') then
      raise exception 'Cancelled Cash on Delivery orders cannot be refunded.';
    end if;
  elsif v_tx.status <> 'Completed' then
    raise exception 'Only Completed orders can be refunded.';
  end if;

  select coalesce(sum(r.amount), 0) into v_approved_total
    from public.refunds r where r.transaction_id = v_tx.id and r.status = 'Approved';

  if p_amount is null or p_amount <= 0 or (v_approved_total + p_amount) > v_tx.total then
    raise exception 'Refund amount must be positive and total refunded cannot exceed order total.';
  end if;

  select id into v_staff_id from public.staff_members
   where profile_id = auth.uid() and organization_id = v_tx.organization_id limit 1;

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
    v_tx.organization_id, v_tx.id, v_tx.status, v_staff_id, v_role,
    'Refund requested: ' || trim(p_reason) || ' (' || to_char(p_amount, 'FM999999990.00') || ')'
  );

  return v_refund;
end $$;

create or replace function public.owner_refund(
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
begin
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Refund reason is required.';
  end if;

  select * into v_tx from public.transactions where id = p_transaction_id for update;
  if v_tx.id is null then raise exception 'Transaction not found.'; end if;
  if not public.is_org_owner(v_tx.organization_id) and not public.is_super_admin() then
    raise exception 'Only the organization owner can issue a direct refund.';
  end if;

  if exists (
    select 1 from public.refunds r where r.transaction_id = v_tx.id and r.status in ('Pending', 'Approved')
  ) then
    raise exception 'A Pending or Approved refund already exists for this order.';
  end if;

  if v_tx.organization_id = v_jacoh_org and v_tx.status = 'Cancelled' then
    if v_tx.channel <> 'online-order' or v_tx.payment_method not in ('GCash', 'Maya', 'QR Ph') then
      raise exception 'Cancelled Cash on Delivery orders cannot be refunded.';
    end if;
  elsif v_tx.status <> 'Completed' then
    raise exception 'Only Completed orders can be refunded.';
  end if;

  select coalesce(sum(r.amount), 0) into v_approved_total
    from public.refunds r where r.transaction_id = v_tx.id and r.status = 'Approved';

  if p_amount is null or p_amount <= 0 or (v_approved_total + p_amount) > v_tx.total then
    raise exception 'Refund amount must be positive and total refunded cannot exceed order total.';
  end if;

  select id into v_staff_id from public.staff_members
   where profile_id = auth.uid() and organization_id = v_tx.organization_id limit 1;

  insert into public.refunds (
    organization_id, transaction_id, amount, reason, status, requested_by, processed_by, processed_at
  ) values (
    v_tx.organization_id, v_tx.id, p_amount, trim(p_reason), 'Approved', auth.uid(), auth.uid(), now()
  ) returning * into v_refund;

  update public.transactions set status = 'Refunded' where id = v_tx.id;

  insert into public.order_status_history (
    organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
  ) values (
    v_tx.organization_id, v_tx.id, 'Refunded', v_staff_id, 'owner',
    'Refund approved: ' || to_char(p_amount, 'FM999999990.00') || ' - ' || trim(p_reason)
  );

  return v_refund;
end $$;

commit;

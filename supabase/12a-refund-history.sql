-- =====================================================================
-- Refund History & Backfill Migration
-- =====================================================================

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
  v_tx public.transactions%rowtype;
  v_refund public.refunds%rowtype;
  v_approved_total numeric(12, 2);
  v_staff_id uuid;
  v_role text := 'staff';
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

  if not public.is_org_member(v_tx.organization_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;

  if v_tx.status <> 'Completed' then
    raise exception 'Only Completed orders can be refunded.';
  end if;

  if exists (
    select 1
      from public.refunds r
     where r.transaction_id = v_tx.id
       and r.status in ('Pending', 'Approved')
  ) then
    raise exception 'A Pending or Approved refund already exists for this order.';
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

  if public.is_org_owner(v_tx.organization_id) then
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

create or replace function public.decide_refund(
  p_refund_id uuid,
  p_approve boolean
) returns public.refunds
language plpgsql
security definer
set search_path = public
as $$
declare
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

-- Backfill history note for SAL-0001 if not already present
insert into public.order_status_history (
  organization_id, transaction_id, status, changed_by_role, note
)
select
  t.organization_id,
  t.id,
  'Completed',
  'owner',
  'Refund approved: 500.00 (backfilled)'
from public.transactions t
where t.record_number = 'SAL-0001'
  and not exists (
    select 1
      from public.order_status_history h
     where h.transaction_id = t.id
       and h.note = 'Refund approved: 500.00 (backfilled)'
  );

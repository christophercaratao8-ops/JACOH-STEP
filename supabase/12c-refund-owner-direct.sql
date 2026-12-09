-- =====================================================================
-- 12c: Owner Direct Refund (one-step) & SAL-0003 Pending Refund Cleanup
-- =====================================================================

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
  v_tx public.transactions%rowtype;
  v_refund public.refunds%rowtype;
  v_approved_total numeric(12, 2);
  v_staff_id uuid;
begin
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Refund reason is required.';
  end if;

  select * into v_tx
    from public.transactions
   where id = p_transaction_id
   for update;

  if v_tx.id is null then
    raise exception 'Transaction not found.';
  end if;

  if not public.is_org_owner(v_tx.organization_id) and not public.is_super_admin() then
    raise exception 'Only the organization owner can issue a direct refund.';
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

  insert into public.refunds (
    organization_id, transaction_id, amount, reason, status,
    requested_by, processed_by, processed_at
  ) values (
    v_tx.organization_id, v_tx.id, p_amount, trim(p_reason), 'Approved',
    auth.uid(), auth.uid(), now()
  ) returning * into v_refund;

  update public.transactions
     set status = 'Refunded'
   where id = v_tx.id;

  insert into public.order_status_history (
    organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
  ) values (
    v_tx.organization_id, v_tx.id, 'Refunded', v_staff_id, 'owner',
    'Refund approved by owner: ' || to_char(p_amount, 'FM999999990.00') || ' - ' || trim(p_reason)
  );

  return v_refund;
end $$;

-- Reject the Pending refund on SAL-0003 with note "test cleanup"
do $$
declare
  v_tx public.transactions%rowtype;
begin
  select * into v_tx
    from public.transactions
   where record_number = 'SAL-0003'
   for update;

  if v_tx.id is not null then
    update public.refunds
       set status = 'Rejected',
           processed_at = now()
     where transaction_id = v_tx.id
       and status = 'Pending';

    if found then
      insert into public.order_status_history (
        organization_id, transaction_id, status, changed_by_role, note
      ) values (
        v_tx.organization_id, v_tx.id, v_tx.status, 'owner', 'test cleanup'
      );
    end if;
  end if;
end $$;

-- =====================================================================
-- 12b: Refund Duplicate Guard, Partial Unique Index, & SAL-0001 Repair
-- =====================================================================

-- 1. Partial unique index: at most one Pending or Approved refund per transaction
create unique index if not exists refunds_one_active_per_tx_idx
  on public.refunds (transaction_id)
  where status in ('Pending', 'Approved');

-- 2. Update request_refund: check duplicate Pending/Approved BEFORE Completed-only check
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

-- 3. Data repair on SAL-0001: reject mistaken Pending 5895, record Approved 500, set Refunded
do $$
declare
  v_tx public.transactions%rowtype;
begin
  select * into v_tx
    from public.transactions
   where record_number = 'SAL-0001'
   for update;

  if v_tx.id is not null then
    update public.refunds
       set status = 'Rejected',
           processed_at = now()
     where transaction_id = v_tx.id
       and status = 'Pending'
       and amount = 5895.00;

    if not exists (
      select 1 from public.refunds
       where transaction_id = v_tx.id and status = 'Approved'
    ) then
      insert into public.refunds (
        organization_id, transaction_id, amount, reason, status, processed_at
      ) values (
        v_tx.organization_id, v_tx.id, 500.00, 'Partial refund (repaired)', 'Approved', now()
      );
    end if;

    update public.transactions
       set status = 'Refunded'
     where id = v_tx.id;

    insert into public.order_status_history (
      organization_id, transaction_id, status, changed_by_role, note
    ) values (
      v_tx.organization_id, v_tx.id, 'Refunded', 'owner',
      'Repaired SAL-0001: rejected 5895.00, recorded Approved 500.00 refund, set status Refunded'
    );
  end if;
end $$;

begin;

CREATE OR REPLACE FUNCTION public.cancel_order(p_transaction_id uuid, p_reason text)
 RETURNS transactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tx public.transactions%rowtype;
  v_staff_id uuid;
  v_is_customer_owner boolean := false;
  v_role text := 'staff';
  v_rec record;
begin
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Cancellation reason is required.';
  end if;

  select * into v_tx
    from public.transactions
   where id = p_transaction_id
   for update;

  if v_tx.id is null then
    raise exception 'Order not found.';
  end if;

  if v_tx.status = 'Cancelled' then
    raise exception 'Order is already cancelled.';
  end if;

  select exists (
    select 1
      from public.customers c
     where c.id = v_tx.customer_id
       and c.profile_id = auth.uid()
  ) into v_is_customer_owner;

  if public.is_org_member(v_tx.organization_id) or public.is_super_admin() then
    if v_tx.fulfillment_stage in ('Shipped', 'Out for Delivery', 'Delivered') then
      raise exception 'This order can no longer be cancelled.';
    end if;

    if v_tx.status not in ('Pending', 'Processing') then
      raise exception 'Only Pending or Processing orders can be cancelled.';
    end if;
    select id into v_staff_id
      from public.staff_members
     where profile_id = auth.uid() and organization_id = v_tx.organization_id
     limit 1;
    if public.is_org_owner(v_tx.organization_id) then
      v_role := 'owner';
    end if;
  elsif v_is_customer_owner then
    if v_tx.status <> 'Pending' then
      raise exception 'Customers can only cancel Pending orders.';
    end if;
    v_role := 'customer';
  else
    raise exception 'Access denied.';
  end if;

  for v_rec in
    select tib.batch_id, tib.qty, ti.variant_id
      from public.transaction_item_batches tib
      join public.transaction_items ti on ti.id = tib.transaction_item_id
     where ti.transaction_id = v_tx.id
  loop
    update public.inventory_batches
       set remaining_qty = remaining_qty + v_rec.qty
     where id = v_rec.batch_id;

    insert into public.stock_movements (
      organization_id, variant_id, type, qty, staff_id, transaction_id, note
    ) values (
      v_tx.organization_id, v_rec.variant_id, 'return', v_rec.qty, v_staff_id, v_tx.id,
      'Order cancelled: ' || trim(p_reason)
    );
  end loop;

  update public.transactions
     set status = 'Cancelled',
         cancel_reason = trim(p_reason)
   where id = v_tx.id
   returning * into v_tx;

  insert into public.order_status_history (
    organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
  ) values (
    v_tx.organization_id, v_tx.id, 'Cancelled', v_staff_id, v_role, trim(p_reason)
  );

  return v_tx;
end $function$
;

commit;

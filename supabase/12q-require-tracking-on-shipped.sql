-- =====================================================================
-- 12q: Require valid tracking number when advancing order to Shipped
-- =====================================================================

begin;

create or replace function public.advance_order_stage(
  p_order_id uuid,
  p_next_stage text,
  p_courier text default null,
  p_tracking_number text default null
) returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.transactions%rowtype;
  v_cur_stage text;
  v_next_status text;
  v_staff_id uuid;
  v_role text := 'staff';
  v_trk text;
begin
  select * into v_tx from public.transactions where id = p_order_id for update;
  if v_tx.id is null then
    raise exception 'Order not found.';
  end if;
  if not public.is_org_member(v_tx.organization_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;

  v_cur_stage := coalesce(
    v_tx.fulfillment_stage,
    case
      when v_tx.status = 'Pending' then 'Placed'
      when v_tx.status = 'Processing' then 'Packed'
      when v_tx.status = 'Completed' then 'Delivered'
    end
  );

  if v_cur_stage = 'Placed' and p_next_stage = 'Packed' then
    v_next_status := 'Processing';
  elsif v_cur_stage = 'Packed' and p_next_stage = 'Shipped' then
    if trim(coalesce(p_courier, v_tx.courier, '')) = '' then
      raise exception 'Courier is required to mark as Shipped.';
    end if;
    v_trk := upper(trim(coalesce(p_tracking_number, '')));
    if v_trk = '' or v_trk !~ '^[A-Z0-9-]{6,30}$' then
      raise exception 'Tracking number is required to mark an order as Shipped.';
    end if;
    v_next_status := 'Processing';
  elsif v_cur_stage = 'Shipped' and p_next_stage = 'Delivered' then
    v_next_status := 'Completed';
  else
    raise exception 'Invalid move from % to %.', coalesce(v_cur_stage, v_tx.status), p_next_stage;
  end if;

  select id into v_staff_id
    from public.staff_members
   where profile_id = auth.uid() and organization_id = v_tx.organization_id
   limit 1;
  if public.is_org_owner(v_tx.organization_id) then
    v_role := 'owner';
  end if;

  update public.transactions
     set status = v_next_status,
         fulfillment_stage = p_next_stage,
         courier = coalesce(nullif(trim(p_courier), ''), courier),
         tracking_number = case when p_next_stage = 'Shipped' then v_trk else tracking_number end,
         shipped_at = case when p_next_stage = 'Shipped' then coalesce(shipped_at, now()) else shipped_at end,
         delivered_at = case when p_next_stage = 'Delivered' then coalesce(delivered_at, now()) else delivered_at end
   where id = v_tx.id
   returning * into v_tx;

  insert into public.order_status_history (
    organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, note
  ) values (
    v_tx.organization_id, v_tx.id, v_next_status, v_staff_id, v_role,
    'Stage moved to ' || p_next_stage
  );

  return v_tx;
end $$;

commit;

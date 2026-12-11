-- =====================================================================
-- 12l: Security-Definer adjust_stock RPC (FIFO deduction + new lot on add)
-- =====================================================================

begin;

create or replace function public.adjust_stock(
  p_variant_id uuid,
  p_qty_delta integer,
  p_reason text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_total integer;
  v_need integer;
  v_take integer;
  v_cost numeric(12, 2);
  v_batch record;
begin
  if p_qty_delta is null or p_qty_delta = 0 then
    raise exception 'Adjustment quantity must not be zero.';
  end if;
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Adjustment reason is required.';
  end if;

  select organization_id into v_org_id
    from public.product_variants
   where id = p_variant_id;

  if v_org_id is null then
    raise exception 'Variant not found.';
  end if;
  if not public.is_org_member(v_org_id) and not public.is_super_admin() then
    raise exception 'Access denied.';
  end if;

  if p_qty_delta > 0 then
    select coalesce(b.unit_cost, 0)
      into v_cost
      from public.inventory_batches b
     where b.variant_id = p_variant_id
     order by b.date_received desc, b.created_at desc
     limit 1;

    insert into public.inventory_batches (
      organization_id, variant_id, batch_code, date_received,
      initial_qty, remaining_qty, unit_cost
    ) values (
      v_org_id, p_variant_id, 'ADJ-' || to_char(now(), 'YYYYMMDD-HH24MISS'),
      now(), p_qty_delta, p_qty_delta, coalesce(v_cost, 0)
    );
  else
    v_need := abs(p_qty_delta);
    select coalesce(sum(remaining_qty), 0)::integer
      into v_total
      from public.inventory_batches
     where variant_id = p_variant_id and remaining_qty > 0;

    if v_total < v_need then
      raise exception 'Not enough stock available for this adjustment.';
    end if;

    for v_batch in
      select id, remaining_qty
        from public.inventory_batches
       where variant_id = p_variant_id and remaining_qty > 0
       order by date_received asc, created_at asc
       for update
    loop
      exit when v_need <= 0;
      v_take := least(v_batch.remaining_qty, v_need);
      update public.inventory_batches
         set remaining_qty = remaining_qty - v_take
       where id = v_batch.id;
      v_need := v_need - v_take;
    end loop;
  end if;

  insert into public.stock_movements (
    organization_id, variant_id, type, qty, note
  ) values (
    v_org_id, p_variant_id, 'adjustment', p_qty_delta, trim(p_reason)
  );
end $$;

revoke execute on function public.adjust_stock(uuid, integer, text) from anon;

commit;

-- =====================================================================
-- 12k: Lock Direct Browser Writes on inventory_batches, stock_received, stock_orders
-- =====================================================================

begin;

drop policy if exists "owner writes inventory batches" on public.inventory_batches;
drop policy if exists "owner writes stock received" on public.stock_received;

create or replace function public.guard_stock_order_direct_status()
returns trigger
language plpgsql
as $$
begin
  if new.organization_id = '00000000-0000-4000-8000-000000000001'::uuid
     and current_user <> 'postgres' then
    if old.status in ('Received', 'Cancelled') then
      raise exception 'Received or Cancelled stock orders cannot be edited directly.';
    end if;
    if new.status in ('Received', 'Cancelled') and new.status is distinct from old.status then
      raise exception 'Use receive_stock_order or cancel_stock_order to change status to %.', new.status;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_stock_order_direct_status on public.stock_orders;
create trigger trg_guard_stock_order_direct_status
  before update on public.stock_orders
  for each row
  execute function public.guard_stock_order_direct_status();

commit;

-- =====================================================================
-- Refund Guard Trigger (prevents setting status='Refunded' without an Approved refund)
-- =====================================================================

create or replace function public.guard_refunded_transaction_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'Refunded' and (old.status is distinct from 'Refunded') then
    if not exists (
      select 1
        from public.refunds r
       where r.transaction_id = new.id
         and r.status = 'Approved'
    ) then
      raise exception 'Cannot set transaction % status to Refunded without an Approved refund.', new.id;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_refunded_status on public.transactions;
create trigger trg_guard_refunded_status
  before insert or update of status on public.transactions
  for each row
  execute function public.guard_refunded_transaction_status();

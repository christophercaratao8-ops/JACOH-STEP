-- =====================================================================
-- 12i: JACOH STEP Customer Portal Complete (Addresses, Notifications, Feedback)
-- Scoped to JACOH STEP (00000000-0000-4000-8000-000000000001).
-- =====================================================================

begin;

-- 1. customer_addresses
create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  label text not null default 'Home',
  province text not null,
  city text not null,
  street text not null,
  phone text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.customer_addresses enable row level security;

drop policy if exists "customers manage own addresses" on public.customer_addresses;
create policy "customers manage own addresses"
  on public.customer_addresses
  for all
  to authenticated
  using (
    exists (
      select 1 from public.customers c
       where c.id = customer_addresses.customer_id
         and c.profile_id = auth.uid()
    )
  )
  with check (
    organization_id = '00000000-0000-4000-8000-000000000001'::uuid
    and exists (
      select 1 from public.customers c
       where c.id = customer_addresses.customer_id
         and c.profile_id = auth.uid()
    )
  );

-- 2. customer_notifications
create table if not exists public.customer_notifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.customer_notifications enable row level security;

revoke update on public.customer_notifications from authenticated;
grant select, update (read_at) on public.customer_notifications to authenticated;
grant select, insert, update, delete on public.customer_addresses to authenticated;

drop policy if exists "customers read own notifications" on public.customer_notifications;
create policy "customers read own notifications"
  on public.customer_notifications
  for select
  to authenticated
  using (
    exists (
      select 1 from public.customers c
       where c.id = customer_notifications.customer_id
         and c.profile_id = auth.uid()
    )
  );

drop policy if exists "customers mark own notifications read" on public.customer_notifications;
create policy "customers mark own notifications read"
  on public.customer_notifications
  for update
  to authenticated
  using (
    exists (
      select 1 from public.customers c
       where c.id = customer_notifications.customer_id
         and c.profile_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.customers c
       where c.id = customer_notifications.customer_id
         and c.profile_id = auth.uid()
    )
  );

-- Trigger: notify customer on order status change (JACOH STEP online orders)
create or replace function public.notify_jacoh_order_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.organization_id = '00000000-0000-4000-8000-000000000001'::uuid
     and new.channel = 'online-order'
     and new.customer_id is not null
     and new.status <> 'Refunded'
     and (old.status is distinct from new.status) then
    insert into public.customer_notifications (customer_id, organization_id, transaction_id, title, body)
    values (
      new.customer_id,
      new.organization_id,
      new.id,
      'Order ' || coalesce(new.record_number, left(new.id::text, 8)) || ' ' || new.status,
      'Your order status is now ' || new.status || '.'
    );
  end if;
  return new;
end $$;

drop trigger if exists trg_notify_jacoh_order_status on public.transactions;
create trigger trg_notify_jacoh_order_status
  after update of status on public.transactions
  for each row
  execute function public.notify_jacoh_order_status();

-- Trigger: notify customer on refund decision (JACOH STEP)
create or replace function public.notify_jacoh_refund_decision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cust_id uuid;
  v_rec text;
begin
  if new.organization_id = '00000000-0000-4000-8000-000000000001'::uuid
     and (old.status is distinct from new.status)
     and new.status in ('Approved', 'Rejected') then
    select t.customer_id, t.record_number
      into v_cust_id, v_rec
      from public.transactions t
     where t.id = new.transaction_id;

    if v_cust_id is not null then
      insert into public.customer_notifications (customer_id, organization_id, transaction_id, title, body)
      values (
        v_cust_id,
        new.organization_id,
        new.transaction_id,
        'Refund ' || new.status,
        'Your refund request for order ' || coalesce(v_rec, left(new.transaction_id::text, 8)) || ' was ' || lower(new.status) || '.'
      );
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_notify_jacoh_refund_decision on public.refunds;
create trigger trg_notify_jacoh_refund_decision
  after update of status on public.refunds
  for each row
  execute function public.notify_jacoh_refund_decision();

-- 3. Allow JACOH STEP customers to submit feedback/rating into public.inquiries
drop policy if exists "customers insert own inquiries jacoh" on public.inquiries;
create policy "customers insert own inquiries jacoh"
  on public.inquiries
  for insert
  to authenticated
  with check (
    organization_id = '00000000-0000-4000-8000-000000000001'::uuid
    and exists (
      select 1 from public.customers c
       where c.id = inquiries.customer_id
         and c.profile_id = auth.uid()
    )
  );

commit;

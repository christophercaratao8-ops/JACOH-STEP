-- =====================================================================
-- JACOH STEP — Row Level Security (run AFTER schema.sql)
--
-- Who can do what
--   super_admin : everything, in every organization
--   org_owner   : read/write everything inside their own organization
--   org_staff   : read their organization; create/update sales records
--   customer    : only their OWN customer record, cart, wishlist, orders,
--                 reviews and inquiries
--   anon/public : read-only storefront data (active orgs, brands, categories,
--                 active products, their photos/variants, reviews)
--
-- Anything a customer must do that touches several tables at once
-- (placing an order = create order + items + decrement stock + log) must go
-- through a SECURITY DEFINER function / Edge Function in Phase 2. These
-- policies intentionally do NOT let customers write stock.
-- =====================================================================

-- ---------- Reset: drop every existing policy in public (re-runnable) --
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- ---------- Table privileges (RLS then narrows these) ------------------
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;

grant select on
  public.organizations, public.categories, public.brands, public.products,
  public.product_images, public.product_variants, public.reviews
  to anon;

grant select, insert, update, delete on all tables in schema public to authenticated;

-- Profiles: nobody edits role/organization from the client.
-- Roles are changed only by a super admin through SQL / service role / Edge Function.
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- ---------- Enable RLS + "super admin can do anything" -----------------
do $$
declare t text;
begin
  for t in select unnest(array[
    'organizations','profiles','staff_members','customers','categories','brands',
    'suppliers','supplier_brands','products','product_images','product_variants',
    'transactions','transaction_items','order_status_history','stock_movements',
    'stock_orders','stock_order_items','stock_order_history','stock_received',
    'reviews','inquiries','cart_items','wishlist_items','activity_logs',
    'company_sync_log'])
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "super admin all" on public.%I for all to authenticated
         using (public.is_super_admin()) with check (public.is_super_admin())', t);
  end loop;
end $$;

-- =====================================================================
-- organizations
-- =====================================================================
create policy "public reads active organizations" on public.organizations
  for select to anon, authenticated using (status = 'active');

create policy "members read own organization" on public.organizations
  for select to authenticated using (public.is_org_member(id));

create policy "owner updates own organization" on public.organizations
  for update to authenticated
  using (public.is_org_owner(id)) with check (public.is_org_owner(id));
-- slug/status are protected by a trigger (super admin only).

-- =====================================================================
-- profiles
-- =====================================================================
create policy "read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());

create policy "owner reads profiles of own organization" on public.profiles
  for select to authenticated
  using (organization_id is not null and public.is_org_owner(organization_id));

create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Column grants above limit this to full_name + phone.

-- =====================================================================
-- staff_members
-- =====================================================================
create policy "members read staff" on public.staff_members
  for select to authenticated using (public.is_org_member(organization_id));

create policy "read own staff record" on public.staff_members
  for select to authenticated using (profile_id = auth.uid());

create policy "owner manages staff" on public.staff_members
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

-- =====================================================================
-- customers
-- =====================================================================
create policy "members read customers" on public.customers
  for select to authenticated using (public.is_org_member(organization_id));

create policy "customer reads own record" on public.customers
  for select to authenticated using (profile_id = auth.uid());

create policy "members create customers (walk-ins)" on public.customers
  for insert to authenticated with check (public.is_org_member(organization_id));

create policy "customer creates own record" on public.customers
  for insert to authenticated
  with check (
    profile_id = auth.uid() and is_walk_in = false and type = 'Registered'
    and exists (select 1 from public.organizations o
                where o.id = organization_id and o.status = 'active'));

create policy "owner updates customers" on public.customers
  for update to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "customer updates own record" on public.customers
  for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());
-- status/type/is_walk_in/org/profile are protected by trigger.

create policy "owner deletes customers" on public.customers
  for delete to authenticated using (public.is_org_owner(organization_id));

-- =====================================================================
-- categories, brands (public storefront read)
-- =====================================================================
create policy "public reads categories" on public.categories
  for select to anon, authenticated
  using (exists (select 1 from public.organizations o
                 where o.id = organization_id and o.status = 'active'));

create policy "members read categories" on public.categories
  for select to authenticated using (public.is_org_member(organization_id));

create policy "owner writes categories" on public.categories
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "public reads active brands" on public.brands
  for select to anon, authenticated
  using (status = 'active'
         and exists (select 1 from public.organizations o
                     where o.id = organization_id and o.status = 'active'));

create policy "members read brands" on public.brands
  for select to authenticated using (public.is_org_member(organization_id));

create policy "owner writes brands" on public.brands
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

-- =====================================================================
-- suppliers, supplier_brands (back office only)
-- =====================================================================
create policy "members read suppliers" on public.suppliers
  for select to authenticated using (public.is_org_member(organization_id));
create policy "owner writes suppliers" on public.suppliers
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "members read supplier brands" on public.supplier_brands
  for select to authenticated using (public.is_org_member(organization_id));
create policy "owner writes supplier brands" on public.supplier_brands
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

-- =====================================================================
-- products, product_images, product_variants
-- Public sees ACTIVE products of ACTIVE organizations only. The photo and
-- variant policies simply ask "can I see the parent product?" — products'
-- own RLS answers it, so the rule is defined in one place.
-- =====================================================================
create policy "public reads active products" on public.products
  for select to anon, authenticated
  using (status = 'active'
         and exists (select 1 from public.organizations o
                     where o.id = organization_id and o.status = 'active'));

create policy "members read all own products" on public.products
  for select to authenticated using (public.is_org_member(organization_id));

create policy "owner writes products" on public.products
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "read photos of visible products" on public.product_images
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy "owner writes photos" on public.product_images
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "read variants of visible products" on public.product_variants
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy "owner writes variants" on public.product_variants
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

-- =====================================================================
-- transactions, transaction_items, order_status_history
-- =====================================================================
create policy "members read transactions" on public.transactions
  for select to authenticated using (public.is_org_member(organization_id));

create policy "customer reads own transactions" on public.transactions
  for select to authenticated
  using (customer_id in (select public.my_customer_ids()));

create policy "members create transactions" on public.transactions
  for insert to authenticated with check (public.is_org_member(organization_id));

create policy "customer creates own pending online order" on public.transactions
  for insert to authenticated
  with check (
    channel = 'online-order' and status = 'Pending'
    and customer_id in (select public.my_customer_ids())
    and exists (select 1 from public.customers c
                where c.id = customer_id and c.organization_id = transactions.organization_id));

create policy "members update transactions" on public.transactions
  for update to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

create policy "customer cancels own pending order" on public.transactions
  for update to authenticated
  using (customer_id in (select public.my_customer_ids()) and status = 'Pending')
  with check (customer_id in (select public.my_customer_ids()) and status = 'Cancelled');
-- Money / tracking columns are protected by trigger.

create policy "read items of visible transactions" on public.transaction_items
  for select to authenticated
  using (exists (select 1 from public.transactions t where t.id = transaction_id));

create policy "add items to own or org transactions" on public.transaction_items
  for insert to authenticated
  with check (
    exists (select 1 from public.transactions t
            where t.id = transaction_id
              and t.organization_id = transaction_items.organization_id
              and (public.is_org_member(t.organization_id)
                   or (t.customer_id in (select public.my_customer_ids())
                       and t.status = 'Pending'))));

create policy "owner edits items" on public.transaction_items
  for update to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "read history of visible transactions" on public.order_status_history
  for select to authenticated
  using (exists (select 1 from public.transactions t where t.id = transaction_id));

create policy "add history to own or org transactions" on public.order_status_history
  for insert to authenticated
  with check (
    exists (select 1 from public.transactions t
            where t.id = transaction_id
              and t.organization_id = order_status_history.organization_id
              and (public.is_org_member(t.organization_id)
                   or t.customer_id in (select public.my_customer_ids()))));

-- =====================================================================
-- inventory (back office only; customers never write stock)
-- =====================================================================
create policy "members read stock movements" on public.stock_movements
  for select to authenticated using (public.is_org_member(organization_id));
create policy "members add stock movements" on public.stock_movements
  for insert to authenticated with check (public.is_org_member(organization_id));
create policy "owner edits stock movements" on public.stock_movements
  for update to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));
create policy "owner deletes stock movements" on public.stock_movements
  for delete to authenticated using (public.is_org_owner(organization_id));

create policy "members read stock orders" on public.stock_orders
  for select to authenticated using (public.is_org_member(organization_id));
create policy "owner writes stock orders" on public.stock_orders
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "members read stock order items" on public.stock_order_items
  for select to authenticated using (public.is_org_member(organization_id));
create policy "owner writes stock order items" on public.stock_order_items
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "members read stock order history" on public.stock_order_history
  for select to authenticated using (public.is_org_member(organization_id));
create policy "owner writes stock order history" on public.stock_order_history
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "members read stock received" on public.stock_received
  for select to authenticated using (public.is_org_member(organization_id));
create policy "owner writes stock received" on public.stock_received
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

-- =====================================================================
-- reviews, inquiries
-- =====================================================================
create policy "read reviews of visible products" on public.reviews
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));

create policy "customer writes own review" on public.reviews
  for insert to authenticated
  with check (customer_id in (select public.my_customer_ids()));

create policy "customer edits own review" on public.reviews
  for update to authenticated
  using (customer_id in (select public.my_customer_ids()))
  with check (customer_id in (select public.my_customer_ids()));
-- reply columns are protected by trigger.

create policy "owner replies to reviews" on public.reviews
  for update to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

create policy "customer deletes own review" on public.reviews
  for delete to authenticated using (customer_id in (select public.my_customer_ids()));
create policy "owner deletes reviews" on public.reviews
  for delete to authenticated using (public.is_org_owner(organization_id));

create policy "members read inquiries" on public.inquiries
  for select to authenticated using (public.is_org_member(organization_id));
create policy "customer reads own inquiries" on public.inquiries
  for select to authenticated using (customer_id in (select public.my_customer_ids()));
create policy "customer creates own inquiry" on public.inquiries
  for insert to authenticated
  with check (customer_id in (select public.my_customer_ids()) and status = 'Open');
create policy "owner updates inquiries" on public.inquiries
  for update to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

-- =====================================================================
-- cart + wishlist: ONLY the owning customer (and super admin)
-- =====================================================================
create policy "customer manages own cart" on public.cart_items
  for all to authenticated
  using (customer_id in (select public.my_customer_ids()))
  with check (customer_id in (select public.my_customer_ids()));

create policy "customer manages own wishlist" on public.wishlist_items
  for all to authenticated
  using (customer_id in (select public.my_customer_ids()))
  with check (customer_id in (select public.my_customer_ids()));

-- =====================================================================
-- audit + sync
-- =====================================================================
create policy "owner reads activity logs" on public.activity_logs
  for select to authenticated using (public.is_org_owner(organization_id));
create policy "members and customers add logs" on public.activity_logs
  for insert to authenticated
  with check (public.is_org_member(organization_id)
              or customer_id in (select public.my_customer_ids()));

create policy "members read sync log" on public.company_sync_log
  for select to authenticated using (public.is_org_member(organization_id));
create policy "owner writes sync log" on public.company_sync_log
  for all to authenticated
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

-- =====================================================================
-- Storage: public bucket for product photos, written only by the owner
-- of the organization whose id is the FIRST folder of the file path:
--     product-images/<organization_id>/<product>/<file>
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "product images public read" on storage.objects;
drop policy if exists "product images owner insert" on storage.objects;
drop policy if exists "product images owner update" on storage.objects;
drop policy if exists "product images owner delete" on storage.objects;

create policy "product images public read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'product-images');

create policy "product images owner insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (public.is_super_admin()
         or ((storage.foldername(name))[1] = public.current_org_id()::text
             and public.is_org_owner(public.current_org_id()))));

create policy "product images owner update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'product-images'
    and (public.is_super_admin()
         or ((storage.foldername(name))[1] = public.current_org_id()::text
             and public.is_org_owner(public.current_org_id()))));

create policy "product images owner delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (public.is_super_admin()
         or ((storage.foldername(name))[1] = public.current_org_id()::text
             and public.is_org_owner(public.current_org_id()))));

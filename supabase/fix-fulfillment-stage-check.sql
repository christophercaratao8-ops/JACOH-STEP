begin;
alter table public.transactions drop constraint transactions_fulfillment_stage_check;
alter table public.transactions add constraint transactions_fulfillment_stage_check check (fulfillment_stage is null or (status = 'Pending' and fulfillment_stage = 'Placed') or (status = 'Processing' and fulfillment_stage in ('Packed','Shipped','Out for Delivery')) or (status = 'Completed' and fulfillment_stage = 'Delivered') or status in ('Cancelled','Refunded')) not valid;
commit;

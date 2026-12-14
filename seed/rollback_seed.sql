-- Rollback script for OLAP historical seed orders (2023-2025)
-- Deletes only rows recorded in public.olap_seed_log for JACOH STEP.

BEGIN;

DELETE FROM public.refunds
WHERE id IN (
  SELECT row_id FROM public.olap_seed_log WHERE table_name = 'refunds'
);

DELETE FROM public.transaction_items
WHERE id IN (
  SELECT row_id FROM public.olap_seed_log WHERE table_name = 'transaction_items'
);

DELETE FROM public.transactions
WHERE id IN (
  SELECT row_id FROM public.olap_seed_log WHERE table_name = 'transactions'
);

DELETE FROM public.olap_seed_log
WHERE organization_id = '00000000-0000-4000-8000-000000000001';

COMMIT;

-- =====================================================================
-- JACOH STEP — Live Customer Order Tracking (Realtime + Out for Delivery)
-- Run this in Supabase SQL Editor. Safe & idempotent.
-- Does NOT loosen any RLS policy.
-- =====================================================================

-- 1) Enable Realtime on transactions & order_status_history (guarded)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'transactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'order_status_history'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.order_status_history;
  END IF;
END $$;

-- Required for filtered UPDATE events (e.g. customer_id=eq.<id>)
ALTER TABLE public.transactions REPLICA IDENTITY FULL;

-- 2) Update advance_order_stage to support 'Out for Delivery',
--    enforce forward-only order, generate tracking on Shipped,
--    and insert into order_status_history on EVERY stage change.
CREATE OR REPLACE FUNCTION public.advance_order_stage(
  p_order_id uuid,
  p_next_stage text,
  p_courier text DEFAULT NULL,
  p_tracking_number text DEFAULT NULL
)
RETURNS public.transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx public.transactions;
  v_staff_id uuid;
  v_staff_role text;
  v_cur_stage text;
  v_cur_rank int;
  v_next_rank int;
  v_tracking text;
  v_courier text;
  v_new_status text;
BEGIN
  SELECT * INTO v_tx FROM public.transactions WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF NOT (public.is_org_member(v_tx.organization_id) OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF v_tx.status IN ('Cancelled', 'Refunded', 'Voided') THEN
    RAISE EXCEPTION 'Cannot advance a % order', v_tx.status;
  END IF;

  SELECT id, role INTO v_staff_id, v_staff_role
  FROM public.staff_members
  WHERE profile_id = auth.uid() AND organization_id = v_tx.organization_id
  LIMIT 1;

  v_cur_stage := COALESCE(
    NULLIF(v_tx.fulfillment_stage, ''),
    CASE v_tx.status
      WHEN 'Pending' THEN 'Placed'
      WHEN 'Processing' THEN 'Packed'
      WHEN 'Packed' THEN 'Packed'
      WHEN 'Shipped' THEN 'Shipped'
      WHEN 'Out for Delivery' THEN 'Out for Delivery'
      WHEN 'Delivered' THEN 'Delivered'
      WHEN 'Completed' THEN 'Delivered'
      ELSE 'Placed'
    END
  );

  v_cur_rank := CASE v_cur_stage
    WHEN 'Placed' THEN 1
    WHEN 'Packed' THEN 2
    WHEN 'Shipped' THEN 3
    WHEN 'Out for Delivery' THEN 4
    WHEN 'Delivered' THEN 5
    ELSE 0
  END;

  v_next_rank := CASE p_next_stage
    WHEN 'Packed' THEN 2
    WHEN 'Shipped' THEN 3
    WHEN 'Out for Delivery' THEN 4
    WHEN 'Delivered' THEN 5
    ELSE 0
  END;

  IF v_next_rank = 0 THEN
    RAISE EXCEPTION 'Invalid stage: %', p_next_stage;
  END IF;

  IF v_next_rank <= v_cur_rank THEN
    RAISE EXCEPTION 'Order must move forward only (% -> % is not allowed)', v_cur_stage, p_next_stage;
  END IF;

  v_courier := COALESCE(NULLIF(trim(p_courier), ''), NULLIF(trim(v_tx.courier), ''), 'J&T Express');
  v_tracking := COALESCE(NULLIF(trim(p_tracking_number), ''), NULLIF(trim(v_tx.tracking_number), ''));
  IF p_next_stage = 'Shipped' AND v_tracking IS NULL THEN
    v_tracking := 'TRK-' || upper(substr(replace(v_tx.id::text, '-', ''), 1, 8));
  END IF;

  v_new_status := CASE p_next_stage
    WHEN 'Packed' THEN 'Processing'
    WHEN 'Shipped' THEN 'Processing'
    WHEN 'Out for Delivery' THEN 'Processing'
    WHEN 'Delivered' THEN 'Completed'
    ELSE v_tx.status
  END;

  UPDATE public.transactions
  SET
    fulfillment_stage = p_next_stage,
    status = v_new_status,
    courier = v_courier,
    tracking_number = COALESCE(v_tracking, tracking_number),
    shipped_at = CASE WHEN p_next_stage = 'Shipped' AND shipped_at IS NULL THEN now() ELSE shipped_at END,
    delivered_at = CASE WHEN p_next_stage = 'Delivered' AND delivered_at IS NULL THEN now() ELSE delivered_at END,
    tracking_stage = v_next_rank - 1,
    updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_tx;

  INSERT INTO public.order_status_history (
    organization_id,
    transaction_id,
    status,
    changed_by_staff_id,
    changed_by_role,
    date,
    note
  ) VALUES (
    v_tx.organization_id,
    v_tx.id,
    p_next_stage,
    v_staff_id,
    COALESCE(v_staff_role, 'staff'),
    now(),
    CASE
      WHEN p_next_stage = 'Shipped' AND v_tracking IS NOT NULL THEN 'Tracking: ' || v_tracking
      ELSE NULL
    END
  );

  RETURN v_tx;
END;
$$;

-- 3) Backfill: insert 1 history row for existing orders that have no history rows
INSERT INTO public.order_status_history (
  organization_id,
  transaction_id,
  status,
  changed_by_role,
  date,
  note
)
SELECT
  t.organization_id,
  t.id,
  COALESCE(
    NULLIF(t.fulfillment_stage, ''),
    CASE t.status
      WHEN 'Pending' THEN 'Placed'
      WHEN 'Processing' THEN 'Packed'
      WHEN 'Completed' THEN 'Delivered'
      ELSE t.status
    END
  ),
  'system',
  COALESCE(t.date, t.created_at, now()),
  'Backfilled initial status'
FROM public.transactions t
WHERE NOT EXISTS (
  SELECT 1 FROM public.order_status_history h WHERE h.transaction_id = t.id
);

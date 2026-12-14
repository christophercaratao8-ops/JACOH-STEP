-- =====================================================================
-- JACOH STEP — PayMongo Hosted Checkout (Test / Live)
-- Write only — run manually in Supabase SQL Editor.
-- =====================================================================

-- 1) Payment tracking columns on transactions
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS paymongo_checkout_id text,
  ADD COLUMN IF NOT EXISTS paymongo_payment_id text,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'paid', 'cancelled', 'expired', 'needs_refund_review')),
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

CREATE INDEX IF NOT EXISTS tx_paymongo_checkout_idx
  ON public.transactions (paymongo_checkout_id)
  WHERE paymongo_checkout_id IS NOT NULL;

-- 2) Webhook idempotency table (service_role only)
CREATE TABLE IF NOT EXISTS public.paymongo_webhook_events (
  id text PRIMARY KEY,
  event_type text NOT NULL,
  transaction_id uuid REFERENCES public.transactions (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.paymongo_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.paymongo_webhook_events FROM PUBLIC, anon, authenticated;

-- 3) Prevent customers/staff from mutating payment_status or PayMongo IDs directly
CREATE OR REPLACE FUNCTION public.guard_jacoh_payment_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.payment_status IS DISTINCT FROM OLD.payment_status
       OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
       OR NEW.paymongo_checkout_id IS DISTINCT FROM OLD.paymongo_checkout_id
       OR NEW.paymongo_payment_id IS DISTINCT FROM OLD.paymongo_payment_id THEN
      RAISE EXCEPTION 'Payment status can only be updated by the payment webhook';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_jacoh_payment_columns ON public.transactions;
CREATE TRIGGER trg_guard_jacoh_payment_columns
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_jacoh_payment_columns();

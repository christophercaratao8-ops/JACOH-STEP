-- Phase 2: Invited staff self-activation after setting password
-- Only transitions the authenticated user's own staff_members row
-- from 'pending-setup' to 'active'.

CREATE OR REPLACE FUNCTION public.activate_own_staff_account()
RETURNS public.staff_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_staff public.staff_members;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  UPDATE public.staff_members
  SET status = 'active',
      updated_at = now()
  WHERE profile_id = auth.uid()
    AND status = 'pending-setup'
  RETURNING * INTO v_staff;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending staff setup found for this account.';
  END IF;

  RETURN v_staff;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_own_staff_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_own_staff_account() TO authenticated;

-- ============================================================================
-- ROLLBACK SQL (run manually only if reverting Phase 2):
-- REVOKE EXECUTE ON FUNCTION public.activate_own_staff_account() FROM authenticated;
-- DROP FUNCTION IF EXISTS public.activate_own_staff_account();
-- ============================================================================

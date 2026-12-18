-- =====================================================================
-- JACOH STEP — Phase 1: Owner Staff Management (Edit & Toggle Status)
-- =====================================================================

CREATE OR REPLACE FUNCTION public.owner_manage_staff(
  p_staff_id uuid,
  p_action text, -- 'update' | 'toggle_status'
  p_name text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_role text DEFAULT NULL
)
RETURNS public.staff_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_staff public.staff_members;
  v_next_status text;
  v_next_role text;
  v_active_owners int;
BEGIN
  SELECT * INTO v_staff FROM public.staff_members WHERE id = p_staff_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Staff member not found.'; END IF;

  IF NOT (public.is_org_owner(v_staff.organization_id) OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Only the organization owner can manage staff.';
  END IF;

  IF p_action = 'toggle_status' THEN
    IF v_staff.profile_id = auth.uid() THEN
      RAISE EXCEPTION 'You cannot deactivate your own account.';
    END IF;
    IF v_staff.status NOT IN ('active', 'inactive') THEN
      RAISE EXCEPTION 'Only active or inactive staff can be toggled.';
    END IF;
    v_next_status := CASE WHEN v_staff.status = 'active' THEN 'inactive' ELSE 'active' END;
    IF v_staff.role = 'owner' AND v_next_status = 'inactive' THEN
      SELECT COUNT(*)::int INTO v_active_owners
      FROM public.staff_members
      WHERE organization_id = v_staff.organization_id AND role = 'owner' AND status = 'active' AND id <> v_staff.id;
      IF v_active_owners = 0 THEN
        RAISE EXCEPTION 'Cannot deactivate the last active owner.';
      END IF;
    END IF;

    UPDATE public.staff_members SET status = v_next_status, updated_at = now()
    WHERE id = v_staff.id RETURNING * INTO v_staff;

    IF v_staff.profile_id IS NOT NULL THEN
      UPDATE public.profiles SET status = v_next_status, updated_at = now()
      WHERE id = v_staff.profile_id;
    END IF;
    RETURN v_staff;
  END IF;

  IF p_action = 'update' THEN
    v_next_role := COALESCE(NULLIF(trim(p_role), ''), v_staff.role);
    IF v_next_role NOT IN ('owner', 'staff') THEN
      RAISE EXCEPTION 'Invalid role.';
    END IF;
    IF v_staff.role = 'owner' AND v_next_role <> 'owner' THEN
      IF v_staff.profile_id = auth.uid() THEN
        RAISE EXCEPTION 'You cannot demote your own account.';
      END IF;
      SELECT COUNT(*)::int INTO v_active_owners
      FROM public.staff_members
      WHERE organization_id = v_staff.organization_id AND role = 'owner' AND status = 'active' AND id <> v_staff.id;
      IF v_active_owners = 0 THEN
        RAISE EXCEPTION 'Cannot demote the last active owner.';
      END IF;
    END IF;

    UPDATE public.staff_members
    SET name = COALESCE(NULLIF(trim(p_name), ''), name),
        phone = COALESCE(trim(p_phone), phone),
        role = v_next_role,
        updated_at = now()
    WHERE id = v_staff.id RETURNING * INTO v_staff;

    IF v_staff.profile_id IS NOT NULL THEN
      UPDATE public.profiles
      SET full_name = v_staff.name,
          phone = v_staff.phone,
          role = CASE WHEN v_next_role = 'owner' THEN 'org_owner'::public.user_role ELSE 'org_staff'::public.user_role END,
          updated_at = now()
      WHERE id = v_staff.profile_id;
    END IF;
    RETURN v_staff;
  END IF;

  RAISE EXCEPTION 'Unknown action: %', p_action;
END;
$$;

REVOKE ALL ON FUNCTION public.owner_manage_staff(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_manage_staff(uuid, text, text, text, text) TO authenticated;

-- =====================================================================
-- ROLLBACK SQL (Do not run during migration — run manually only to revert)
-- =====================================================================
-- DROP FUNCTION IF EXISTS public.owner_manage_staff(uuid, text, text, text, text);

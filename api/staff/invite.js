import { createClient } from "@supabase/supabase-js"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_INVITES_PER_HOUR = 5

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." })
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const redirectTo = process.env.STAFF_INVITE_REDIRECT_URL

  const missing = []
  if (!supabaseUrl) missing.push("SUPABASE_URL")
  if (!serviceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY")
  if (!redirectTo) missing.push("STAFF_INVITE_REDIRECT_URL")
  if (missing.length) {
    return res.status(500).json({
      error: `Server invite configuration missing. Missing: ${missing.join(", ")}`,
    })
  }

  const authHeader = req.headers.authorization || ""
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : ""
  if (!token) {
    return res.status(401).json({ error: "Authentication required." })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  try {
    const { data: userData, error: authErr } = await adminClient.auth.getUser(token)
    if (authErr || !userData?.user) {
      return res.status(401).json({ error: "Invalid or expired session." })
    }

    const { data: callerProfile, error: profileErr } = await adminClient
      .from("profiles")
      .select("id, role, status, organization_id")
      .eq("id", userData.user.id)
      .single()

    if (
      profileErr ||
      !callerProfile ||
      callerProfile.status !== "active" ||
      !["org_owner", "super_admin"].includes(callerProfile.role)
    ) {
      return res.status(403).json({ error: "Only active owners can invite staff." })
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {}
    if (
      callerProfile.role === "org_owner" &&
      body.organizationId &&
      body.organizationId !== callerProfile.organization_id
    ) {
      return res.status(403).json({ error: "Forbidden organization." })
    }

    const organizationId =
      callerProfile.role === "super_admin" && body.organizationId
        ? body.organizationId
        : callerProfile.organization_id

    if (!organizationId) {
      return res.status(400).json({ error: "Organization is required." })
    }

    const fullName = String(body.name || body.fullName || "").trim()
    const email = String(body.email || "").trim().toLowerCase()
    const phone = String(body.phone || "").trim() || null

    if (!fullName) {
      return res.status(400).json({ error: "Staff full name is required." })
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." })
    }

    const [{ data: existingProfile, error: pCheckErr }, { data: existingStaff, error: sCheckErr }] =
      await Promise.all([
        adminClient.from("profiles").select("id").ilike("email", email).limit(1),
        adminClient.from("staff_members").select("id").ilike("email", email).limit(1),
      ])

    if (pCheckErr || sCheckErr) {
      return res.status(500).json({ error: "Unable to verify email availability." })
    }
    if ((existingProfile && existingProfile.length > 0) || (existingStaff && existingStaff.length > 0)) {
      return res.status(409).json({ error: "An account or staff member with this email already exists." })
    }

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const { count: recentCount, error: rateErr } = await adminClient
      .from("staff_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .gte("invited_at", oneHourAgo)

    if (rateErr) {
      return res.status(500).json({ error: "Unable to verify invite rate limit." })
    }
    if ((recentCount || 0) >= MAX_INVITES_PER_HOUR) {
      return res.status(429).json({
        error: "Invite limit reached (max 5 staff invites per hour). Please try again later.",
      })
    }

    const { data: inviteData, error: inviteErr } = await adminClient.auth.admin.inviteUserByEmail(
      email,
      {
        redirectTo,
        data: {
          full_name: fullName,
          organization_id: organizationId,
          role: "org_staff",
        },
      },
    )

    const createdUserId = inviteData?.user?.id
    if (inviteErr || !createdUserId) {
      const msg = String(inviteErr?.message || "").toLowerCase()
      if (msg.includes("already") || msg.includes("registered") || msg.includes("exists")) {
        return res.status(409).json({ error: "An account with this email already exists." })
      }
      return res.status(400).json({ error: "Could not send staff invite." })
    }

    const cleanupNewUser = async () => {
      await adminClient.from("staff_members").delete().eq("profile_id", createdUserId).catch(() => null)
      await adminClient.from("profiles").delete().eq("id", createdUserId).catch(() => null)
      await adminClient.auth.admin.deleteUser(createdUserId).catch(() => null)
    }

    const { error: upsertErr } = await adminClient.from("profiles").upsert(
      {
        id: createdUserId,
        email,
        full_name: fullName,
        phone,
        role: "org_staff",
        status: "active",
        organization_id: organizationId,
      },
      { onConflict: "id" },
    )

    if (upsertErr) {
      await cleanupNewUser()
      return res.status(500).json({ error: "Could not finalize staff profile." })
    }

    const { data: staffRow, error: staffInsertErr } = await adminClient
      .from("staff_members")
      .insert({
        organization_id: organizationId,
        profile_id: createdUserId,
        name: fullName,
        email,
        phone,
        role: "staff",
        status: "pending-setup",
        invited_at: new Date().toISOString(),
      })
      .select("id, organization_id, profile_id, name, email, phone, role, status, invited_at, created_at")
      .single()

    if (staffInsertErr || !staffRow) {
      await cleanupNewUser()
      return res.status(500).json({ error: "Could not create staff record." })
    }

    return res.status(200).json({ staff: staffRow })
  } catch {
    return res.status(500).json({ error: "Unexpected server error while inviting staff." })
  }
}

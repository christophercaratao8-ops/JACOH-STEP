import { createClient } from "@supabase/supabase-js"

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" })
  }

  const cronSecret = process.env.CRON_SECRET
  const authHeader = req.headers.authorization || ""
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
  const headerSecret = req.headers["x-cron-secret"] || bearer
  if (!cronSecret || headerSecret !== cronSecret) {
    return res.status(401).json({ error: "Unauthorized" })
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const paymongoSecret = process.env.PAYMONGO_SECRET_KEY
  const missing = []
  if (!supabaseUrl) missing.push("SUPABASE_URL")
  if (!serviceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY")
  if (!paymongoSecret) missing.push("PAYMONGO_SECRET_KEY")
  if (missing.length) {
    return res.status(500).json({ error: `Server configuration missing. Missing: ${missing.join(", ")}` })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey)
  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString()

  const { data: staleOrders, error: qErr } = await adminClient
    .from("transactions")
    .select("id, paymongo_checkout_id, status, payment_status")
    .eq("channel", "online-order")
    .eq("status", "Pending")
    .eq("payment_status", "unpaid")
    .not("paymongo_checkout_id", "is", null)
    .lt("created_at", cutoff)
    .limit(50)

  if (qErr) {
    return res.status(500).json({ error: qErr.message })
  }

  const authBasic = `Basic ${Buffer.from(`${paymongoSecret}:`).toString("base64")}`
  const results = []

  for (const order of staleOrders || []) {
    try {
      // 1. Check current PayMongo session state first
      const getResp = await fetch(
        `https://api.paymongo.com/v1/checkout_sessions/${order.paymongo_checkout_id}`,
        { headers: { Authorization: authBasic } },
      )
      if (getResp.ok) {
        const getJson = await getResp.json()
        const payments = getJson?.data?.attributes?.payments || []
        const hasPaidOrProcessing = payments.some((p) =>
          ["paid", "processing", "awaiting_next_action"].includes(p?.attributes?.status),
        )
        if (hasPaidOrProcessing) {
          results.push({ id: order.id, skipped: "payment_paid_or_processing" })
          continue
        }
      }

      // 2. Expire the PayMongo checkout session
      await fetch(
        `https://api.paymongo.com/v1/checkout_sessions/${order.paymongo_checkout_id}/expire`,
        { method: "POST", headers: { Authorization: authBasic } },
      )

      // 3. Cancel order and restore stock once
      const { error: cancelErr } = await adminClient.rpc("cancel_order", {
        p_transaction_id: order.id,
        p_reason: "Unpaid online order expired after 30 minutes",
      })
      if (!cancelErr) {
        await adminClient
          .from("transactions")
          .update({ payment_status: "expired" })
          .eq("id", order.id)
          .eq("payment_status", "unpaid")
        results.push({ id: order.id, status: "expired_and_cancelled" })
      } else {
        results.push({ id: order.id, error: cancelErr.message })
      }
    } catch (e) {
      results.push({ id: order.id, error: e.message })
    }
  }

  return res.status(200).json({ checked: (staleOrders || []).length, results })
}

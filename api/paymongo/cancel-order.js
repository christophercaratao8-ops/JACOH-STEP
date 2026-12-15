import { createClient } from "@supabase/supabase-js"

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" })
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const paymongoSecret = process.env.PAYMONGO_SECRET_KEY

  const missing = []
  if (!supabaseUrl) missing.push("SUPABASE_URL")
  if (!supabaseAnonKey) missing.push("SUPABASE_ANON_KEY")
  if (!serviceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY")
  if (!paymongoSecret) missing.push("PAYMONGO_SECRET_KEY")
  if (missing.length) {
    return res.status(500).json({ error: `Server configuration missing. Missing: ${missing.join(", ")}` })
  }

  const authHeader = req.headers.authorization || ""
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
  if (!token) return res.status(401).json({ error: "Missing authorization token." })

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const adminClient = createClient(supabaseUrl, serviceRoleKey)

  const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {}
  const { transactionId, reason } = body
  if (!transactionId) return res.status(400).json({ error: "transactionId is required" })

  const { data: tx, error: txErr } = await userClient
    .from("transactions")
    .select("id, paymongo_checkout_id, status, fulfillment_stage, payment_status")
    .eq("id", transactionId)
    .single()

  if (txErr || !tx) return res.status(404).json({ error: "Order not found." })
  if (tx.payment_status === "paid") {
    return res.status(400).json({ error: "Paid orders cannot be cancelled here." })
  }
  if (tx.status === "Cancelled" || tx.status === "Refunded") {
    return res.status(400).json({ error: "This order is already cancelled." })
  }
  if (["Shipped", "Out for Delivery", "Delivered"].includes(tx.fulfillment_stage)) {
    return res.status(400).json({ error: "Orders that are already shipped or out for delivery cannot be cancelled." })
  }

  if (tx.paymongo_checkout_id) {
    const authBasic = `Basic ${Buffer.from(`${paymongoSecret}:`).toString("base64")}`
    const getResp = await fetch(
      `https://api.paymongo.com/v1/checkout_sessions/${tx.paymongo_checkout_id}`,
      { headers: { Authorization: authBasic } },
    ).catch(() => null)

    if (getResp?.ok) {
      const getJson = await getResp.json().catch(() => null)
      const payments = getJson?.data?.attributes?.payments || []
      const hasPaidOrProcessing = payments.some((p) =>
        ["paid", "processing", "awaiting_next_action"].includes(p?.attributes?.status),
      )
      if (hasPaidOrProcessing) {
        return res.status(400).json({
          error: "Payment is already processing or completed for this order.",
        })
      }
    }

    await fetch(
      `https://api.paymongo.com/v1/checkout_sessions/${tx.paymongo_checkout_id}/expire`,
      { method: "POST", headers: { Authorization: authBasic } },
    ).catch(() => null)
  }

  const { data: cancelled, error: cancelErr } = await userClient.rpc("cancel_order", {
    p_transaction_id: tx.id,
    p_reason: reason || "Cancelled by customer",
  })
  if (cancelErr) return res.status(400).json({ error: cancelErr.message })

  await adminClient
    .from("transactions")
    .update({ payment_status: "cancelled" })
    .eq("id", tx.id)
    .eq("payment_status", "unpaid")

  return res.status(200).json({ cancelled })
}

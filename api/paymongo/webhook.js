import crypto from "crypto"
import { createClient } from "@supabase/supabase-js"

export const config = {
  api: {
    bodyParser: false,
  },
}

async function readRawBody(req) {
  const chunks = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk)
  }
  return Buffer.concat(chunks)
}

function verifyPaymongoSignature(rawBody, sigHeader, secret) {
  if (!sigHeader || !secret) return false
  const parts = Object.fromEntries(
    String(sigHeader)
      .split(",")
      .map((kv) => kv.split("=").map((s) => s.trim())),
  )
  const timestamp = parts.t
  const expectedSig = parts.te || parts.li
  if (!timestamp || !expectedSig) return false

  const signedPayload = `${timestamp}.${rawBody.toString("utf8")}`
  const computed = crypto
    .createHmac("sha256", secret)
    .update(signedPayload)
    .digest("hex")

  const a = Buffer.from(computed, "hex")
  const b = Buffer.from(expectedSig, "hex")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" })
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const webhookSecret = process.env.PAYMONGO_WEBHOOK_SECRET

  const missing = []
  if (!supabaseUrl) missing.push("SUPABASE_URL")
  if (!serviceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY")
  if (!webhookSecret) missing.push("PAYMONGO_WEBHOOK_SECRET")
  if (missing.length) {
    return res.status(500).json({ error: `Webhook configuration missing. Missing: ${missing.join(", ")}` })
  }

  const rawBody = await readRawBody(req)
  const sigHeader = req.headers["paymongo-signature"]

  if (!verifyPaymongoSignature(rawBody, sigHeader, webhookSecret)) {
    return res.status(400).json({ error: "Invalid Paymongo-Signature" })
  }

  const payload = JSON.parse(rawBody.toString("utf8"))
  const eventId = payload?.data?.id
  const eventType = payload?.data?.attributes?.type
  const session = payload?.data?.attributes?.data
  const checkoutId = session?.id
  const txId = session?.attributes?.metadata?.transaction_id

  if (eventType !== "checkout_session.payment.paid" || !txId || !checkoutId) {
    return res.status(200).json({ received: true, ignored: true })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey)

  const { data: tx } = await adminClient
    .from("transactions")
    .select("id, total, status, payment_status, paymongo_checkout_id")
    .eq("id", txId)
    .single()

  if (!tx) {
    return res.status(200).json({ received: true, missing_tx: true })
  }

  // Already marked paid -> idempotent return
  if (tx.payment_status === "paid" || tx.payment_status === "needs_refund_review") {
    return res.status(200).json({ received: true, already_paid: true })
  }

  const payment = session?.attributes?.payments?.[0]
  const paidAmount = Number(payment?.attributes?.amount || 0)
  const expectedAmount = Math.round(Number(tx.total || 0) * 100)

  if (tx.paymongo_checkout_id && tx.paymongo_checkout_id !== checkoutId) {
    return res.status(400).json({ error: "Checkout ID mismatch" })
  }
  if (paidAmount !== expectedAmount) {
    return res.status(400).json({ error: "Paid amount mismatch" })
  }

  const nextPaymentStatus = tx.status === "Cancelled" ? "needs_refund_review" : "paid"

  // Atomic conditional update: only marks paid once even under concurrent retries
  const { data: updated } = await adminClient
    .from("transactions")
    .update({
      payment_status: nextPaymentStatus,
      paymongo_payment_id: payment?.id || null,
      paid_at: new Date().toISOString(),
    })
    .eq("id", tx.id)
    .not("payment_status", "in", '("paid","needs_refund_review")')
    .select("id")

  if (eventId && updated?.length) {
    await adminClient
      .from("paymongo_webhook_events")
      .upsert(
        { id: eventId, event_type: eventType, transaction_id: tx.id },
        { onConflict: "id", ignoreDuplicates: true },
      )
  }

  return res.status(200).json({
    received: true,
    payment_status: nextPaymentStatus,
    updated: Boolean(updated?.length),
  })
}

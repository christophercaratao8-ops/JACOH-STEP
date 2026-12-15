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
    return res.status(500).json({ error: `Server payment configuration missing. Missing: ${missing.join(", ")}` })
  }

  const authHeader = req.headers.authorization || ""
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
  if (!token) {
    return res.status(401).json({ error: "Missing authorization token." })
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const adminClient = createClient(supabaseUrl, serviceRoleKey)

  try {
    const { data: authData, error: authErr } = await userClient.auth.getUser()
    if (authErr || !authData?.user) {
      return res.status(401).json({ error: "Invalid session." })
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {}
    const origin = req.headers.origin || `https://${req.headers.host}`

    let tx = null

    if (body.transactionId) {
      // Retry payment on an existing Pending unpaid order (no duplicate order)
      const { data: existingTx, error: txErr } = await userClient
        .from("transactions")
        .select("id, organization_id, record_number, total, status, payment_status")
        .eq("id", body.transactionId)
        .single()

      if (txErr || !existingTx) {
        return res.status(404).json({ error: "Order not found." })
      }
      if (existingTx.status !== "Pending" || existingTx.payment_status === "paid") {
        return res.status(400).json({ error: "Order is not eligible for payment retry." })
      }
      tx = existingTx
    } else {
      // Create new order server-side via place_online_order (computes prices, shipping, promo)
      await userClient.rpc("ensure_jacoh_customer_profile")
      const { data: createdTx, error: orderErr } = await userClient.rpc("place_online_order", {
        p_org_id: body.organizationId,
        p_items: (body.items || []).map((it) => ({
          variant_id: it.variantId || it.variant_id,
          qty: Number(it.qty || 1),
        })),
        p_payment_method: body.paymentMethod || "GCash",
        p_courier: body.courier || "J&T Express",
        p_delivery_address: body.deliveryAddress || "",
        p_delivery_city: body.deliveryCity || "",
        p_delivery_province: body.deliveryProvince || "",
        p_contact_number: body.contactNumber || "",
        p_discount: 0,
      })
      if (orderErr || !createdTx) {
        return res.status(400).json({ error: orderErr?.message || "Could not create order." })
      }
      tx = createdTx
    }

    const amountCentavos = Math.round(Number(tx.total || 0) * 100)
    if (amountCentavos < 2000) {
      return res.status(400).json({ error: "Minimum PayMongo checkout amount is PHP 20.00." })
    }

    const pmResp = await fetch("https://api.paymongo.com/v1/checkout_sessions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${Buffer.from(`${paymongoSecret}:`).toString("base64")}`,
      },
      body: JSON.stringify({
        data: {
          attributes: {
            send_email_receipt: true,
            show_description: true,
            show_line_items: true,
            description: `JACOH STEP Order ${tx.record_number || tx.id.slice(0, 8)}`,
            line_items: [
              {
                currency: "PHP",
                amount: amountCentavos,
                name: `JACOH STEP Order ${tx.record_number || tx.id.slice(0, 8)}`,
                quantity: 1,
              },
            ],
            payment_method_types: ["gcash", "paymaya", "qrph"],
            success_url: `${origin}/shop/orders?paymongo=success&order_id=${tx.id}`,
            cancel_url: `${origin}/shop/orders?paymongo=cancelled&order_id=${tx.id}`,
            metadata: {
              transaction_id: tx.id,
              organization_id: tx.organization_id,
            },
          },
        },
      }),
    })

    const pmJson = await pmResp.json()
    if (!pmResp.ok || !pmJson?.data?.attributes?.checkout_url) {
      if (!body.transactionId && tx?.id) {
        await adminClient.rpc("cancel_order", {
          p_transaction_id: tx.id,
          p_reason: "PayMongo checkout session creation failed",
        }).catch(() => null)
      }
      const msg = pmJson?.errors?.[0]?.detail || "Failed to create PayMongo checkout session."
      return res.status(502).json({ error: msg })
    }

    await adminClient
      .from("transactions")
      .update({ paymongo_checkout_id: pmJson.data.id })
      .eq("id", tx.id)

    return res.status(200).json({
      checkout_url: pmJson.data.attributes.checkout_url,
      transaction_id: tx.id,
    })
  } catch (err) {
    return res.status(500).json({ error: err.message || "Unexpected error" })
  }
}

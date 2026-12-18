// Supabase-backed data layer (Phase 2 — Stage A: Catalog Read + Auth).
import { supabase } from "../lib/supabase.js"

export const ORG = "jacoh-step"
export const categories = [
  "Sneakers",
  "Running & Athletic",
  "Sandals & Slippers",
  "Boots",
  "Formal & Casual",
  "Kids",
]
export const colors = [
  "Black",
  "White",
  "Gray",
  "Beige",
  "Brown",
  "Tan",
  "Red",
  "Maroon",
  "Navy",
  "Blue",
  "Green",
  "Olive",
  "Pink",
  "Yellow",
  "Orange",
  "Multicolor",
]
export const colorHex = {
  Black: "#19191b",
  White: "#ffffff",
  Gray: "#8b8b90",
  Beige: "#d7c5a4",
  Brown: "#704a31",
  Tan: "#bd9067",
  Red: "#d54342",
  Maroon: "#641b33",
  Navy: "#202d51",
  Blue: "#4379bc",
  Green: "#508555",
  Olive: "#777b40",
  Pink: "#d990aa",
  Yellow: "#e9c64c",
  Orange: "#dd7e36",
  Multicolor: "conic-gradient(#641b33,#d9822b,#8fa05a,#4379bc,#641b33)",
}

export const hash = (value) => {
  let h = 2166136261
  for (const c of String(value || ""))
    h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0).toString(16)
}

export const generation = (value) => {
  const year =
    typeof value === "string" && value.includes("-")
      ? new Date(value + "T00:00:00").getFullYear()
      : Number(value)
  return year >= 1997 && year <= 2012
    ? "Gen Z"
    : year >= 1981 && year <= 1996
      ? "Millennial"
      : "Other"
}

const STAGE_B_MSG = "Coming in Stage B: Supabase write support is not enabled yet."

const store = {
  organization: [],
  staff: [],
  customers: [],
  categories: [],
  brands: [],
  suppliers: [],
  products: [],
  productVariants: [],
  stockMovements: [],
  transactions: [],
  transactionItems: [],
  orderStatusHistory: [],
  refunds: [],
  suppliers: [],
  inventoryBatches: [],
  reviews: [],
  inquiries: [],
  activityLogs: [],
  companySyncLog: [],
  stockOrders: [],
  stockOrderItems: [],
  stockOrderHistory: [],
  stockReceived: [],
}

let activeOrgId = null

async function ensureOrgId() {
  if (activeOrgId) return activeOrgId
  if (store.organization[0]?.id) {
    activeOrgId = store.organization[0].id
    return activeOrgId
  }
  const { data, error } = await supabase.from("organizations").select("id").limit(1).single()
  if (error || !data?.id) throw new Error(error?.message || "Organization not found.")
  activeOrgId = data.id
  return activeOrgId
}

async function fetchAll(table, orgId, orderCol = "created_at") {
  const rows = []
  let from = 0
  const pageSize = 1000
  const MAX_PAGES = 50
  const MAX_ROWS = 20000
  let pages = 0
  let lastFirstId = null
  while (pages < MAX_PAGES && rows.length < MAX_ROWS) {
    pages++
    let query = supabase.from(table).select("*").range(from, from + pageSize - 1)
    if (orgId) query = query.eq("organization_id", orgId)
    if (orderCol) query = query.order(orderCol, { ascending: true })
    const { data, error } = await query
    if (error) throw new Error(`${table}: ${error.message}`)
    if (!data?.length) break
    if (data[0]?.id && data[0].id === lastFirstId) {
      console.warn(`[db] fetchAll(${table}) stopped: repeated page at offset ${from}`)
      break
    }
    lastFirstId = data[0]?.id || null
    rows.push(...data)
    if (data.length < pageSize) break
    from += pageSize
  }
  if (pages >= MAX_PAGES || rows.length >= MAX_ROWS) {
    console.warn(`[db] fetchAll(${table}) hit safety cap: ${rows.length} rows in ${pages} pages`)
  }
  console.info(`[db] fetchAll(${table}): ${rows.length} rows in ${pages} page(s)`)
  return rows.slice(0, MAX_ROWS)
}

export async function seed() {
  const slug = import.meta.env.VITE_ORG_SLUG || ORG
  const { data: orgRows, error: orgErr } = await supabase
    .from("organizations")
    .select("*")
    .eq("slug", slug)
    .limit(1)
  if (orgErr) throw new Error(`organizations: ${orgErr.message}`)
  const org = orgRows?.[0]
  if (!org) throw new Error(`Organization "${slug}" not found in Supabase.`)
  activeOrgId = org.id

  const { data: { session } } = await supabase.auth.getSession()
  const [catRows, brandRows, prodRows, imgRows, varRows, revRows, custRows] =
    await Promise.all([
      fetchAll("categories", org.id),
      fetchAll("brands", org.id),
      fetchAll("products", org.id),
      fetchAll("product_images", org.id, "sort_order"),
      fetchAll("product_variants", org.id),
      fetchAll("reviews", org.id),
      session?.user
        ? fetchAll("customers", org.id).catch((err) => {
            console.error("[db] fetchAll(customers) failed:", err)
            return []
          })
        : Promise.resolve([]),
    ])

  store.customers = custRows.map((c) => ({
    id: c.id,
    organizationId: c.organization_id,
    profileId: c.profile_id || null,
    firstName: c.first_name || "",
    lastName: c.last_name || "",
    email: c.email || "",
    phone: c.phone || "",
    address: c.address || "",
    city: c.city || "",
    province: c.province || "",
    type: c.type || (c.is_walk_in ? "Walk-in" : "Registered"),
    isWalkIn: Boolean(c.is_walk_in),
    status: c.status || "active",
    createdAt: c.created_at,
  }))

  // Catalog-only in seed(); order/admin tables load by role in restoreSession()/login()

  store.organization = [
    {
      id: org.id,
      organizationId: org.id,
      slug: org.slug,
      name: org.name,
      businessName: org.business_name || org.name,
      tagline: org.tagline || "",
      address: org.address || "",
      phone: org.phone || "",
      email: org.email || "",
      status: org.status,
      settings: org.settings || {},
      createdAt: org.created_at,
      updatedAt: org.updated_at,
    },
  ]

  store.categories = catRows.map((c) => ({
    id: c.id,
    organizationId: c.organization_id,
    name: c.name,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
  }))

  store.brands = brandRows.map((b) => ({
    id: b.id,
    organizationId: b.organization_id,
    name: b.name,
    description: b.description || "",
    logo: b.logo_path || b.name,
    status: b.status,
    createdAt: b.created_at,
    updatedAt: b.updated_at,
  }))

  const imgsByProduct = new Map()
  for (const img of imgRows) {
    if (!imgsByProduct.has(img.product_id)) imgsByProduct.set(img.product_id, [])
    imgsByProduct.get(img.product_id).push(img)
  }

  store.products = prodRows.map((p) => {
    const pImgs = (imgsByProduct.get(p.id) || []).sort(
      (a, b) => a.sort_order - b.sort_order,
    )
    const colorGalleries = {}
    const imagePositions = {}
    const defaultImgs = []
    for (const img of pImgs) {
      if (img.object_position) imagePositions[img.path] = img.object_position
      if (img.color) {
        if (!colorGalleries[img.color]) colorGalleries[img.color] = []
        colorGalleries[img.color].push(img.path)
      } else {
        defaultImgs.push(img.path)
      }
    }
    const hasColorGalleries = Object.keys(colorGalleries).length > 0
    const images = hasColorGalleries
      ? colorGalleries[p.default_color] ||
        Object.values(colorGalleries)[0] ||
        []
      : defaultImgs

    return {
      id: p.id,
      organizationId: p.organization_id,
      name: p.name,
      brandId: p.brand_id,
      categoryId: p.category_id,
      gender: p.gender,
      ...(p.age_group ? { ageGroup: p.age_group } : {}),
      price: Number(p.price),
      costPrice: Number(p.cost_price),
      description: p.description || "",
      materials: p.materials || {},
      keyFeatures: p.key_features || [],
      fit: p.fit || "",
      care: p.care || "",
      images,
      ...(hasColorGalleries ? { colorGalleries } : {}),
      ...(Object.keys(imagePositions).length ? { imagePositions } : {}),
      status: p.status,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }
  })

  store.productVariants = varRows.map((v) => ({
    id: v.id,
    organizationId: v.organization_id,
    productId: v.product_id,
    size: v.size,
    color: v.color,
    sku: v.sku,
    stockQty: v.stock_qty,
    createdAt: v.created_at,
    updatedAt: v.updated_at,
  }))

  store.reviews = revRows.map((r) => ({
    id: r.id,
    organizationId: r.organization_id,
    productId: r.product_id,
    customerId: r.customer_id,
    rating: r.rating,
    comment: r.comment || "",
    date: r.date,
    reply: r.reply || "",
    repliedByStaffId: r.replied_by_staff_id,
    repliedAt: r.replied_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }))
}

export async function list(table) {
  return store[table] || []
}

export async function one(table, id) {
  return (store[table] || []).find((x) => x.id === id)
}

export async function add(table, payload) {
  if (table === "reviews" && payload) {
    const orgId = await ensureOrgId()
    const { data, error } = await supabase
      .from("reviews")
      .insert({
        organization_id: orgId,
        product_id: payload.productId,
        customer_id: payload.customerId,
        rating: Number(payload.rating),
        comment: payload.comment || "",
        date: payload.date || new Date().toISOString(),
        reply: payload.reply || "",
      })
      .select("*")
      .single()
    if (error) {
      if (error.code === "23505") {
        throw new Error("You already reviewed this product.")
      }
      throw new Error(error.message || "Could not submit review.")
    }
    const revRows = await fetchAll("reviews", orgId).catch(() => [])
    if (revRows.length) {
      store.reviews = revRows.map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        productId: r.product_id,
        customerId: r.customer_id,
        rating: r.rating,
        comment: r.comment || "",
        date: r.date,
        reply: r.reply || "",
        repliedByStaffId: r.replied_by_staff_id,
        repliedAt: r.replied_at,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }))
    }
    return data
  }
  throw Error(STAGE_B_MSG)
}
export async function update() {
  throw Error(STAGE_B_MSG)
}
export async function remove() {
  throw Error(STAGE_B_MSG)
}
export async function log(actor, action, moduleName = "", detail = "") {
  try {
    if (!action) return null
    const orgId = actor?.organizationId || (await ensureOrgId())
    if (!orgId) return null
    const role = actor?.role || "system"
    const row = {
      organization_id: orgId,
      staff_id: role === "owner" || role === "staff" ? actor?.id || null : null,
      customer_id: role === "customer" ? actor?.id || null : null,
      role,
      action: String(action),
      detail: detail ? String(detail) : null,
      module: moduleName ? String(moduleName) : null,
    }
    const { error } = await supabase.from("activity_logs").insert(row)
    if (error) console.warn("[db] log failed:", error.message)
    return !error
  } catch (err) {
    console.warn("[db] log failed:", err)
    return null
  }
}

function mapRole(profileRole) {
  if (profileRole === "org_owner") return "owner"
  if (profileRole === "org_staff") return "staff"
  if (profileRole === "super_admin") return "super_admin"
  if (profileRole === "customer") return "customer"
  throw new Error("Account role is missing or unknown.")
}

async function buildAppUser(authUser) {
  if (!authUser) return null
  const { data: profile, error: profErr } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle()
  if (profErr) throw new Error(profErr.message)
  if (!profile || profile.status !== "active")
    throw new Error("Account is inactive or profile not found.")

  const role = mapRole(profile.role)
  const email = profile.email || authUser.email || ""
  const fallbackName = email.split("@")[0] || "User"
  if (role === "customer") {
    const orgId = await ensureOrgId()
    let { data: cust } = await supabase
      .from("customers")
      .select("*")
      .eq("profile_id", authUser.id)
      .eq("organization_id", orgId)
      .maybeSingle()
    if (!cust) {
      const { error: ensureErr } = await supabase.rpc("ensure_jacoh_customer_profile")
      if (ensureErr) console.warn("[db] ensure_jacoh_customer_profile:", ensureErr.message)
      const { data: createdCust } = await supabase
        .from("customers")
        .select("*")
        .eq("profile_id", authUser.id)
        .eq("organization_id", orgId)
        .maybeSingle()
      cust = createdCust || null
    }
    if (!cust?.id) throw new Error("Customer profile not found.")
    const firstName =
      cust.first_name || profile.full_name?.split(" ")[0] || fallbackName
    const lastName =
      cust.last_name ||
      profile.full_name?.split(" ").slice(1).join(" ") ||
      ""
    const name = `${firstName} ${lastName}`.trim() || fallbackName
    return {
      id: cust.id,
      authUserId: authUser.id,
      organizationId: orgId,
      role: "customer",
      email,
      name,
      firstName,
      lastName,
      phone: cust?.phone || profile.phone || "",
      address: cust?.address || "",
      city: cust?.city || "",
      province: cust?.province || "",
      status: cust?.status || "active",
    }
  }

  const { data: staffRow } = await supabase
    .from("staff_members")
    .select("*")
    .eq("profile_id", authUser.id)
    .maybeSingle()
  const name =
    (staffRow?.name || profile.full_name || fallbackName).trim() || "Staff"
  return {
    id: staffRow?.id || authUser.id,
    authUserId: authUser.id,
    organizationId: profile.organization_id,
    role,
    name,
    email,
    phone: staffRow?.phone || profile.phone || "",
    avatarUrl: profile.avatar_url || "",
    status: profile.status,
  }
}

export async function restoreSession() {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data?.session?.user) return null
  try {
    const orgId = await ensureOrgId()
    const appUser = await buildAppUser(data.session.user)
    loadOrderData(orgId, appUser.role).catch((err) => console.error("[db] loadOrderData:", err))
    return appUser
  } catch {
    return null
  }
}

export async function logout() {
  await supabase.auth.signOut()
}

export async function login(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  })
  if (error) throw new Error(error.message || "Incorrect email or password.")
  const orgId = await ensureOrgId()
  const appUser = await buildAppUser(data.user)
  loadOrderData(orgId, appUser.role).catch((err) => console.error("[db] loadOrderData:", err))
  return appUser
}

export async function signup(portal, data) {
  if (portal !== "customer") throw Error(STAGE_B_MSG)
  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(data.password))
    throw Error("Password must be 8+ characters with a letter and a number.")
  if (data.confirm !== undefined && data.password !== data.confirm)
    throw Error("Passwords do not match.")
  if (!data.firstName?.trim() || !data.lastName?.trim())
    throw Error("First name and last name are required.")
  if (data.phone && !/^\+639\d{9}$/.test(data.phone))
    throw Error("Enter a valid Philippine mobile number.")

  const fullName = `${data.firstName.trim()} ${data.lastName.trim()}`.trim()
  const cleanEmail = data.email.trim().toLowerCase()
  const { data: authData, error: signUpErr } = await supabase.auth.signUp({
    email: cleanEmail,
    password: data.password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${window.location.origin}/shop`,
    },
  })
  if (signUpErr) throw new Error(signUpErr.message)
  if (!authData.user) throw new Error("Sign up failed.")

  if (!authData.session) {
    return { needsConfirmation: true, email: authData.user.email || cleanEmail }
  }

  if (activeOrgId) {
    await supabase.rpc("ensure_jacoh_customer_profile")
  }
  return buildAppUser(authData.user)
}

export async function resendSignupConfirmation(email) {
  const cleanEmail = String(email || "").trim().toLowerCase()
  if (!cleanEmail) throw new Error("Email is required.")
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: cleanEmail,
    options: { emailRedirectTo: `${window.location.origin}/shop` },
  })
  if (error) throw new Error(error.message || "Could not resend confirmation email.")
  return true
}

let orderDataPromise = null
let orderDataLoadedKey = ""

export async function ensureOrderDataLoaded(orgId, role = "") {
  const targetOrgId = orgId || activeOrgId || store.organization[0]?.id
  if (!targetOrgId) return false
  const key = `${targetOrgId}:${role || ""}`
  if (orderDataLoadedKey === key && !orderDataPromise) return true
  if (orderDataPromise) return orderDataPromise
  return loadOrderData(targetOrgId, role)
}

async function loadOrderData(orgId, role = "") {
  if (!orgId) return false
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.user) return false
  const key = `${orgId}:${role || ""}`
  const run = (async () => {
  const isStaff = role === "owner" || role === "staff" || role === "super_admin"
  const [txRows, itemRows, histRows, refundRows, supRows, batchRows, soRows, soiRows, srRows, logRows, staffRows, custRows, inqRows, revRows] = await Promise.all([
    fetchAll("transactions", orgId).catch((err) => {
      console.error("[db] fetchAll(transactions) failed:", err)
      return []
    }),
    fetchAll("transaction_items", orgId).catch((err) => {
      console.error("[db] fetchAll(transaction_items) failed:", err)
      return []
    }),
    fetchAll("order_status_history", orgId).catch((err) => {
      console.error("[db] fetchAll(order_status_history) failed:", err)
      return []
    }),
    fetchAll("refunds", orgId, "requested_at").catch((err) => {
      console.error("[db] fetchAll(refunds) failed:", err)
      return []
    }),
    isStaff ? getSuppliers() : Promise.resolve([]),
    isStaff ? getInventoryBatches() : Promise.resolve([]),
    isStaff ? fetchAll("stock_orders", orgId).catch(() => []) : Promise.resolve([]),
    isStaff ? fetchAll("stock_order_items", orgId).catch(() => []) : Promise.resolve([]),
    isStaff ? fetchAll("stock_received", orgId).catch(() => []) : Promise.resolve([]),
    isStaff ? fetchAll("activity_logs", orgId, "date").catch(() => []) : Promise.resolve([]),
    isStaff ? fetchAll("staff_members", orgId).catch(() => []) : Promise.resolve([]),
    isStaff ? fetchAll("customers", orgId).catch(() => []) : Promise.resolve([]),
    fetchAll("inquiries", orgId, "date").catch((err) => {
      console.error("[db] fetchAll(inquiries) failed:", err)
      return []
    }),
    fetchAll("reviews", orgId, "date").catch(() => []),
  ])
  store.inquiries = (inqRows || []).map((i) => ({
    id: i.id,
    organizationId: i.organization_id,
    customerId: i.customer_id,
    subject: i.subject || "",
    message: i.message || "",
    date: i.date,
    status: i.status || "Open",
    reply: i.reply || "",
    repliedByStaffId: i.replied_by_staff_id || null,
    repliedAt: i.replied_at || null,
    orderId: i.order_id || null,
    productId: i.product_id || null,
    createdAt: i.created_at,
    updatedAt: i.updated_at,
  }))
  if (Array.isArray(revRows) && revRows.length > 0) {
    store.reviews = revRows.map((r) => ({
      id: r.id,
      organizationId: r.organization_id,
      productId: r.product_id,
      customerId: r.customer_id,
      rating: r.rating,
      comment: r.comment || "",
      date: r.date,
      reply: r.reply || "",
      repliedByStaffId: r.replied_by_staff_id,
      repliedAt: r.replied_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }))
  }
  if (isStaff && Array.isArray(custRows) && custRows.length > 0) {
    store.customers = custRows.map((c) => ({
      id: c.id,
      organizationId: c.organization_id,
      profileId: c.profile_id || null,
      firstName: c.first_name || "",
      lastName: c.last_name || "",
      email: c.email || "",
      phone: c.phone || "",
      address: c.address || "",
      city: c.city || "",
      province: c.province || "",
      type: c.type || (c.is_walk_in ? "Walk-in" : "Registered"),
      isWalkIn: Boolean(c.is_walk_in),
      status: c.status || "active",
      createdAt: c.created_at,
    }))
  }
  store.staff = (staffRows || []).map((s) => ({
    id: s.id,
    organizationId: s.organization_id,
    profileId: s.profile_id,
    name: s.name,
    role: s.role,
    email: s.email,
    phone: s.phone,
    status: s.status,
  }))
  store.activityLogs = (logRows || []).map((l) => ({
    id: l.id,
    organizationId: l.organization_id,
    staffId: l.staff_id,
    customerId: l.customer_id,
    role: l.role,
    action: l.action,
    detail: l.detail || "",
    module: l.module || "",
    date: l.date || l.created_at,
  }))
  store.suppliers = supRows
  store.inventoryBatches = batchRows
  store.stockOrders = soRows.map((o) => ({
    id: o.id,
    organizationId: o.organization_id,
    poNumber: o.po_number,
    supplierId: o.supplier_id,
    dateOrdered: o.date_ordered,
    expectedArrival: o.expected_arrival,
    notes: o.notes || "",
    status: o.status,
    courier: o.courier || "",
    trackingNumber: o.tracking_number || "",
    receivedAt: o.received_at || null,
    createdBy: o.created_by || null,
    createdByRole: o.created_by_role || null,
  }))
  store.stockOrderItems = soiRows.map((i) => ({
    id: i.id,
    organizationId: i.organization_id,
    stockOrderId: i.stock_order_id,
    variantId: i.variant_id,
    orderedQty: Number(i.ordered_qty || 0),
    receivedQty: Number(i.received_qty || 0),
    unitCost: i.unit_cost !== null ? Number(i.unit_cost) : null,
  }))
  store.stockReceived = srRows.map((r) => ({
    id: r.id,
    organizationId: r.organization_id,
    stockOrderId: r.stock_order_id,
    variantId: r.variant_id,
    supplierId: r.supplier_id,
    courier: r.courier || "",
    trackingNumber: r.tracking_number || "",
    quantityReceived: Number(r.quantity_received || 0),
    dateReceived: r.date_received,
    reference: r.reference || "",
  }))
  store.transactions = txRows.map((t) => ({
    id: t.id,
    isTest: Boolean(t.is_test),
    organizationId: t.organization_id,
    recordNumber: t.record_number || "",
    channel: t.channel,
    customerId: t.customer_id || null,
    walkInName: t.walk_in_name || "",
    staffId: t.staff_id || null,
    date: t.date || t.created_at,
    createdAt: t.created_at || t.date || null,
    subtotal: Number(t.subtotal || 0),
    discount: Number(t.discount || 0),
    shippingFee: Number(t.shipping_fee || 0),
    tax: Number(t.tax || 0),
    total: Number(t.total || 0),
    paymentMethod: t.payment_method || "",
    status: t.status,
    fulfillmentStage: t.fulfillment_stage || null,
    cancelReason: t.cancel_reason || "",
    voidReason: t.void_reason || "",
    courier: t.courier || "",
    trackingNumber: t.tracking_number || "",
    shippedAt: t.shipped_at || null,
    deliveredAt: t.delivered_at || null,
    trackingStage: Number(t.tracking_stage || 0),
    deliveryAddress: t.delivery_address || "",
    deliveryCity: t.delivery_city || "",
    deliveryProvince: t.delivery_province || "",
    contactNumber: t.contact_number || "",
    notes: t.notes || "",
  }))
  store.transactionItems = itemRows.map((i) => ({
    id: i.id,
    organizationId: i.organization_id,
    transactionId: i.transaction_id,
    variantId: i.variant_id,
    qty: Number(i.qty || 0),
    unitPrice: Number(i.unit_price || 0),
  }))
  store.orderStatusHistory = histRows.map((h) => ({
    id: h.id,
    organizationId: h.organization_id,
    transactionId: h.transaction_id,
    status: h.status,
    changedByStaffId: h.changed_by_staff_id || null,
    changedByRole: h.changed_by_role || "staff",
    date: h.date || h.created_at,
    note: h.note || "",
  }))
  store.refunds = refundRows.map((r) => {
    if (!r.transaction_id) {
      console.error("[db] Refund row missing transaction_id:", r)
    }
    return {
      id: r.id,
      organizationId: r.organization_id,
      transactionId: String(r.transaction_id || "").trim(),
      amount: Number(r.amount || 0),
      reason: r.reason || "",
      status: r.status,
      requestedBy: r.requested_by || null,
      requestedAt: r.requested_at || r.created_at,
      processedBy: r.processed_by || null,
      processedAt: r.processed_at || null,
      staffNote: r.staff_note || "",
      forwardedAt: r.forwarded_at || null,
      forwardedBy: r.forwarded_by || null,
    }
  })
    orderDataLoadedKey = key
    return true
  })().finally(() => {
    if (orderDataPromise === run) orderDataPromise = null
  })
  orderDataPromise = run
  return run
}

export async function saveSale(payload) {
  const orgId = payload.organizationId || store.organization[0]?.id
  const items = (payload.items || []).map((it) => ({
    variant_id: it.variantId || it.variant_id,
    qty: it.qty,
  }))
  const isOnline = payload.channel === "online-order"
  if (isOnline) {
    await supabase.rpc("ensure_jacoh_customer_profile")
  }
  const rpcName = isOnline ? "place_online_order" : "record_walk_in_sale"
  const params = isOnline
    ? {
        p_org_id: orgId,
        p_items: items,
        p_payment_method: payload.paymentMethod || "GCash",
        p_courier: payload.courier || "J&T Express",
        p_delivery_address: payload.deliveryAddress || "",
        p_delivery_city: payload.deliveryCity || "",
        p_delivery_province: payload.deliveryProvince || "",
        p_contact_number: payload.contactNumber || "",
        p_discount: Number(payload.discount || 0),
      }
    : {
        p_org_id: orgId,
        p_items: items,
        p_payment_method: payload.paymentMethod || "Cash",
        p_customer_id: payload.customerId || null,
        p_walk_in_name: payload.walkInName || "",
        p_discount: Number(payload.discount || 0),
      }
  const { data, error } = await supabase.rpc(rpcName, params)
  if (error) {
    if (/Insufficient stock in inventory batches/i.test(error.message)) {
      console.error("[db] over-sell:", error.message)
      throw new Error("Not enough stock available for this item.")
    }
    throw new Error(error.message)
  }
  await loadOrderData(orgId)
  return data
}

export async function cancelOrder(transactionId, reason) {
  const { data, error } = await supabase.rpc("cancel_order", {
    p_transaction_id: transactionId,
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
  await loadOrderData(data?.organization_id || activeOrgId || store.organization[0]?.id)
  return data
}

export async function getInventoryBatches() {
  const orgId = activeOrgId || store.organization[0]?.id
  if (!orgId) return []
  const { data, error } = await supabase
    .from("inventory_batches")
    .select("*")
    .eq("organization_id", orgId)
    .gt("remaining_qty", 0)
    .order("date_received", { ascending: true })
  if (error) {
    console.error("[db] getInventoryBatches failed:", error)
    return []
  }
  return (data || []).map((b) => ({
    id: b.id,
    variantId: b.variant_id,
    batchCode: b.batch_code,
    dateReceived: b.date_received,
    initialQty: Number(b.initial_qty || 0),
    remainingQty: Number(b.remaining_qty || 0),
    unitCost: Number(b.unit_cost || 0),
  }))
}

export async function getBatchesForVariant(variantId) {
  const { data, error } = await supabase
    .from("inventory_batches")
    .select("*")
    .eq("variant_id", variantId)
    .order("date_received", { ascending: true })
    .order("created_at", { ascending: true })
  if (error || !data) return []
  return data
}

export async function receiveStock(variantId, qty, unitCost, supplierId = null, reference = "") {
  const { data, error } = await supabase.rpc("receive_stock", {
    p_variant_id: variantId,
    p_qty: Number(qty),
    p_unit_cost: Number(unitCost),
    p_supplier_id: supplierId || null,
    p_reference: reference || "",
  })
  if (error) throw new Error(error.message)
  await loadOrderData(activeOrgId || store.organization[0]?.id)
  return data
}

export async function getSuppliers() {
  const orgId = activeOrgId || store.organization[0]?.id
  if (!orgId) return []
  const { data, error } = await supabase
    .from("suppliers")
    .select("*, supplier_brands(brand_id)")
    .eq("organization_id", orgId)
    .order("name", { ascending: true })
  if (error) {
    console.error("[db] getSuppliers failed:", error)
    return []
  }
  return (data || []).map((s) => ({
    id: s.id,
    organizationId: s.organization_id,
    name: s.name,
    usualCourier: s.usual_courier || "",
    contactPerson: s.contact_person || "",
    phone: s.phone || "",
    email: s.email || "",
    address: s.address || "",
    brandIds: (s.supplier_brands || []).map((sb) => sb.brand_id),
  }))
}

export async function saveSupplierRecord(supplierId, payload) {
  const orgId = payload.organizationId || activeOrgId || store.organization[0]?.id
  const row = {
    organization_id: orgId,
    name: payload.name,
    usual_courier: payload.usualCourier || "",
    contact_person: payload.contactPerson || "",
    phone: payload.phone || "",
    email: payload.email || "",
    address: payload.address || "",
  }
  const { data, error } = supplierId
    ? await supabase.from("suppliers").update(row).eq("id", supplierId).eq("organization_id", orgId).select().single()
    : await supabase.from("suppliers").insert(row).select().single()
  if (error) throw new Error(error.message)
  await loadOrderData(orgId)
  return data
}

export async function getRefunds() {
  const orgId = activeOrgId || store.organization[0]?.id
  if (!orgId) return []
  const { data, error } = await supabase
    .from("refunds")
    .select("*")
    .eq("organization_id", orgId)
    .order("requested_at", { ascending: false })
  if (error || !data) return []
  return data.map((r) => ({
    id: r.id,
    organizationId: r.organization_id,
    transactionId: String(r.transaction_id || "").trim(),
    amount: Number(r.amount || 0),
    reason: r.reason || "",
    status: r.status,
    requestedBy: r.requested_by || null,
    requestedAt: r.requested_at,
    processedBy: r.processed_by || null,
    processedAt: r.processed_at || null,
    staffNote: r.staff_note || "",
    forwardedAt: r.forwarded_at || null,
    forwardedBy: r.forwarded_by || null,
  }))
}

export async function getRefundForTransaction(transactionId) {
  const { data, error } = await supabase
    .from("refunds")
    .select("*")
    .eq("transaction_id", transactionId)
    .order("requested_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error || !data) return null
  return {
    id: data.id,
    organizationId: data.organization_id,
    transactionId: String(data.transaction_id || "").trim(),
    amount: Number(data.amount || 0),
    reason: data.reason || "",
    status: data.status,
    requestedBy: data.requested_by || null,
    requestedAt: data.requested_at,
    processedBy: data.processed_by || null,
    processedAt: data.processed_at || null,
    staffNote: data.staff_note || "",
    forwardedAt: data.forwarded_at || null,
    forwardedBy: data.forwarded_by || null,
  }
}

export async function ownerRefund(transactionId, amount, reason) {
  const { data, error } = await supabase.rpc("owner_refund", {
    p_transaction_id: transactionId,
    p_amount: Number(amount),
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
  await loadOrderData(data?.organization_id || activeOrgId || store.organization[0]?.id)
  return data
}

export async function requestRefund(transactionId, amount, reason) {
  const { data, error } = await supabase.rpc("request_refund", {
    p_transaction_id: transactionId,
    p_amount: Number(amount),
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
  await loadOrderData(data?.organization_id || activeOrgId || store.organization[0]?.id)
  return data
}

export async function decideRefund(refundId, approve) {
  const { data, error } = await supabase.rpc("decide_refund", {
    p_refund_id: refundId,
    p_approve: Boolean(approve),
  })
  if (error) throw new Error(error.message)
  await loadOrderData(data?.organization_id || activeOrgId || store.organization[0]?.id)
  return data
}

export async function forwardRefund(refundId, staffNote) {
  const { data, error } = await supabase.rpc("forward_refund", {
    p_refund_id: refundId,
    p_staff_note: staffNote,
  })
  if (error) throw new Error(error.message)
  await loadOrderData(data?.organization_id || activeOrgId || store.organization[0]?.id)
  return data
}

export async function advanceOrderStage(orderId, nextStage, courier = null, trackingNumber = null) {
  const { data, error } = await supabase.rpc("advance_order_stage", {
    p_order_id: orderId,
    p_next_stage: nextStage,
    p_courier: courier || null,
    p_tracking_number: trackingNumber || null,
  })
  if (error) throw new Error(error.message)
  await loadOrderData(data?.organization_id || activeOrgId || store.organization[0]?.id)
  return data
}

export async function changeOrder(transactionId, action, user, reason, courier) {
  const { data: current, error: fetchErr } = await supabase
    .from("transactions")
    .select("id, status, organization_id")
    .eq("id", transactionId)
    .single()
  if (fetchErr) throw new Error(fetchErr.message)
  if (current.status === "Cancelled" || current.status === "Refunded") {
    throw new Error("This order can no longer be cancelled.")
  }
  if (action === "Cancelled") {
    if (current.status === "Completed") {
      throw new Error("This order can no longer be cancelled.")
    }
    if (current.status === "Processing" && user?.role === "customer") {
      throw new Error("This order can no longer be cancelled.")
    }
    if (user?.role === "customer") {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.access_token) {
        const resp = await fetch("/api/paymongo/cancel-order", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ transactionId, reason: reason || "" }),
        })
        const json = await resp.json().catch(() => ({}))
        if (!resp.ok) throw new Error(json.error || resp.statusText || "Could not cancel order.")
        await loadOrderData(current.organization_id || activeOrgId)
        return json.cancelled
      }
    }
    const { data: cancelled, error: cancelErr } = await supabase.rpc("cancel_order", {
      p_transaction_id: transactionId,
      p_reason: reason || "",
    })
    if (cancelErr) throw new Error(cancelErr.message)
    await loadOrderData(current.organization_id || activeOrgId)
    return cancelled
  }
  if (["Packed", "Shipped", "Out for Delivery", "Delivered"].includes(action)) {
    return advanceOrderStage(transactionId, action, courier || null, null)
  }
  const nextStatus = allowedNext[current.status]
  if (!nextStatus || action !== nextStatus) {
    throw new Error(`Invalid status transition from ${current.status} to ${action}.`)
  }
  const patch = { status: nextStatus }
  if (courier) patch.courier = courier
  if (nextStatus === "Processing" && courier) {
    patch.shipped_at = new Date().toISOString()
  }
  if (nextStatus === "Completed") {
    patch.delivered_at = new Date().toISOString()
  }
  const { data, error } = await supabase
    .from("transactions")
    .update(patch)
    .eq("id", transactionId)
    .select()
    .single()
  if (error) throw new Error(error.message)
  await supabase.from("order_status_history").insert({
    organization_id: data.organization_id,
    transaction_id: transactionId,
    status: nextStatus,
    changed_by_role: user?.role || "staff",
    note: reason || `Status updated to ${nextStatus}`,
  })
  await loadOrderData(data.organization_id)
  return data
}
export async function adjustStock(variantId, qtyDelta, note = "Manual adjustment") {
  const orgId = activeOrgId || store.organization[0]?.id
  const { data: v, error: vErr } = await supabase
    .from("product_variants")
    .select("id, sku, product_id")
    .eq("id", variantId)
    .eq("organization_id", orgId)
    .single()
  if (vErr) throw new Error(vErr.message)
  if (Number(qtyDelta) > 0) {
    const { data: prod } = await supabase
      .from("products")
      .select("cost_price")
      .eq("id", v.product_id)
      .maybeSingle()
    const batchCode = `ADJ-${v.sku}-${Date.now().toString().slice(-6)}`
    const { error: bErr } = await supabase.from("inventory_batches").insert({
      organization_id: orgId,
      variant_id: variantId,
      batch_code: batchCode,
      date_received: new Date().toISOString(),
      initial_qty: Number(qtyDelta),
      remaining_qty: Number(qtyDelta),
      unit_cost: Number(prod?.cost_price || 0),
    })
    if (bErr) throw new Error(bErr.message)
  }
  const { error: mErr } = await supabase.from("stock_movements").insert({
    organization_id: orgId,
    variant_id: variantId,
    type: "adjustment",
    qty: Number(qtyDelta),
    note,
  })
  if (mErr) throw new Error(mErr.message)
  return true
}

export async function createStockOrder(payload, user = null) {
  const orgId = payload.organizationId || activeOrgId || store.organization[0]?.id
  const poNumber = payload.poNumber || `PO-${Date.now().toString().slice(-6)}`
  const { data: order, error } = await supabase
    .from("stock_orders")
    .insert({
      organization_id: orgId,
      supplier_id: payload.supplierId,
      po_number: poNumber,
      date_ordered: payload.dateOrdered || new Date().toISOString().slice(0, 10),
      expected_arrival: payload.expectedArrival || null,
      status: payload.status || "Ordered",
      courier: payload.courier || "",
      notes: payload.notes || "",
      created_by_role: user?.role || "staff",
    })
    .select()
    .single()
  if (error) throw new Error(error.message)

  if (payload.items?.length) {
    const rows = payload.items.map((it) => ({
      organization_id: orgId,
      stock_order_id: order.id,
      variant_id: it.variantId,
      ordered_qty: Number(it.qty || 0),
      unit_cost: Number(it.unitCost || 0),
    }))
    const { error: iErr } = await supabase.from("stock_order_items").insert(rows)
    if (iErr) throw new Error(iErr.message)
  }

  await loadOrderData(orgId)
  return order
}

export async function receiveStockOrder(orderId) {
  const { data, error } = await supabase.rpc("receive_stock_order", { p_order_id: orderId })
  if (error) throw new Error(error.message)
  await loadOrderData(data?.organization_id || activeOrgId || store.organization[0]?.id)
  return data
}

export async function cancelStockOrder(orderId, reason) {
  const { data, error } = await supabase.rpc("cancel_stock_order", {
    p_order_id: orderId,
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
  await loadOrderData(data?.organization_id || activeOrgId || store.organization[0]?.id)
  return data
}

export async function updateStockOrderStatus(orderId, status, extra = {}) {
  if (status === "Received") return receiveStockOrder(orderId)
  if (status === "Cancelled") return cancelStockOrder(orderId, extra.reason || extra.cancelReason || "")
  const orgId = activeOrgId || store.organization[0]?.id
  const { data, error } = await supabase
    .from("stock_orders")
    .update({ status, ...extra })
    .eq("id", orderId)
    .eq("organization_id", orgId)
    .select()
    .single()
  if (error) throw new Error(error.message)
  if (store.organization[0]?.id === data.id) {
    store.organization[0] = {
      ...store.organization[0],
      name: data.name,
      businessName: data.business_name || data.name,
      tagline: data.tagline || "",
      address: data.address || "",
      phone: data.phone || "",
      email: data.email || "",
      settings: data.settings,
    }
  }
  return data
}

export async function refreshStockOrderTracking(orderId, patch = {}) {
  return updateStockOrderStatus(orderId, patch.status || "In Transit", patch)
}

export async function submitSupplierStockUpdate(payload) {
  const orgId = payload.organizationId || activeOrgId || store.organization[0]?.id
  const qty = Number(payload.quantityReceived || payload.qty || 0)
  const unitCost = Number(payload.unitCost || 0)
  const dateReceived = payload.dateReceived || new Date().toISOString()
  const { data: rec, error: rErr } = await supabase
    .from("stock_received")
    .insert({
      organization_id: orgId,
      stock_order_id: payload.stockOrderId || null,
      variant_id: payload.variantId,
      supplier_id: payload.supplierId || null,
      quantity_received: qty,
      date_received: dateReceived,
      reference: payload.reference || "",
    })
    .select()
    .single()
  if (rErr) throw new Error(rErr.message)

  const batchCode = payload.batchCode || `RCV-${Date.now().toString().slice(-6)}`
  const { error: bErr } = await supabase.from("inventory_batches").insert({
    organization_id: orgId,
    variant_id: payload.variantId,
    batch_code: batchCode,
    date_received: dateReceived,
    initial_qty: qty,
    remaining_qty: qty,
    unit_cost: unitCost,
    source_stock_received_id: rec.id,
  })
  if (bErr) throw new Error(bErr.message)
  return rec
}

export async function deleteProduct(productId) {
  const orgId = activeOrgId || store.organization[0]?.id
  const { error } = await supabase
    .from("products")
    .update({ status: "inactive" })
    .eq("id", productId)
    .eq("organization_id", orgId)
  if (error) throw new Error(error.message)
  return true
}

export async function setProductStatus(productId, status) {
  const orgId = activeOrgId || store.organization[0]?.id
  const { data, error } = await supabase
    .from("products")
    .update({ status })
    .eq("id", productId)
    .eq("organization_id", orgId)
    .select()
    .single()
  if (error) throw new Error(error.message)
  if (store.organization[0]?.id === data.id) {
    store.organization[0] = {
      ...store.organization[0],
      name: data.name,
      businessName: data.business_name || data.name,
      tagline: data.tagline || "",
      address: data.address || "",
      phone: data.phone || "",
      email: data.email || "",
      settings: data.settings,
    }
  }
  return data
}

export async function saveProductRecord(productId, payload) {
  const orgId = payload.organizationId || activeOrgId || store.organization[0]?.id
  const row = {
    organization_id: orgId,
    name: payload.name,
    brand_id: payload.brandId || null,
    category_id: payload.categoryId || null,
    price: Number(payload.price || 0),
    cost_price: Number(payload.costPrice || 0),
    description: payload.description || "",
    gender: payload.gender || "Unisex",
    status: payload.status || "active",
  }
  if (productId) {
    const { data, error } = await supabase
      .from("products")
      .update(row)
      .eq("id", productId)
      .eq("organization_id", orgId)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  }
  const { data, error } = await supabase
    .from("products")
    .insert(row)
    .select()
    .single()
  if (error) throw new Error(error.message)
  if (store.organization[0]?.id === data.id) {
    store.organization[0] = {
      ...store.organization[0],
      name: data.name,
      businessName: data.business_name || data.name,
      tagline: data.tagline || "",
      address: data.address || "",
      phone: data.phone || "",
      email: data.email || "",
      settings: data.settings,
    }
  }
  return data
}

export async function saveProductVariant(variantId, payload) {
  const orgId = payload.organizationId || activeOrgId || store.organization[0]?.id
  const row = {
    organization_id: orgId,
    product_id: payload.productId,
    size: payload.size,
    color: payload.color,
    sku: payload.sku,
  }
  if (variantId) {
    const { data, error } = await supabase
      .from("product_variants")
      .update(row)
      .eq("id", variantId)
      .eq("organization_id", orgId)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  }
  const { data, error } = await supabase
    .from("product_variants")
    .insert(row)
    .select()
    .single()
  if (error) throw new Error(error.message)
  if (Number(payload.stockQty || 0) > 0) {
    const qty = Number(payload.stockQty)
    const { error: bErr } = await supabase.from("inventory_batches").insert({
      organization_id: orgId,
      variant_id: data.id,
      batch_code: `INIT-${payload.sku || data.id.slice(0, 8)}`,
      date_received: new Date().toISOString(),
      initial_qty: qty,
      remaining_qty: qty,
      unit_cost: Number(payload.costPrice || 0),
    })
    if (bErr) throw new Error(bErr.message)
  }
  return data
}

export async function removeProductVariant(variantId) {
  const orgId = activeOrgId || store.organization[0]?.id
  const { error } = await supabase
    .from("product_variants")
    .delete()
    .eq("id", variantId)
    .eq("organization_id", orgId)
  if (error) throw new Error(error.message)
  return true
}

export async function saveCustomerRecord(customerId, payload, user) {
  const orgId = user?.organizationId || activeOrgId || store.organization[0]?.id
  const row = {
    organization_id: orgId,
    first_name: payload.firstName || "",
    last_name: payload.lastName || "",
    phone: payload.phone || "",
    email: payload.email || "",
    address: payload.address || "",
    type: "Walk-in",
    is_walk_in: true,
    status: payload.status || "active",
  }
  if (customerId) {
    const { data, error } = await supabase
      .from("customers")
      .update(row)
      .eq("id", customerId)
      .eq("organization_id", orgId)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  }
  const { data, error } = await supabase
    .from("customers")
    .insert(row)
    .select()
    .single()
  if (error) throw new Error(error.message)
  if (store.organization[0]?.id === data.id) {
    store.organization[0] = {
      ...store.organization[0],
      name: data.name,
      businessName: data.business_name || data.name,
      tagline: data.tagline || "",
      address: data.address || "",
      phone: data.phone || "",
      email: data.email || "",
      settings: data.settings,
    }
  }
  return data
}

export async function setCustomerStatus(customerId, status) {
  const orgId = activeOrgId || store.organization[0]?.id
  const { data, error } = await supabase
    .from("customers")
    .update({ status })
    .eq("id", customerId)
    .eq("organization_id", orgId)
    .select()
    .single()
  if (error) throw new Error(error.message)
  if (store.organization[0]?.id === data.id) {
    store.organization[0] = {
      ...store.organization[0],
      name: data.name,
      businessName: data.business_name || data.name,
      tagline: data.tagline || "",
      address: data.address || "",
      phone: data.phone || "",
      email: data.email || "",
      settings: data.settings,
    }
  }
  return data
}

function toId(val) {
  if (val && typeof val === "object") return val.id || val.organizationId || null
  return val || null
}

export async function saveOrganization(orgIdOrPayload, maybePayload) {
  const payload =
    orgIdOrPayload && typeof orgIdOrPayload === "object" && !maybePayload?.settings
      ? orgIdOrPayload
      : maybePayload || {}
  const targetOrgId =
    toId(
      orgIdOrPayload && typeof orgIdOrPayload === "object" && !maybePayload?.settings
        ? orgIdOrPayload.id || orgIdOrPayload.organizationId
        : orgIdOrPayload,
    ) ||
    activeOrgId ||
    store.organization[0]?.id
  const paymentMethods = Array.isArray(payload.settings?.paymentMethods)
    ? payload.settings.paymentMethods
    : []
  const { data, error } = await supabase
    .from("organizations")
    .update({
      name: payload.name,
      business_name: payload.businessName,
      tagline: payload.tagline,
      address: payload.address,
      phone: payload.phone,
      email: payload.email,
      payment_methods: paymentMethods,
      settings: {
        ...payload.settings,
        paymentMethods,
      },
    })
    .eq("id", targetOrgId)
    .select("id, name, business_name, tagline, address, phone, email, payment_methods, settings")
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) {
    throw new Error("Failed to save organization settings (0 rows updated).")
  }
  if (store.organization[0]?.id === data.id) {
    store.organization[0] = {
      ...store.organization[0],
      name: data.name,
      businessName: data.business_name || data.name,
      tagline: data.tagline || "",
      address: data.address || "",
      phone: data.phone || "",
      email: data.email || "",
      settings: {
        ...data.settings,
        paymentMethods: Array.isArray(data.payment_methods)
          ? data.payment_methods
          : data.settings?.paymentMethods || [],
      },
    }
  }
  return data
}

export async function saveFeedbackReply(table, recordId, reply, actor = null) {
  const orgId = await ensureOrgId()
  const targetTable = table === "reviews" ? "reviews" : "inquiries"
  const patch = {
    reply: String(reply || "").trim(),
    replied_by_staff_id: actor?.id || null,
    replied_at: new Date().toISOString(),
    ...(targetTable === "inquiries" ? { status: "Resolved" } : {}),
  }
  const { data, error } = await supabase
    .from(targetTable)
    .update(patch)
    .eq("id", recordId)
    .eq("organization_id", orgId)
    .select("*")
    .single()
  if (error) throw new Error(error.message || "Could not save reply.")
  await loadOrderData(orgId, actor?.role || "staff")
  return data
}

export async function setInquiryStatus(inquiryId, status) {
  const orgId = await ensureOrgId()
  const { data, error } = await supabase
    .from("inquiries")
    .update({ status })
    .eq("id", inquiryId)
    .eq("organization_id", orgId)
    .select("*")
    .single()
  if (error) throw new Error(error.message || "Could not update inquiry status.")
  await loadOrderData(orgId, "staff")
  return data
}

export async function saveInquiry(payload) {
  const orgId = await ensureOrgId()
  if (!orgId) throw new Error("Store organization is not loaded.")
  const subject = String(payload?.subject || "").trim() || "General inquiry"
  const message = String(payload?.message || payload?.comment || "").trim()
  if (!message) throw new Error("Inquiry message is required.")
  const { data, error } = await supabase
    .from("inquiries")
    .insert({
      organization_id: orgId,
      customer_id: payload.customerId,
      subject,
      message,
      order_id: payload.orderId || null,
      product_id: payload.productId || null,
      status: "Open",
    })
    .select("*")
    .single()
  if (error) throw new Error(error.message || "Could not send inquiry.")
  await loadOrderData(orgId, "customer")
  return data
}
let cartSaveQueue = Promise.resolve()

export function saveCart(cartItems = [], customerId) {
  if (!customerId) return Promise.resolve(null)
  const runSave = async () => {
    const orgId = await ensureOrgId()
    if (!orgId) return null
    const merged = new Map()
    for (const item of cartItems || []) {
      const qty = Number(item?.qty || 0)
      if (!item?.variantId || qty <= 0) continue
      merged.set(item.variantId, (merged.get(item.variantId) || 0) + qty)
    }
    const rows = Array.from(merged.entries()).map(([variant_id, qty]) => ({
      organization_id: orgId,
      customer_id: customerId,
      variant_id,
      qty,
    }))
    if (rows.length > 0) {
      const { error: upErr } = await supabase
        .from("cart_items")
        .upsert(rows, { onConflict: "customer_id,variant_id" })
      if (upErr) throw new Error(upErr.message)
      const keepIds = rows.map((r) => r.variant_id)
      const { error: delErr } = await supabase
        .from("cart_items")
        .delete()
        .eq("customer_id", customerId)
        .eq("organization_id", orgId)
        .not("variant_id", "in", `(${keepIds.join(",")})`)
      if (delErr) throw new Error(delErr.message)
    } else {
      const { error: delErr } = await supabase
        .from("cart_items")
        .delete()
        .eq("customer_id", customerId)
        .eq("organization_id", orgId)
      if (delErr) throw new Error(delErr.message)
    }
    return true
  }
  const next = cartSaveQueue.then(runSave, runSave)
  cartSaveQueue = next.catch(() => {})
  return next
}
export async function getCart(customerId) {
  if (!customerId) return []
  const orgId = await ensureOrgId()
  if (!orgId) return []
  const { data, error } = await supabase
    .from("cart_items")
    .select("variant_id, qty")
    .eq("customer_id", customerId)
    .eq("organization_id", orgId)
  if (error) {
    console.error("[db] getCart failed:", error)
    return []
  }
  return (data || []).map((r) => ({
    variantId: r.variant_id,
    qty: r.qty,
    selected: true,
  }))
}

export async function getSalesAnalyticsSummary(filters = {}) {
  const { data, error } = await supabase.rpc("get_sales_analytics_summary", {
    p_channel: filters.channel || null,
    p_payment_method: filters.paymentMethod || null,
    p_category_id: filters.categoryId || null,
  })
  if (error) throw new Error(error.message)
  return Array.isArray(data) ? data[0] || null : data
}

export async function getSalesAnalyticsPeriods(granularity = "monthly", filters = {}) {
  const { data, error } = await supabase.rpc("get_sales_analytics_periods", {
    p_granularity: granularity,
    p_channel: filters.channel || null,
    p_payment_method: filters.paymentMethod || null,
    p_category_id: filters.categoryId || null,
  })
  if (error) throw new Error(error.message)
  return data || []
}

export async function getSalesAnalyticsPayments(filters = {}) {
  const { data, error } = await supabase.rpc("get_sales_analytics_payments", {
    p_channel: filters.channel || null,
    p_category_id: filters.categoryId || null,
  })
  if (error) throw new Error(error.message)
  return data || []
}

export async function fetchVariantStockStatus(orgId) {
  const targetOrgId = orgId || activeOrgId || store.organization[0]?.id
  if (!targetOrgId) return []
  const { data, error } = await supabase
    .from("v_variant_stock_status")
    .select("*")
    .eq("organization_id", targetOrgId)
  if (error) throw new Error(error.message)
  return data || []
}

export async function fetchAdminStockAlerts(orgId) {
  const targetOrgId = orgId || activeOrgId || store.organization[0]?.id
  if (!targetOrgId) return []
  const { data, error } = await supabase
    .from("admin_stock_alerts")
    .select("*")
    .eq("organization_id", targetOrgId)
    .is("cleared_at", null)
    .order("created_at", { ascending: false })
  if (error) throw new Error(error.message)
  return data || []
}

export async function markStockAlertRead(alertId) {
  if (!alertId) return null
  const { error } = await supabase.rpc("mark_stock_alert_read", {
    p_alert_id: alertId,
  })
  if (error) throw new Error(error.message)
  return true
}

export async function saveCustomerProfile(customerId, payload) {
  const { data: { user: authUser } } = await supabase.auth.getUser()
  if (!authUser?.id || !customerId) throw new Error("Not authenticated.")
  const { data, error } = await supabase
    .from("customers")
    .update({
      first_name: payload.firstName || "",
      last_name: payload.lastName || "",
      phone: payload.phone || "",
      address: payload.address || "",
      city: payload.city || "",
      province: payload.province || "",
    })
    .eq("id", customerId)
    .eq("profile_id", authUser.id)
    .select("id")
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function changePassword(newPassword) {
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) throw new Error(error.message)
  return true
}

export async function verifyAndChangePassword(email, currentPassword, newPassword) {
  if (!email) throw new Error("Account email is missing.")
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email,
    password: currentPassword,
  })
  if (signInErr) throw new Error("Current password is incorrect.")
  return changePassword(newPassword)
}

export async function uploadStaffAvatar(file) {
  if (!file) throw new Error("Please select an image file.")
  const allowed = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  }
  const ext = allowed[file.type]
  if (!ext) {
    throw new Error("Only JPEG, PNG, or WebP images are allowed.")
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error("Photo must be 2 MB or smaller.")
  }
  const { data: { user: authUser } } = await supabase.auth.getUser()
  if (!authUser?.id) throw new Error("Not authenticated.")

  const targetName = `avatar.${ext}`
  const targetPath = `${authUser.id}/${targetName}`

  const { data: existing } = await supabase.storage
    .from("avatars")
    .list(authUser.id)
  const orphans = (existing || [])
    .filter((f) => f.name && f.name !== targetName)
    .map((f) => `${authUser.id}/${f.name}`)
  if (orphans.length > 0) {
    await supabase.storage.from("avatars").remove(orphans)
  }

  const { error: upErr } = await supabase.storage
    .from("avatars")
    .upload(targetPath, file, { upsert: true, contentType: file.type })
  if (upErr) throw new Error(upErr.message || "Could not upload photo.")

  const { data: urlData } = supabase.storage
    .from("avatars")
    .getPublicUrl(targetPath)
  const publicUrl = urlData?.publicUrl
  if (!publicUrl) throw new Error("Could not get photo URL.")
  return `${publicUrl}?t=${Date.now()}`
}

export async function saveStaffProfile({ name, phone, avatarUrl }) {
  const { data: { user: authUser } } = await supabase.auth.getUser()
  if (!authUser?.id) throw new Error("Not authenticated.")
  const cleanName = String(name || "").trim()
  const cleanPhone = String(phone || "").trim()
  if (!cleanName) throw new Error("Full name is required.")

  const profilePatch = { full_name: cleanName, phone: cleanPhone }
  if (avatarUrl !== undefined) {
    profilePatch.avatar_url = avatarUrl
  }

  const { error: profErr } = await supabase
    .from("profiles")
    .update(profilePatch)
    .eq("id", authUser.id)
  if (profErr) throw new Error(profErr.message || "Could not update profile.")

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, organization_id, avatar_url")
    .eq("id", authUser.id)
    .single()

  if (profile?.role === "org_owner" || profile?.role === "super_admin") {
    const { error: staffErr } = await supabase
      .from("staff_members")
      .update({ name: cleanName, phone: cleanPhone })
      .eq("profile_id", authUser.id)
      .eq("organization_id", profile.organization_id)
    if (staffErr) throw new Error(staffErr.message || "Could not update staff record.")
  }

  const orgId = profile?.organization_id || (await ensureOrgId())
  if (orgId) {
    await loadOrderData(orgId, profile?.role === "org_owner" ? "owner" : "staff")
  }
  const updatedUser = await buildAppUser(authUser)
  return {
    ...updatedUser,
    name: cleanName,
    phone: cleanPhone,
    avatarUrl: profile?.avatar_url || avatarUrl || updatedUser.avatarUrl || "",
  }
}

export async function manageStaff(staffId, action, payload = {}) {
  const { data, error } = await supabase.rpc("owner_manage_staff", {
    p_staff_id: staffId,
    p_action: action,
    p_name: payload.name || null,
    p_phone: payload.phone ?? null,
    p_role: payload.role || null,
  })
  if (error) throw new Error(error.message || "Could not update staff.")
  const orgId = data?.organization_id || (await ensureOrgId())
  if (orgId) {
    await loadOrderData(orgId, "owner")
  }
  return data
}

export async function inviteStaff({ name, email, phone, organizationId } = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error("Please log in to continue.")
  const resp = await fetch("/api/staff/invite", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ name, email, phone, organizationId }),
  })
  const json = await resp.json().catch(() => ({}))
  if (!resp.ok || !json?.staff) {
    throw new Error(json?.error || "Could not send staff invite.")
  }
  const orgId = json.staff.organization_id || organizationId || (await ensureOrgId())
  if (orgId) {
    await loadOrderData(orgId, "owner")
  }
  return json.staff
}

export async function activateOwnStaffAccount() {
  const { data, error } = await supabase.rpc("activate_own_staff_account")
  if (error) throw new Error(error.message || "Could not activate staff account.")
  return data
}

export async function createPaymongoCheckout(payload) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error("Please log in to continue.")
  const resp = await fetch("/api/paymongo/create-checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(payload),
  })
  const json = await resp.json()
  if (!resp.ok || !json.checkout_url) {
    throw new Error(json.error || "Could not start PayMongo checkout.")
  }
  return json
}

export async function fetchOlapCubeMeta(orgId) {
  const targetOrgId = orgId || activeOrgId || store.organization[0]?.id
  if (!targetOrgId) throw new Error("Organization ID is required.")
  const { data, error } = await supabase.rpc("olap_cube_meta", {
    p_org_id: targetOrgId,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function queryOlapCube({
  orgId,
  rowDim = "time_year",
  colDim = "channel",
  measure = "net_revenue",
  filters = {},
  timeLevel = "time_year",
  limit = 15,
  offset = 0,
}) {
  const targetOrgId = orgId || activeOrgId || store.organization[0]?.id
  if (!targetOrgId) throw new Error("Organization ID is required.")
  const { data, error } = await supabase.rpc("olap_cube_query", {
    p_org_id: targetOrgId,
    p_row_dim: rowDim,
    p_col_dim: colDim,
    p_measure: measure,
    p_filters: filters || {},
    p_time_level: timeLevel,
    p_limit: limit,
    p_offset: offset,
  })
  if (error) throw new Error(error.message)
  return data
}

// supabase/generate-seed.mjs
// -----------------------------------------------------------------------------
// Builds supabase/seed.sql from the REAL seed logic in src/services/db.js.
//   node supabase/generate-seed.mjs
//
// It only READS db.js. It runs db.seed() against an in-memory localStorage
// shim, then converts every collection to INSERT statements with:
//   * deterministic UUIDs (md5 of table+legacy id) so re-running never duplicates
//   * all rows assigned to the JACOH STEP organization
//   * NO password hashes, NO setup tokens (auth lives in Supabase Auth)
// Dates in the seed are relative to "now", so they reflect when you generate.
// -----------------------------------------------------------------------------
import { createHash } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const store = new Map()
globalThis.localStorage = {
  get length() { return store.size },
  key: (i) => [...store.keys()][i] ?? null,
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
}

const here = path.dirname(fileURLToPath(import.meta.url))
const db = await import(pathToFileURL(path.join(here, '..', 'src', 'services', 'db.js')).href)
await db.seed()

const names = [
  'organization', 'staff', 'customers', 'categories', 'brands', 'suppliers',
  'products', 'productVariants', 'stockMovements', 'transactions', 'transactionItems',
  'orderStatusHistory', 'reviews', 'inquiries', 'activityLogs', 'companySyncLog',
  'stockOrders', 'stockOrderItems', 'stockOrderHistory', 'stockReceived',
]
const T = {}
for (const n of names) T[n] = await db.list(n)

// ---------- helpers ----------------------------------------------------------
const ORG = '00000000-0000-4000-8000-000000000001'
const uuid = (table, legacy) => {
  const h = createHash('md5').update(`jacoh-step|${table}|${legacy}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}
const ids = {}
for (const n of names) ids[n] = new Set(T[n].map((r) => r.id))
const ref = (table, id, from) => {
  if (id === null || id === undefined || id === '') return null
  if (!ids[table].has(id)) throw new Error(`Dangling reference: ${from} -> ${table}.${id}`)
  return uuid(table, id)
}
const q = (v) => {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  return "'" + String(v).replace(/'/g, "''") + "'"
}
const nz = (v) => (v === '' || v === undefined ? null : v)
const jsonb = (o) => q(JSON.stringify(o ?? {})) + '::jsonb'
const textArr = (a) => (a && a.length ? `ARRAY[${a.map(q).join(', ')}]::text[]` : `'{}'::text[]`)

const out = []
const counts = {}
function insert(table, cols, rows, mk) {
  counts[table] = rows.length
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100)
    out.push({
      table,
      sql:
        `insert into public.${table} (${cols.join(', ')}) values\n` +
        chunk.map((r) => '  (' + mk(r).join(', ') + ')').join(',\n') +
        '\non conflict do nothing;\n',
    })
  }
}
const metaCols = ['id', 'organization_id', 'legacy_id', 'created_at', 'updated_at']
const meta = (table, r) => [q(uuid(table, r.id)), q(ORG), q(r.id), q(r.createdAt), q(r.updatedAt)]

// ---------- organizations ----------------------------------------------------
const o = T.organization[0]
counts.organizations = 1
out.push({
  table: 'organizations',
  sql:
    `insert into public.organizations (id, slug, name, business_name, tagline, address, phone, email, status, settings, legacy_id, created_at, updated_at) values\n  (${[
      q(ORG), q('jacoh-step'), q(o.name), q(o.businessName), q(o.tagline), q(o.address),
      q(o.phone), q(o.email), q(o.status), jsonb(o.settings), q(o.id), q(o.createdAt), q(o.updatedAt),
    ].join(', ')})\non conflict do nothing;\n`,
})

// ---------- catalog basics ---------------------------------------------------
insert('categories', [...metaCols, 'name'], T.categories, (r) => [...meta('categories', r), q(r.name)])
insert('brands', [...metaCols, 'name', 'description', 'status'], T.brands, (r) => [
  ...meta('brands', r), q(r.name), q(r.description), q(r.status),
])
insert('suppliers', [...metaCols, 'name', 'usual_courier'], T.suppliers, (r) => [
  ...meta('suppliers', r), q(r.name), q(r.usualCourier),
])
const supplierBrands = T.suppliers.flatMap((s) => (s.brandIds || []).map((b) => ({ s: s.id, b })))
insert('supplier_brands', ['supplier_id', 'brand_id', 'organization_id'], supplierBrands, (r) => [
  q(ref('suppliers', r.s, 'supplier_brands')), q(ref('brands', r.b, 'supplier_brands')), q(ORG),
])



// ---------- products, photos, variants --------------------------------------
const position = (p) => {
  const f = p || ''
  if (/img-1461-black-(1|4)\./.test(f)) return '50% 90%'
  if (/img-2976-(black|brown)-(1|4)\./.test(f)) return '50% 90%'
  if (/img-timberland-(men|women)-tan-(1|4)\./.test(f)) return '50% 85%'
  return null
}
const defaultColor = (p) => {
  const keys = Object.keys(p.colorGalleries || {})
  if (!keys.length) return null
  return keys.find((k) => p.colorGalleries[k].join('|') === p.images.join('|')) || keys[0]
}
insert(
  'products',
  [...metaCols, 'name', 'brand_id', 'category_id', 'gender', 'age_group', 'price', 'cost_price',
    'description', 'materials', 'key_features', 'fit', 'care', 'default_color', 'status'],
  T.products,
  (r) => [
    ...meta('products', r), q(r.name), q(ref('brands', r.brandId, r.name)),
    q(ref('categories', r.categoryId, r.name)), q(r.gender), q(r.ageGroup ?? null),
    q(r.price), q(r.costPrice), q(r.description), jsonb(r.materials), textArr(r.keyFeatures),
    q(r.fit), q(r.care), q(defaultColor(r)), q(r.status),
  ],
)
const photos = []
for (const p of T.products) {
  const galleries = p.colorGalleries && Object.keys(p.colorGalleries).length
    ? Object.entries(p.colorGalleries)
    : [[null, p.images]]
  for (const [color, list] of galleries)
    list.forEach((file, i) => photos.push({ p, color, i, file }))
}
insert(
  'product_images',
  ['id', 'organization_id', 'product_id', 'color', 'sort_order', 'path', 'object_position', 'alt'],
  photos,
  (r) => [
    q(uuid('productImages', `${r.p.id}|${r.color ?? ''}|${r.i}`)), q(ORG),
    q(uuid('products', r.p.id)), q(r.color), q(r.i), q(r.file), q(position(r.file)),
    q(r.color ? `${r.p.name} (${r.color})` : r.p.name),
  ],
)
const seen = new Set()
for (const v of T.productVariants) {
  const k = `${v.productId}|${v.size}|${v.color}`
  if (seen.has(k)) throw new Error('Duplicate variant ' + k)
  seen.add(k)
}
insert('product_variants', [...metaCols, 'product_id', 'size', 'color', 'sku', 'stock_qty'], T.productVariants, (r) => [
  ...meta('productVariants', r), q(ref('products', r.productId, r.sku)), q(r.size), q(r.color), q(r.sku), q(r.stockQty),
])

// ---------- write split files into supabase/seed/ ----------------------------
const seedDir = path.join(here, 'seed')
rmSync(seedDir, { recursive: true, force: true })
mkdirSync(seedDir, { recursive: true })

const MAX_BYTES = 135 * 1024
const files = []
let part = 1
let buf = ''
let tablesInBuf = new Set()

const flush = () => {
  if (!buf) return
  const label = [...tablesInBuf].slice(0, 2).join('-')
  const num = String(part++).padStart(2, '0')
  const filename = `${num}-${label}.sql`
  const content =
    `-- JACOH STEP seed part ${num} (${[...tablesInBuf].join(', ')})\n` +
    `-- Run in order inside Supabase SQL Editor. Idempotent (ON CONFLICT DO NOTHING).\n\n` +
    `begin;\n\n${buf}\ncommit;\n`
  writeFileSync(path.join(seedDir, filename), content)
  files.push({ file: `supabase/seed/${filename}`, bytes: Buffer.byteLength(content) })
  buf = ''
  tablesInBuf = new Set()
}

for (const block of out) {
  if (buf && Buffer.byteLength(buf) + Buffer.byteLength(block.sql) > MAX_BYTES) {
    flush()
  }
  buf += (buf ? '\n' : '') + block.sql
  tablesInBuf.add(block.table)
}
flush()

writeFileSync(
  path.join(here, 'seed.sql'),
  `-- SUPERSEDED: this single-file seed was too large for the Supabase SQL Editor.\n` +
    `-- Run the numbered files in supabase/seed/ in order instead (see supabase/PLAN.md).\n`,
)

const byGender = {}
for (const p of T.products) byGender[p.gender] = (byGender[p.gender] || 0) + 1
console.log(`Wrote ${files.length} files in supabase/seed/:`)
console.table(files.map((f) => ({ file: f.file, kb: (f.bytes / 1024).toFixed(1) })))
console.log('Products by gender:', byGender)

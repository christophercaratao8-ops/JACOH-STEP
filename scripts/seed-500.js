import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';

const { Client } = pg;

const ORDER_COUNT = 500;
const RANDOM_SEED = 42;
const START_DATE = new Date('2025-12-08T00:00:00Z');
const END_DATE = new Date('2026-12-07T23:59:59Z');
const ORG_ID = '00000000-0000-4000-8000-000000000001';

// Deterministic PRNG (Mulberry32)
function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(RANDOM_SEED);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;

const env = fs.readFileSync(path.resolve('.env'), 'utf8');
const dbUrl = env.match(/^SUPABASE_DB_URL=(.+)$/m)?.[1]?.trim().replace(/^["']|["']$/g, '');
if (!dbUrl) {
  console.error('Missing SUPABASE_DB_URL in .env');
  process.exit(1);
}

const resetFlag = process.argv.includes('--reset');

async function main() {
  const c = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await c.connect();

  try {
    await c.query('BEGIN');

    // 2. Schema prep: add is_test BOOLEAN DEFAULT FALSE
    for (const tbl of [
      'transactions',
      'customers',
      'refunds',
      'order_status_history',
      'stock_movements',
      'inventory_batches',
    ]) {
      await c.query(`ALTER TABLE public.${tbl} ADD COLUMN IF NOT EXISTS is_test BOOLEAN DEFAULT FALSE`);
    }

    // 1. Clean existing test orders
    await c.query('DELETE FROM public.refunds WHERE organization_id = $1', [ORG_ID]);
    await c.query('DELETE FROM public.order_status_history WHERE organization_id = $1', [ORG_ID]);
    await c.query('DELETE FROM public.transaction_item_batches WHERE organization_id = $1', [ORG_ID]);
    await c.query('DELETE FROM public.transaction_items WHERE organization_id = $1', [ORG_ID]);
    await c.query('DELETE FROM public.stock_movements WHERE organization_id = $1', [ORG_ID]);
    await c.query('DELETE FROM public.transactions WHERE organization_id = $1', [ORG_ID]);
    await c.query('DELETE FROM public.inventory_batches WHERE organization_id = $1 AND is_test = true', [ORG_ID]);
    await c.query('DELETE FROM public.customers WHERE organization_id = $1 AND is_test = true', [ORG_ID]);
    await c.query(
      "UPDATE public.inventory_batches SET remaining_qty = initial_qty WHERE organization_id = $1 AND batch_code LIKE 'OPENING-%'",
      [ORG_ID]
    );

    // 3. Insert 40 test customers (mix of Registered and Walk-in)
    const firstNames = ['Juan', 'Maria', 'Jose', 'Ana', 'Carlos', 'Sofia', 'Miguel', 'Lucia', 'Rafael', 'Camille'];
    const lastNames = ['Santos', 'Reyes', 'Cruz', 'Garcia', 'Mendoza', 'Torres', 'Flores', 'Ramos', 'Aquino', 'Navarro'];
    const customerIds = [];
    for (let i = 1; i <= 40; i++) {
      const id = crypto.randomUUID();
      const isWalkIn = i % 2 === 0;
      const fn = firstNames[(i - 1) % firstNames.length];
      const ln = lastNames[Math.floor((i - 1) / 4) % lastNames.length] + ' ' + i;
      customerIds.push({
        id,
        fn,
        ln,
        email: `test.cust.${i}@jacoh.ph`,
        phone: `+63917${String(1000000 + i).slice(-7)}`,
        type: isWalkIn ? 'Walk-in' : 'Registered',
        isWalkIn,
      });
    }
    await c.query(
      `INSERT INTO public.customers (id, organization_id, first_name, last_name, email, phone, type, is_walk_in, status, is_test)
       SELECT x.id, $1, x.fn, x.ln, x.email, x.phone, x.type, x.is_walk_in, 'active', true
       FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, fn text, ln text, email text, phone text, type text, is_walk_in boolean)`,
      [ORG_ID, JSON.stringify(customerIds.map((x) => ({ id: x.id, fn: x.fn, ln: x.ln, email: x.email, phone: x.phone, type: x.type, is_walk_in: x.isWalkIn })))]
    );

    // 4. Add is_test = true restock batches so 500 orders never hit negative stock
    const variants = (
      await c.query(
        `SELECT v.id, v.sku, p.price, coalesce(p.cost_price, 0) as cost_price
         FROM public.product_variants v
         JOIN public.products p ON p.id = v.product_id
         WHERE v.organization_id = $1 AND p.status = 'active'`,
        [ORG_ID]
      )
    ).rows;

    const restockRows = [];
    for (const v of variants) {
      restockRows.push({ id: crypto.randomUUID(), variant_id: v.id, batch_code: `TEST-RST1-${v.sku}`, date_received: '2025-12-01T00:00:00Z', unit_cost: Number(v.cost_price) });
      restockRows.push({ id: crypto.randomUUID(), variant_id: v.id, batch_code: `TEST-RST2-${v.sku}`, date_received: '2026-06-15T00:00:00Z', unit_cost: Number(v.cost_price) });
    }
    await c.query(
      `INSERT INTO public.inventory_batches (id, organization_id, variant_id, batch_code, date_received, initial_qty, remaining_qty, unit_cost, is_test)
       SELECT x.id, $1, x.variant_id, x.batch_code, x.date_received::timestamptz, 10, 10, x.unit_cost, true
       FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, variant_id uuid, batch_code text, date_received text, unit_cost numeric)`,
      [ORG_ID, JSON.stringify(restockRows)]
    );

    // Load all batches in FIFO order into memory
    const allBatches = (
      await c.query(
        `SELECT id, variant_id, remaining_qty, date_received
         FROM public.inventory_batches
         WHERE organization_id = $1 AND remaining_qty > 0
         ORDER BY date_received ASC, id ASC`,
        [ORG_ID]
      )
    ).rows;
    const batchesByVariant = new Map();
    for (const b of allBatches) {
      if (!batchesByVariant.has(b.variant_id)) batchesByVariant.set(b.variant_id, []);
      batchesByVariant.get(b.variant_id).push(b);
    }

    const staffRow = (await c.query('SELECT id FROM public.staff_members WHERE organization_id = $1 LIMIT 1', [ORG_ID])).rows[0];
    const staffId = staffRow?.id || null;

    const walkInPayments = ['Cash', 'GCash', 'Maya', 'QR Ph'];
    const onlinePayments = ['GCash', 'COD', 'Maya', 'QR Ph'];
    const couriers = ['J&T Express', 'LBC Express', 'Ninja Van', 'Flash Express'];

    let salSeq = 0;
    let ordSeq = 0;

    const txRows = [];
    const itemRows = [];
    const tibRows = [];
    const moveRows = [];
    const histRows = [];
    const refundRows = [];
    const refundedTxIds = [];

    for (let i = 0; i < ORDER_COUNT; i++) {
      const monthOffset = i % 12;
      const baseMonth = new Date(Date.UTC(2025, 11 + monthOffset, 1));
      const day = randInt(1, 28);
      const hour = randInt(8, 20);
      const min = randInt(0, 59);
      const orderDate = new Date(
        Math.min(
          END_DATE.getTime(),
          Math.max(START_DATE.getTime(), Date.UTC(baseMonth.getUTCFullYear(), baseMonth.getUTCMonth(), day, hour, min))
        )
      ).toISOString();

      const channel = rand() < 0.55 ? 'walk-in-sale' : 'online-order';
      const paymentMethod = channel === 'walk-in-sale' ? pick(walkInPayments) : pick(onlinePayments);
      const recordNumber =
        channel === 'walk-in-sale'
          ? `SAL-${String(++salSeq).padStart(4, '0')}`
          : `ORD-${String(++ordSeq).padStart(4, '0')}`;

      const r = rand();
      const targetStatus =
        r < 0.65 ? 'Completed' : r < 0.77 ? 'Pending' : r < 0.85 ? 'Processing' : r < 0.93 ? 'Cancelled' : 'Refunded';

      const itemCount = randInt(1, 3);
      const chosenVariants = [];
      let subtotal = 0;
      for (let k = 0; k < itemCount; k++) {
        const v = pick(variants);
        const qty = randInt(1, 2);
        chosenVariants.push({ variant: v, qty });
        subtotal += Number(v.price) * qty;
      }
      const shippingFee = channel === 'online-order' ? 89 : 0;
      const total = subtotal + shippingFee;
      const customerId = pick(customerIds).id;
      const txId = crypto.randomUUID();

      const initialStatus = targetStatus === 'Refunded' ? 'Completed' : targetStatus === 'Cancelled' ? 'Cancelled' : targetStatus;
      txRows.push({
        id: txId,
        record_number: recordNumber,
        channel,
        customer_id: customerId,
        staff_id: staffId,
        date: orderDate,
        subtotal,
        shipping_fee: shippingFee,
        total,
        payment_method: paymentMethod,
        status: initialStatus,
        cancel_reason: targetStatus === 'Cancelled' ? 'Customer requested cancellation' : '',
        courier: channel === 'online-order' ? pick(couriers) : '',
      });

      const touchedBatches = [];
      for (const { variant, qty } of chosenVariants) {
        const itemId = crypto.randomUUID();
        itemRows.push({ id: itemId, transaction_id: txId, variant_id: variant.id, qty, unit_price: Number(variant.price) });

        let needed = qty;
        const vBatches = batchesByVariant.get(variant.id) || [];
        for (const b of vBatches) {
          if (needed <= 0) break;
          if (b.remaining_qty <= 0) continue;
          const take = Math.min(needed, b.remaining_qty);
          b.remaining_qty -= take;
          tibRows.push({ id: crypto.randomUUID(), transaction_item_id: itemId, batch_id: b.id, qty: take });
          moveRows.push({ variant_id: variant.id, type: 'sale', qty: -take, transaction_id: txId, date: orderDate, note: 'Seeded sale' });
          touchedBatches.push({ batch: b, variant_id: variant.id, qty: take });
          needed -= take;
        }
        if (needed > 0) throw new Error(`Insufficient stock for variant ${variant.sku}`);
      }

      histRows.push({
        transaction_id: txId,
        status: targetStatus === 'Cancelled' ? 'Pending' : initialStatus,
        changed_by_staff_id: staffId,
        changed_by_role: 'staff',
        date: orderDate,
        note: 'Seeded order',
      });

      if (targetStatus === 'Cancelled') {
        for (const tb of touchedBatches) {
          tb.batch.remaining_qty += tb.qty;
          moveRows.push({ variant_id: tb.variant_id, type: 'return', qty: tb.qty, transaction_id: txId, date: orderDate, note: 'Seeded cancel' });
        }
        histRows.push({
          transaction_id: txId,
          status: 'Cancelled',
          changed_by_staff_id: staffId,
          changed_by_role: 'owner',
          date: orderDate,
          note: 'Customer requested cancellation',
        });
      } else if (targetStatus === 'Refunded') {
        const refundAmt = rand() < 0.5 ? total : Math.round(total * 0.5);
        refundRows.push({
          id: crypto.randomUUID(),
          transaction_id: txId,
          amount: refundAmt,
          reason: 'Seeded refund',
          status: 'Approved',
          date: orderDate,
        });
        refundedTxIds.push(txId);
        histRows.push({
          transaction_id: txId,
          status: 'Refunded',
          changed_by_staff_id: staffId,
          changed_by_role: 'owner',
          date: orderDate,
          note: `Refund approved: ${refundAmt.toFixed(2)}`,
        });
      }
    }

    // Bulk insert everything
    await c.query(
      `INSERT INTO public.transactions (id, organization_id, record_number, channel, customer_id, staff_id, date, subtotal, discount, shipping_fee, tax, total, payment_method, status, cancel_reason, courier, is_test)
       SELECT x.id, $1, x.record_number, x.channel, x.customer_id, x.staff_id, x.date::timestamptz, x.subtotal, 0, x.shipping_fee, 0, x.total, x.payment_method, x.status, x.cancel_reason, x.courier, true
       FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, record_number text, channel text, customer_id uuid, staff_id uuid, date text, subtotal numeric, shipping_fee numeric, total numeric, payment_method text, status text, cancel_reason text, courier text)`,
      [ORG_ID, JSON.stringify(txRows)]
    );

    await c.query(
      `INSERT INTO public.transaction_items (id, organization_id, transaction_id, variant_id, qty, unit_price)
       SELECT x.id, $1, x.transaction_id, x.variant_id, x.qty, x.unit_price
       FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, transaction_id uuid, variant_id uuid, qty int, unit_price numeric)`,
      [ORG_ID, JSON.stringify(itemRows)]
    );

    await c.query(
      `INSERT INTO public.transaction_item_batches (id, organization_id, transaction_item_id, batch_id, qty)
       SELECT x.id, $1, x.transaction_item_id, x.batch_id, x.qty
       FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, transaction_item_id uuid, batch_id uuid, qty int)`,
      [ORG_ID, JSON.stringify(tibRows)]
    );

    await c.query(
      `INSERT INTO public.stock_movements (organization_id, variant_id, type, qty, transaction_id, date, note, is_test)
       SELECT $1, x.variant_id, x.type, x.qty, x.transaction_id, x.date::timestamptz, x.note, true
       FROM jsonb_to_recordset($2::jsonb) AS x(variant_id uuid, type text, qty int, transaction_id uuid, date text, note text)`,
      [ORG_ID, JSON.stringify(moveRows)]
    );

    // Update batch remaining_qty (trigger syncs product_variants.stock_qty)
    const batchUpdates = allBatches.map((b) => ({ id: b.id, remaining_qty: b.remaining_qty }));
    await c.query(
      `UPDATE public.inventory_batches b
       SET remaining_qty = x.remaining_qty
       FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, remaining_qty int)
       WHERE b.id = x.id`,
      [JSON.stringify(batchUpdates)]
    );

    // Insert Approved refunds BEFORE updating transactions.status = 'Refunded'
    await c.query(
      `INSERT INTO public.refunds (id, organization_id, transaction_id, amount, reason, status, requested_at, processed_at, is_test)
       SELECT x.id, $1, x.transaction_id, x.amount, x.reason, x.status, x.date::timestamptz, x.date::timestamptz, true
       FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, transaction_id uuid, amount numeric, reason text, status text, date text)`,
      [ORG_ID, JSON.stringify(refundRows)]
    );

    if (refundedTxIds.length > 0) {
      await c.query(`UPDATE public.transactions SET status = 'Refunded' WHERE id = ANY($1::uuid[])`, [refundedTxIds]);
    }

    await c.query(
      `INSERT INTO public.order_status_history (organization_id, transaction_id, status, changed_by_staff_id, changed_by_role, date, note, is_test)
       SELECT $1, x.transaction_id, x.status, x.changed_by_staff_id, x.changed_by_role, x.date::timestamptz, x.note, true
       FROM jsonb_to_recordset($2::jsonb) AS x(transaction_id uuid, status text, changed_by_staff_id uuid, changed_by_role text, date text, note text)`,
      [ORG_ID, JSON.stringify(histRows)]
    );

    await c.query('COMMIT');
    console.log(`SEED_500_OK (reset=${resetFlag})`);

    // 6. Validation
    const totalTx = (await c.query('SELECT count(*)::int as cnt FROM public.transactions WHERE organization_id = $1', [ORG_ID])).rows[0];
    const byStatus = (await c.query('SELECT status, count(*)::int as cnt FROM public.transactions WHERE organization_id = $1 GROUP BY status ORDER BY status', [ORG_ID])).rows;
    const byPayment = (await c.query('SELECT payment_method, count(*)::int as cnt FROM public.transactions WHERE organization_id = $1 GROUP BY payment_method ORDER BY payment_method', [ORG_ID])).rows;
    const byMonth = (await c.query("SELECT to_char(date AT TIME ZONE 'Asia/Manila', 'YYYY-MM') as month, count(*)::int as cnt FROM public.transactions WHERE organization_id = $1 GROUP BY 1 ORDER BY 1", [ORG_ID])).rows;
    const rev = (await c.query(`
      SELECT
        coalesce(sum(total), 0) as gross_revenue,
        coalesce((SELECT sum(amount) FROM public.refunds WHERE organization_id = $1 AND status = 'Approved'), 0) as approved_refunds,
        coalesce(sum(total), 0) - coalesce((SELECT sum(amount) FROM public.refunds WHERE organization_id = $1 AND status = 'Approved'), 0) as net_revenue
      FROM public.transactions
      WHERE organization_id = $1 AND status IN ('Completed', 'Refunded')
    `, [ORG_ID])).rows[0];
    const negBatches = (await c.query('SELECT count(*)::int as cnt FROM public.inventory_batches WHERE remaining_qty < 0')).rows[0];
    const sync = (await c.query('SELECT (SELECT coalesce(sum(stock_qty),0) FROM public.product_variants) as variants_stock, (SELECT coalesce(sum(remaining_qty),0) FROM public.inventory_batches) as batches_remaining')).rows[0];

    console.log('TOTAL_TRANSACTIONS:', JSON.stringify(totalTx));
    console.log('BY_STATUS:', JSON.stringify(byStatus));
    console.log('BY_PAYMENT:', JSON.stringify(byPayment));
    console.log('BY_MONTH:', JSON.stringify(byMonth));
    console.log('REVENUE:', JSON.stringify(rev));
    console.log('NEGATIVE_BATCHES:', JSON.stringify(negBatches));
    console.log('STOCK_SYNC:', JSON.stringify(sync));
  } catch (e) {
    await c.query('ROLLBACK');
    console.error('SEED_FAILED:', e.message);
    process.exit(1);
  } finally {
    await c.end();
  }
}

main();

-- =====================================================================
-- JACOH STEP — OLAP (ROLAP) Star Schema Views, Indexes & Query RPC
-- Safe, read-only reporting layer:
--   * All views use security_invoker = true (respects Supabase RLS)
--   * Zero modifications to existing tables or data
--   * Multi-org isolated (is_org_member / is_super_admin)
--   * All aggregations computed in PostgreSQL via GROUP BY
-- =====================================================================

-- 1) Non-destructive performance indexes
CREATE INDEX IF NOT EXISTS olap_tx_org_status_date_idx
  ON public.transactions (organization_id, status, date);

CREATE INDEX IF NOT EXISTS olap_refunds_tx_status_idx
  ON public.refunds (transaction_id, status)
  WHERE status = 'Approved';

CREATE INDEX IF NOT EXISTS olap_tx_items_tx_var_idx
  ON public.transaction_items (transaction_id, variant_id);

-- 2) Dimension Views (security_invoker = true)

CREATE OR REPLACE VIEW public.olap_dim_time
WITH (security_invoker = true) AS
SELECT DISTINCT
  t.organization_id,
  (t.date AT TIME ZONE 'Asia/Manila')::date AS day_date,
  to_char((t.date AT TIME ZONE 'Asia/Manila')::date, 'YYYY-MM-DD') AS time_day,
  to_char((t.date AT TIME ZONE 'Asia/Manila')::date, 'YYYY-MM') AS time_month,
  to_char((t.date AT TIME ZONE 'Asia/Manila')::date, 'YYYY') || '-Q' || EXTRACT(QUARTER FROM (t.date AT TIME ZONE 'Asia/Manila'))::int::text AS time_quarter,
  EXTRACT(YEAR FROM (t.date AT TIME ZONE 'Asia/Manila'))::int::text AS time_year
FROM public.transactions t;

CREATE OR REPLACE VIEW public.olap_dim_product
WITH (security_invoker = true) AS
SELECT
  p.id AS product_id,
  p.organization_id,
  p.name AS product_name,
  p.gender,
  p.status AS product_status,
  b.id AS brand_id,
  b.name AS brand_name,
  c.id AS category_id,
  c.name AS category_name
FROM public.products p
LEFT JOIN public.brands b ON b.id = p.brand_id
LEFT JOIN public.categories c ON c.id = p.category_id;

CREATE OR REPLACE VIEW public.olap_dim_channel
WITH (security_invoker = true) AS
SELECT DISTINCT
  t.organization_id,
  t.channel AS channel_key,
  CASE t.channel
    WHEN 'walk-in-sale' THEN 'Walk-in Sales'
    WHEN 'online-order' THEN 'Online Orders'
    ELSE COALESCE(t.channel, 'Other')
  END AS channel_label
FROM public.transactions t;

CREATE OR REPLACE VIEW public.olap_dim_payment
WITH (security_invoker = true) AS
SELECT DISTINCT
  t.organization_id,
  CASE
    WHEN lower(trim(COALESCE(t.payment_method, ''))) IN ('cod', 'cash on delivery') THEN 'Cash on Delivery'
    WHEN trim(COALESCE(t.payment_method, '')) = '' THEN 'Unspecified'
    ELSE trim(t.payment_method)
  END AS payment_method_normalized
FROM public.transactions t;

CREATE OR REPLACE VIEW public.olap_dim_status
WITH (security_invoker = true) AS
SELECT DISTINCT
  t.organization_id,
  t.status AS status_key
FROM public.transactions t;

CREATE OR REPLACE VIEW public.olap_dim_geography
WITH (security_invoker = true) AS
SELECT DISTINCT
  t.organization_id,
  COALESCE(NULLIF(trim(t.delivery_province), ''), 'In-Store / Unspecified') AS province_name,
  COALESCE(NULLIF(trim(t.delivery_city), ''), 'In-Store / Unspecified') AS city_name
FROM public.transactions t;

-- 3) Fact View: olap_fact_sales (1 row per transaction, zero double-counting)
CREATE OR REPLACE VIEW public.olap_fact_sales
WITH (security_invoker = true) AS
WITH refund_agg AS (
  SELECT
    r.transaction_id,
    COALESCE(SUM(r.amount) FILTER (WHERE r.status = 'Approved'), 0)::numeric(14,2) AS approved_refunds
  FROM public.refunds r
  GROUP BY r.transaction_id
),
item_agg AS (
  SELECT
    ti.transaction_id,
    COALESCE(SUM(ti.qty), 0)::int AS units_sold,
    (ARRAY_AGG(p.category_id ORDER BY ti.created_at, ti.id))[1] AS primary_category_id,
    (ARRAY_AGG(COALESCE(c.name, 'Uncategorized') ORDER BY ti.created_at, ti.id))[1] AS primary_category_name,
    (ARRAY_AGG(p.brand_id ORDER BY ti.created_at, ti.id))[1] AS primary_brand_id,
    (ARRAY_AGG(COALESCE(b.name, 'Unbranded') ORDER BY ti.created_at, ti.id))[1] AS primary_brand_name,
    (ARRAY_AGG(p.id ORDER BY ti.created_at, ti.id))[1] AS primary_product_id,
    (ARRAY_AGG(COALESCE(p.name, 'Unknown Product') ORDER BY ti.created_at, ti.id))[1] AS primary_product_name,
    (ARRAY_AGG(COALESCE(p.gender, 'Unisex') ORDER BY ti.created_at, ti.id))[1] AS primary_gender
  FROM public.transaction_items ti
  JOIN public.product_variants pv ON pv.id = ti.variant_id
  JOIN public.products p ON p.id = pv.product_id
  LEFT JOIN public.categories c ON c.id = p.category_id
  LEFT JOIN public.brands b ON b.id = p.brand_id
  GROUP BY ti.transaction_id
)
SELECT
  t.id AS transaction_id,
  t.organization_id,
  t.record_number,
  t.date AS transaction_at,
  (t.date AT TIME ZONE 'Asia/Manila')::date AS day_date,
  EXTRACT(YEAR FROM (t.date AT TIME ZONE 'Asia/Manila'))::int::text AS time_year,
  to_char((t.date AT TIME ZONE 'Asia/Manila')::date, 'YYYY') || '-Q' || EXTRACT(QUARTER FROM (t.date AT TIME ZONE 'Asia/Manila'))::int::text AS time_quarter,
  to_char((t.date AT TIME ZONE 'Asia/Manila')::date, 'YYYY-MM') AS time_month,
  to_char((t.date AT TIME ZONE 'Asia/Manila')::date, 'YYYY-MM-DD') AS time_day,
  t.channel,
  CASE t.channel
    WHEN 'walk-in-sale' THEN 'Walk-in Sales'
    WHEN 'online-order' THEN 'Online Orders'
    ELSE COALESCE(t.channel, 'Other')
  END AS channel_label,
  CASE
    WHEN lower(trim(COALESCE(t.payment_method, ''))) IN ('cod', 'cash on delivery') THEN 'Cash on Delivery'
    WHEN trim(COALESCE(t.payment_method, '')) = '' THEN 'Unspecified'
    ELSE trim(t.payment_method)
  END AS payment_method_normalized,
  t.status,
  COALESCE(NULLIF(trim(t.delivery_province), ''), 'In-Store / Unspecified') AS province_name,
  COALESCE(NULLIF(trim(t.delivery_city), ''), 'In-Store / Unspecified') AS city_name,
  ia.primary_category_id,
  COALESCE(ia.primary_category_name, 'Uncategorized') AS primary_category_name,
  ia.primary_brand_id,
  COALESCE(ia.primary_brand_name, 'Unbranded') AS primary_brand_name,
  ia.primary_product_id,
  COALESCE(ia.primary_product_name, 'Unknown Product') AS primary_product_name,
  COALESCE(ia.primary_gender, 'Unspecified') AS primary_gender,
  1::int AS order_count,
  COALESCE(ia.units_sold, 0)::int AS units_sold,
  COALESCE(t.discount, 0)::numeric(14,2) AS discount_amount,
  COALESCE(t.shipping_fee, 0)::numeric(14,2) AS shipping_fee,
  CASE WHEN t.status IN ('Completed', 'Refunded') THEN COALESCE(t.total, 0) ELSE 0 END::numeric(14,2) AS gross_revenue,
  COALESCE(ra.approved_refunds, 0)::numeric(14,2) AS approved_refunds,
  (CASE WHEN t.status IN ('Completed', 'Refunded') THEN COALESCE(t.total, 0) ELSE 0 END - COALESCE(ra.approved_refunds, 0))::numeric(14,2) AS net_revenue
FROM public.transactions t
LEFT JOIN refund_agg ra ON ra.transaction_id = t.id
LEFT JOIN item_agg ia ON ia.transaction_id = t.id;

-- 4) ROLAP Metadata RPC (SECURITY INVOKER — enforces RLS & org membership)
CREATE OR REPLACE FUNCTION public.olap_cube_meta(p_org_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF p_org_id IS NULL THEN
    RAISE EXCEPTION 'organization_id is required';
  END IF;
  IF NOT (public.is_org_member(p_org_id) OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Access denied for organization %', p_org_id;
  END IF;

  SELECT jsonb_build_object(
    'min_date', (SELECT MIN(time_day) FROM public.olap_fact_sales WHERE organization_id = p_org_id),
    'max_date', (SELECT MAX(time_day) FROM public.olap_fact_sales WHERE organization_id = p_org_id),
    'total_rows', (SELECT COUNT(*)::int FROM public.olap_fact_sales WHERE organization_id = p_org_id),
    'years', COALESCE((
      SELECT jsonb_agg(yr ORDER BY yr)
      FROM (SELECT DISTINCT time_year AS yr FROM public.olap_fact_sales WHERE organization_id = p_org_id) y
    ), '[]'::jsonb),
    'dimensions', jsonb_build_object(
      'channel', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('key', channel, 'label', channel_label) ORDER BY channel_label)
        FROM (SELECT DISTINCT channel, channel_label FROM public.olap_fact_sales WHERE organization_id = p_org_id) d
      ), '[]'::jsonb),
      'payment_method', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('key', pm, 'label', pm) ORDER BY pm)
        FROM (SELECT DISTINCT payment_method_normalized AS pm FROM public.olap_fact_sales WHERE organization_id = p_org_id) d
      ), '[]'::jsonb),
      'status', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('key', status, 'label', status) ORDER BY status)
        FROM (SELECT DISTINCT status FROM public.olap_fact_sales WHERE organization_id = p_org_id) d
      ), '[]'::jsonb),
      'category', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('key', name, 'label', name) ORDER BY name)
        FROM (SELECT DISTINCT name FROM public.categories WHERE organization_id = p_org_id) d
      ), '[]'::jsonb),
      'brand', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('key', name, 'label', name) ORDER BY name)
        FROM (SELECT DISTINCT name FROM public.brands WHERE organization_id = p_org_id) d
      ), '[]'::jsonb),
      'product', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('key', name, 'label', name) ORDER BY name)
        FROM (SELECT DISTINCT name FROM public.products WHERE organization_id = p_org_id) d
      ), '[]'::jsonb),
      'gender', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('key', gender, 'label', gender) ORDER BY gender)
        FROM (SELECT DISTINCT gender FROM public.products WHERE organization_id = p_org_id AND gender IS NOT NULL) d
      ), '[]'::jsonb),
      'province', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('key', province_name, 'label', province_name) ORDER BY province_name)
        FROM (SELECT DISTINCT province_name FROM public.olap_fact_sales WHERE organization_id = p_org_id) d
      ), '[]'::jsonb),
      'city', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('key', city_name, 'label', city_name) ORDER BY city_name)
        FROM (SELECT DISTINCT city_name FROM public.olap_fact_sales WHERE organization_id = p_org_id) d
      ), '[]'::jsonb)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- 5) ROLAP Cube Query RPC (SECURITY INVOKER, parameterized & whitelisted GROUP BY)
CREATE OR REPLACE FUNCTION public.olap_cube_query(
  p_org_id uuid,
  p_row_dim text DEFAULT 'time_year',
  p_col_dim text DEFAULT 'channel',
  p_measure text DEFAULT 'net_revenue',
  p_filters jsonb DEFAULT '{}'::jsonb,
  p_time_level text DEFAULT 'time_year',
  p_limit int DEFAULT 15,
  p_offset int DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_allowed_dims text[] := ARRAY[
    'time_year', 'time_quarter', 'time_month', 'time_day',
    'category', 'brand', 'product', 'gender',
    'channel', 'payment_method', 'status',
    'province', 'city'
  ];
  v_allowed_measures text[] := ARRAY[
    'net_revenue', 'gross_revenue', 'approved_refunds',
    'order_count', 'units_sold', 'discount_total', 'shipping_total'
  ];
  v_kpi jsonb;
  v_columns jsonb;
  v_rows jsonb;
  v_total_rows int;
  v_grand_total numeric(14,2);
  v_trend jsonb;
  v_breakdown jsonb;
  v_time_gran text;
  v_safe_limit int := GREATEST(1, LEAST(COALESCE(p_limit, 15), 200));
  v_safe_offset int := GREATEST(0, COALESCE(p_offset, 0));
BEGIN
  IF p_org_id IS NULL THEN
    RAISE EXCEPTION 'organization_id is required';
  END IF;
  IF NOT (public.is_org_member(p_org_id) OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Access denied for organization %', p_org_id;
  END IF;
  IF NOT (p_row_dim = ANY(v_allowed_dims)) THEN
    RAISE EXCEPTION 'Invalid row dimension: %', p_row_dim;
  END IF;
  IF NOT (p_col_dim = ANY(v_allowed_dims)) THEN
    RAISE EXCEPTION 'Invalid column dimension: %', p_col_dim;
  END IF;
  IF NOT (p_measure = ANY(v_allowed_measures)) THEN
    RAISE EXCEPTION 'Invalid measure: %', p_measure;
  END IF;

  v_time_gran := CASE
    WHEN p_time_level IN ('time_year', 'time_quarter', 'time_month', 'time_day') THEN p_time_level
    ELSE 'time_year'
  END;

  CREATE TEMP TABLE IF NOT EXISTS _olap_filtered_facts (
    transaction_id uuid,
    time_year text,
    time_quarter text,
    time_month text,
    time_day text,
    channel text,
    channel_label text,
    payment_method_normalized text,
    status text,
    province_name text,
    city_name text,
    primary_category_name text,
    primary_brand_name text,
    primary_product_name text,
    primary_gender text,
    order_count int,
    units_sold int,
    discount_amount numeric(14,2),
    shipping_fee numeric(14,2),
    gross_revenue numeric(14,2),
    approved_refunds numeric(14,2),
    net_revenue numeric(14,2),
    row_key text,
    row_label text,
    col_key text,
    col_label text,
    measure_val numeric(14,2)
  ) ON COMMIT DROP;

  TRUNCATE TABLE _olap_filtered_facts;

  INSERT INTO _olap_filtered_facts
  SELECT
    f.transaction_id,
    f.time_year,
    f.time_quarter,
    f.time_month,
    f.time_day,
    f.channel,
    f.channel_label,
    f.payment_method_normalized,
    f.status,
    f.province_name,
    f.city_name,
    f.primary_category_name,
    f.primary_brand_name,
    f.primary_product_name,
    f.primary_gender,
    f.order_count,
    f.units_sold,
    f.discount_amount,
    f.shipping_fee,
    f.gross_revenue,
    f.approved_refunds,
    f.net_revenue,
    CASE p_row_dim
      WHEN 'time_year' THEN f.time_year
      WHEN 'time_quarter' THEN f.time_quarter
      WHEN 'time_month' THEN f.time_month
      WHEN 'time_day' THEN f.time_day
      WHEN 'category' THEN f.primary_category_name
      WHEN 'brand' THEN f.primary_brand_name
      WHEN 'product' THEN f.primary_product_name
      WHEN 'gender' THEN f.primary_gender
      WHEN 'channel' THEN f.channel
      WHEN 'payment_method' THEN f.payment_method_normalized
      WHEN 'status' THEN f.status
      WHEN 'province' THEN f.province_name
      WHEN 'city' THEN f.city_name
    END AS row_key,
    CASE p_row_dim
      WHEN 'time_year' THEN f.time_year
      WHEN 'time_quarter' THEN f.time_quarter
      WHEN 'time_month' THEN f.time_month
      WHEN 'time_day' THEN f.time_day
      WHEN 'category' THEN f.primary_category_name
      WHEN 'brand' THEN f.primary_brand_name
      WHEN 'product' THEN f.primary_product_name
      WHEN 'gender' THEN f.primary_gender
      WHEN 'channel' THEN f.channel_label
      WHEN 'payment_method' THEN f.payment_method_normalized
      WHEN 'status' THEN f.status
      WHEN 'province' THEN f.province_name
      WHEN 'city' THEN f.city_name
    END AS row_label,
    CASE p_col_dim
      WHEN 'time_year' THEN f.time_year
      WHEN 'time_quarter' THEN f.time_quarter
      WHEN 'time_month' THEN f.time_month
      WHEN 'time_day' THEN f.time_day
      WHEN 'category' THEN f.primary_category_name
      WHEN 'brand' THEN f.primary_brand_name
      WHEN 'product' THEN f.primary_product_name
      WHEN 'gender' THEN f.primary_gender
      WHEN 'channel' THEN f.channel
      WHEN 'payment_method' THEN f.payment_method_normalized
      WHEN 'status' THEN f.status
      WHEN 'province' THEN f.province_name
      WHEN 'city' THEN f.city_name
    END AS col_key,
    CASE p_col_dim
      WHEN 'time_year' THEN f.time_year
      WHEN 'time_quarter' THEN f.time_quarter
      WHEN 'time_month' THEN f.time_month
      WHEN 'time_day' THEN f.time_day
      WHEN 'category' THEN f.primary_category_name
      WHEN 'brand' THEN f.primary_brand_name
      WHEN 'product' THEN f.primary_product_name
      WHEN 'gender' THEN f.primary_gender
      WHEN 'channel' THEN f.channel_label
      WHEN 'payment_method' THEN f.payment_method_normalized
      WHEN 'status' THEN f.status
      WHEN 'province' THEN f.province_name
      WHEN 'city' THEN f.city_name
    END AS col_label,
    CASE p_measure
      WHEN 'net_revenue' THEN f.net_revenue
      WHEN 'gross_revenue' THEN f.gross_revenue
      WHEN 'approved_refunds' THEN f.approved_refunds
      WHEN 'order_count' THEN f.order_count::numeric(14,2)
      WHEN 'units_sold' THEN f.units_sold::numeric(14,2)
      WHEN 'discount_total' THEN f.discount_amount
      WHEN 'shipping_total' THEN f.shipping_fee
    END AS measure_val
  FROM public.olap_fact_sales f
  WHERE f.organization_id = p_org_id
    AND (
      jsonb_array_length(COALESCE(p_filters->'time_year', '[]'::jsonb)) = 0
      OR f.time_year = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'time_year')))
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'time_quarter', '[]'::jsonb)) = 0
      OR f.time_quarter = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'time_quarter')))
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'time_month', '[]'::jsonb)) = 0
      OR f.time_month = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'time_month')))
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'time_day', '[]'::jsonb)) = 0
      OR f.time_day = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'time_day')))
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'channel', '[]'::jsonb)) = 0
      OR f.channel = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'channel')))
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'payment_method', '[]'::jsonb)) = 0
      OR f.payment_method_normalized = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'payment_method')))
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'status', '[]'::jsonb)) = 0
      OR f.status = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'status')))
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'province', '[]'::jsonb)) = 0
      OR f.province_name = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'province')))
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'city', '[]'::jsonb)) = 0
      OR f.city_name = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'city')))
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'category', '[]'::jsonb)) = 0
      OR f.primary_category_name = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'category')))
      OR EXISTS (
        SELECT 1
        FROM public.transaction_items ti
        JOIN public.product_variants pv ON pv.id = ti.variant_id
        JOIN public.products p ON p.id = pv.product_id
        JOIN public.categories c ON c.id = p.category_id
        WHERE ti.transaction_id = f.transaction_id
          AND c.name = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'category')))
      )
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'brand', '[]'::jsonb)) = 0
      OR f.primary_brand_name = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'brand')))
      OR EXISTS (
        SELECT 1
        FROM public.transaction_items ti
        JOIN public.product_variants pv ON pv.id = ti.variant_id
        JOIN public.products p ON p.id = pv.product_id
        JOIN public.brands b ON b.id = p.brand_id
        WHERE ti.transaction_id = f.transaction_id
          AND b.name = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'brand')))
      )
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'product', '[]'::jsonb)) = 0
      OR f.primary_product_name = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'product')))
      OR EXISTS (
        SELECT 1
        FROM public.transaction_items ti
        JOIN public.product_variants pv ON pv.id = ti.variant_id
        JOIN public.products p ON p.id = pv.product_id
        WHERE ti.transaction_id = f.transaction_id
          AND p.name = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'product')))
      )
    )
    AND (
      jsonb_array_length(COALESCE(p_filters->'gender', '[]'::jsonb)) = 0
      OR f.primary_gender = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'gender')))
      OR EXISTS (
        SELECT 1
        FROM public.transaction_items ti
        JOIN public.product_variants pv ON pv.id = ti.variant_id
        JOIN public.products p ON p.id = pv.product_id
        WHERE ti.transaction_id = f.transaction_id
          AND p.gender = ANY(ARRAY(SELECT jsonb_array_elements_text(p_filters->'gender')))
      )
    );

  -- KPI Summary
  SELECT jsonb_build_object(
    'total_orders', COUNT(*)::int,
    'completed_orders', COUNT(*) FILTER (WHERE status = 'Completed')::int,
    'pending_orders', COUNT(*) FILTER (WHERE status = 'Pending')::int,
    'processing_orders', COUNT(*) FILTER (WHERE status = 'Processing')::int,
    'cancelled_orders', COUNT(*) FILTER (WHERE status = 'Cancelled')::int,
    'refunded_orders', COUNT(*) FILTER (WHERE status = 'Refunded')::int,
    'gross_revenue', COALESCE(SUM(gross_revenue), 0)::numeric(14,2),
    'approved_refunds', COALESCE(SUM(approved_refunds), 0)::numeric(14,2),
    'net_revenue', COALESCE(SUM(net_revenue), 0)::numeric(14,2),
    'units_sold', COALESCE(SUM(units_sold), 0)::int,
    'discount_total', COALESCE(SUM(discount_amount), 0)::numeric(14,2),
    'shipping_total', COALESCE(SUM(shipping_fee), 0)::numeric(14,2)
  ),
  COALESCE(SUM(measure_val), 0)::numeric(14,2)
  INTO v_kpi, v_grand_total
  FROM _olap_filtered_facts;

  -- Column Totals (SQL GROUP BY)
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object('key', col_key, 'label', col_label, 'total', col_total)
    ORDER BY
      CASE WHEN p_col_dim LIKE 'time_%' THEN col_key END ASC,
      CASE WHEN p_col_dim NOT LIKE 'time_%' THEN col_total END DESC,
      col_key ASC
  ), '[]'::jsonb)
  INTO v_columns
  FROM (
    SELECT col_key, MIN(col_label) AS col_label, COALESCE(SUM(measure_val), 0)::numeric(14,2) AS col_total
    FROM _olap_filtered_facts
    GROUP BY col_key
  ) c;

  -- Total distinct row groups
  SELECT COUNT(DISTINCT row_key)::int INTO v_total_rows FROM _olap_filtered_facts;

  -- Paginated Pivot Rows + Cells (SQL GROUP BY)
  WITH row_totals AS (
    SELECT
      row_key,
      MIN(row_label) AS row_label,
      COALESCE(SUM(measure_val), 0)::numeric(14,2) AS row_total
    FROM _olap_filtered_facts
    GROUP BY row_key
    ORDER BY
      CASE WHEN p_row_dim LIKE 'time_%' THEN row_key END ASC,
      CASE WHEN p_row_dim NOT LIKE 'time_%' THEN COALESCE(SUM(measure_val), 0) END DESC,
      row_key ASC
    LIMIT v_safe_limit OFFSET v_safe_offset
  ),
  cell_agg AS (
    SELECT
      f.row_key,
      f.col_key,
      COALESCE(SUM(f.measure_val), 0)::numeric(14,2) AS cell_val
    FROM _olap_filtered_facts f
    JOIN row_totals rt ON rt.row_key = f.row_key
    GROUP BY f.row_key, f.col_key
  ),
  row_cells AS (
    SELECT
      rt.row_key,
      rt.row_label,
      rt.row_total,
      COALESCE(jsonb_object_agg(ca.col_key, ca.cell_val), '{}'::jsonb) AS cells
    FROM row_totals rt
    LEFT JOIN cell_agg ca ON ca.row_key = rt.row_key
    GROUP BY rt.row_key, rt.row_label, rt.row_total
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'key', row_key,
      'label', row_label,
      'total', row_total,
      'cells', cells
    )
    ORDER BY
      CASE WHEN p_row_dim LIKE 'time_%' THEN row_key END ASC,
      CASE WHEN p_row_dim NOT LIKE 'time_%' THEN row_total END DESC,
      row_key ASC
  ), '[]'::jsonb)
  INTO v_rows
  FROM row_cells;

  -- Time Trend Series (SQL GROUP BY at current time level)
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'key', period_key,
      'label', period_key,
      'value', period_val,
      'orders', period_orders,
      'net_revenue', period_net,
      'gross_revenue', period_gross
    )
    ORDER BY period_key ASC
  ), '[]'::jsonb)
  INTO v_trend
  FROM (
    SELECT
      CASE v_time_gran
        WHEN 'time_year' THEN time_year
        WHEN 'time_quarter' THEN time_quarter
        WHEN 'time_month' THEN time_month
        ELSE time_day
      END AS period_key,
      COALESCE(SUM(measure_val), 0)::numeric(14,2) AS period_val,
      COUNT(*)::int AS period_orders,
      COALESCE(SUM(net_revenue), 0)::numeric(14,2) AS period_net,
      COALESCE(SUM(gross_revenue), 0)::numeric(14,2) AS period_gross
    FROM _olap_filtered_facts
    GROUP BY 1
  ) t;

  -- Breakdown by Column Dimension (for Bar/Share Chart)
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'key', col_key,
      'label', col_label,
      'value', val,
      'orders', orders
    )
    ORDER BY val DESC, col_key ASC
  ), '[]'::jsonb)
  INTO v_breakdown
  FROM (
    SELECT
      col_key,
      MIN(col_label) AS col_label,
      COALESCE(SUM(measure_val), 0)::numeric(14,2) AS val,
      COUNT(*)::int AS orders
    FROM _olap_filtered_facts
    GROUP BY col_key
  ) b;

  RETURN jsonb_build_object(
    'kpi', v_kpi,
    'grand_total', v_grand_total,
    'total_rows', v_total_rows,
    'columns', v_columns,
    'rows', v_rows,
    'trend', v_trend,
    'breakdown', v_breakdown
  );
END;
$$;

-- Restrict views & RPC execution to authenticated users only (never anon)
REVOKE ALL ON public.olap_dim_time FROM PUBLIC, anon;
REVOKE ALL ON public.olap_dim_product FROM PUBLIC, anon;
REVOKE ALL ON public.olap_dim_channel FROM PUBLIC, anon;
REVOKE ALL ON public.olap_dim_payment FROM PUBLIC, anon;
REVOKE ALL ON public.olap_dim_status FROM PUBLIC, anon;
REVOKE ALL ON public.olap_dim_geography FROM PUBLIC, anon;
REVOKE ALL ON public.olap_fact_sales FROM PUBLIC, anon;

GRANT SELECT ON public.olap_dim_time TO authenticated;
GRANT SELECT ON public.olap_dim_product TO authenticated;
GRANT SELECT ON public.olap_dim_channel TO authenticated;
GRANT SELECT ON public.olap_dim_payment TO authenticated;
GRANT SELECT ON public.olap_dim_status TO authenticated;
GRANT SELECT ON public.olap_dim_geography TO authenticated;
GRANT SELECT ON public.olap_fact_sales TO authenticated;

REVOKE ALL ON FUNCTION public.olap_cube_meta(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.olap_cube_meta(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.olap_cube_query(uuid, text, text, text, jsonb, text, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.olap_cube_query(uuid, text, text, text, jsonb, text, int, int) TO authenticated;


-- =====================================================================
-- ROLLBACK SQL (Run manually only if reverting OLAP integration)
-- =====================================================================
-- DROP FUNCTION IF EXISTS public.olap_cube_query(uuid, text, text, text, jsonb, text, int, int);
-- DROP FUNCTION IF EXISTS public.olap_cube_meta(uuid);
-- DROP VIEW IF EXISTS public.olap_fact_sales;
-- DROP VIEW IF EXISTS public.olap_dim_geography;
-- DROP VIEW IF EXISTS public.olap_dim_status;
-- DROP VIEW IF EXISTS public.olap_dim_payment;
-- DROP VIEW IF EXISTS public.olap_dim_channel;
-- DROP VIEW IF EXISTS public.olap_dim_product;
-- DROP VIEW IF EXISTS public.olap_dim_time;
-- DROP INDEX IF EXISTS public.olap_tx_items_tx_var_idx;
-- DROP INDEX IF EXISTS public.olap_refunds_tx_status_idx;
-- DROP INDEX IF EXISTS public.olap_tx_org_status_date_idx;

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Filter,
  Layers,
  RefreshCw,
  RotateCcw,
  Scissors,
  X,
  ArrowUp,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import olapConfig from "../olap/olap.config.json"
// @ts-expect-error db.js is plain JS without a .d.ts declaration file
import * as db from "./services/db"

type OlapFilters = Record<string, string[]>

interface OlapMeta {
  min_date: string | null
  max_date: string | null
  total_rows: number
  years: string[]
  dimensions: Record<string, { key: string; label: string }[]>
}

interface OlapResult {
  kpi: {
    total_orders: number
    completed_orders: number
    pending_orders: number
    processing_orders: number
    cancelled_orders: number
    refunded_orders: number
    gross_revenue: number
    approved_refunds: number
    net_revenue: number
    units_sold: number
    discount_total: number
    shipping_total: number
  }
  grand_total: number
  total_rows: number
  columns: { key: string; label: string; total: number }[]
  rows: {
    key: string
    label: string
    total: number
    cells: Record<string, number>
  }[]
  trend: {
    key: string
    label: string
    value: number
    orders: number
    net_revenue: number
    gross_revenue: number
  }[]
  breakdown: {
    key: string
    label: string
    value: number
    orders: number
  }[]
}

interface CrossFilterChip {
  id: string
  dim: string
  dimLabel: string
  key: string
  label: string
}

interface Props {
  organizationId?: string
  user?: unknown
  money: (n: number) => string
  onExportCsv: (rows: Record<string, unknown>[], filename: string) => void
}

const HIERARCHY_NEXT: Record<string, string> = {
  time_year: "time_quarter",
  time_quarter: "time_month",
  time_month: "time_day",
  category: "brand",
  brand: "product",
  province: "city",
}

const HIERARCHY_PREV: Record<string, string> = {
  time_quarter: "time_year",
  time_month: "time_quarter",
  time_day: "time_month",
  brand: "category",
  product: "brand",
  city: "province",
}

const CHART_COLORS = ["#D9822B", "#9E2F54", "#8FA05A", "#C89B3C", "#38BDF8", "#A78BFA"]

export default function OlapCubeExplorer({
  organizationId,
  user,
  money,
  onExportCsv,
}: Props) {
  const [meta, setMeta] = useState<OlapMeta | null>(null)
  const [result, setResult] = useState<OlapResult | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string>("")

  // Pivot state
  const [rowDim, setRowDim] = useState<string>("time_year")
  const [colDim, setColDim] = useState<string>("channel")
  const [measure, setMeasure] = useState<string>("net_revenue")
  const [timeLevel, setTimeLevel] = useState<string>("time_year")
  const [page, setPage] = useState<number>(1)
  const pageSize = 15

  // Slice state (fix ONE value of ONE dimension)
  const [sliceDim, setSliceDim] = useState<string>("channel")
  const [sliceValue, setSliceValue] = useState<string>("")

  // Dice state (multi-select across dimensions)
  const [diceFilters, setDiceFilters] = useState<OlapFilters>({})
  const [diceOpen, setDiceOpen] = useState<boolean>(false)

  // Hierarchy drill state + breadcrumbs
  const [timeDrill, setTimeDrill] = useState<{ year?: string; quarter?: string; month?: string }>({})
  const [defaultYearApplied, setDefaultYearApplied] = useState<boolean>(false)
  const [productDrill, setProductDrill] = useState<{ level: "category" | "brand" | "product"; category?: string; brand?: string }>({ level: "category" })
  const [geoDrill, setGeoDrill] = useState<{ level: "province" | "city"; province?: string }>({ level: "province" })

  // Cross-filtering chips (from clicking bars, points, cells)
  const [crossFilters, setCrossFilters] = useState<CrossFilterChip[]>([])

  const dimLabelMap = useMemo(() => {
    const m: Record<string, string> = {}
    olapConfig.dimensions.forEach((d) => {
      m[d.id] = d.label
    })
    return m
  }, [])

  const measureDef = useMemo(
    () => olapConfig.measures.find((m) => m.id === measure) || olapConfig.measures[0],
    [measure],
  )

  const formatMeasure = useCallback(
    (val: number | string | undefined) => {
      const n = Number(val || 0)
      if (measureDef?.format === "integer") return Math.round(n).toLocaleString()
      return money(n)
    },
    [measureDef, money],
  )

  // Combine Slice + Dice + Drill + Cross-Filters into single SQL filter object
  const combinedFilters = useMemo<OlapFilters>(() => {
    const out: OlapFilters = {}
    const addVals = (dim: string, vals: string[]) => {
      if (!vals.length) return
      if (!out[dim]) {
        out[dim] = [...vals]
      } else {
        // Intersect if multiple sources constrain the same dimension
        const set = new Set(vals)
        const inter = out[dim].filter((v) => set.has(v))
        out[dim] = inter.length ? inter : ["__NO_MATCH__"]
      }
    }

    if (sliceDim && sliceValue) {
      addVals(sliceDim, [sliceValue])
    }
    Object.entries(diceFilters).forEach(([dim, vals]) => {
      if (vals && vals.length) addVals(dim, vals)
    })
    if (timeDrill.year) addVals("time_year", [timeDrill.year])
    if (timeDrill.quarter) addVals("time_quarter", [timeDrill.quarter])
    if (timeDrill.month) addVals("time_month", [timeDrill.month])

    if (productDrill.category) addVals("category", [productDrill.category])
    if (productDrill.brand) addVals("brand", [productDrill.brand])

    if (geoDrill.province) addVals("province", [geoDrill.province])

    // Group crossFilters by dim
    const cfByDim: Record<string, string[]> = {}
    crossFilters.forEach((cf) => {
      if (!cfByDim[cf.dim]) cfByDim[cf.dim] = []
      cfByDim[cf.dim].push(cf.key)
    })
    Object.entries(cfByDim).forEach(([dim, vals]) => addVals(dim, vals))

    return out
  }, [sliceDim, sliceValue, diceFilters, timeDrill, productDrill, geoDrill, crossFilters])

  const loadMeta = useCallback(async () => {
    if (!organizationId) return
    try {
      const m = (await db.fetchOlapCubeMeta(organizationId)) as OlapMeta
      setMeta(m)
      if (!defaultYearApplied && m?.years?.length) {
        const latestYear = m.years[m.years.length - 1]
        setTimeDrill({ year: latestYear })
        setDefaultYearApplied(true)
      }
    } catch (err: unknown) {
      console.error("[OLAP] meta error:", err)
    }
  }, [organizationId, defaultYearApplied])

  const runQuery = useCallback(async () => {
    if (!organizationId) return
    setLoading(true)
    setError("")
    try {
      const res = await db.queryOlapCube({
        orgId: organizationId,
        rowDim,
        colDim,
        measure,
        filters: combinedFilters,
        timeLevel,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      })
      setResult(res as OlapResult)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to query OLAP cube."
      setError(msg)
    } finally {
      setLoading(false)
    }
  }, [organizationId, rowDim, colDim, measure, combinedFilters, timeLevel, page])

  useEffect(() => {
    loadMeta()
  }, [loadMeta])

  useEffect(() => {
    runQuery()
  }, [runQuery])

  const handleSwapAxes = () => {
    setRowDim(colDim)
    setColDim(rowDim)
    setPage(1)
  }

  const handleResetCube = () => {
    setRowDim("time_year")
    setColDim("channel")
    setMeasure("net_revenue")
    setTimeLevel("time_year")
    setSliceDim("channel")
    setSliceValue("")
    setDiceFilters({})
    const latestYear = meta?.years?.length ? meta.years[meta.years.length - 1] : undefined
    setTimeDrill(latestYear ? { year: latestYear } : {})
    setProductDrill({ level: "category" })
    setGeoDrill({ level: "province" })
    setCrossFilters([])
    setPage(1)
  }

  const toggleDiceValue = (dim: string, val: string) => {
    setDiceFilters((prev) => {
      const cur = prev[dim] || []
      const next = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val]
      const copy = { ...prev }
      if (next.length) copy[dim] = next
      else delete copy[dim]
      return copy
    })
    setPage(1)
  }

  const selectAllDice = (dim: string, vals: string[]) => {
    setDiceFilters((prev) => ({ ...prev, [dim]: vals }))
    setPage(1)
  }

  const clearDiceDim = (dim: string) => {
    setDiceFilters((prev) => {
      const copy = { ...prev }
      delete copy[dim]
      return copy
    })
    setPage(1)
  }

  const diceCount = useMemo(
    () => Object.values(diceFilters).reduce((acc, arr) => acc + arr.length, 0),
    [diceFilters],
  )

  const toggleCrossFilter = (dim: string, key: string, label: string) => {
    setCrossFilters((prev) => {
      const id = `${dim}:${key}`
      if (prev.some((c) => c.id === id)) {
        return prev.filter((c) => c.id !== id)
      }
      return [...prev, { id, dim, dimLabel: dimLabelMap[dim] || dim, key, label }]
    })
    setPage(1)
  }

  // Drill-down handler for any dimension click (charts, rows, cols, heatmap)
  const handleDrillDown = (dim: string, key: string, label: string, alsoCrossFilter = true) => {
    if (dim === "time_year") {
      setTimeDrill({ year: key })
      setTimeLevel("time_quarter")
      if (rowDim === "time_year") setRowDim("time_quarter")
      if (colDim === "time_year") setColDim("time_quarter")
    } else if (dim === "time_quarter") {
      setTimeDrill((prev) => ({ ...prev, year: key.slice(0, 4), quarter: key }))
      setTimeLevel("time_month")
      if (rowDim === "time_quarter") setRowDim("time_month")
      if (colDim === "time_quarter") setColDim("time_month")
    } else if (dim === "time_month") {
      setTimeDrill((prev) => ({ ...prev, year: key.slice(0, 4), month: key }))
      setTimeLevel("time_day")
      if (rowDim === "time_month") setRowDim("time_day")
      if (colDim === "time_month") setColDim("time_day")
    } else if (dim === "category") {
      setProductDrill({ level: "brand", category: key })
      if (rowDim === "category") setRowDim("brand")
      if (colDim === "category") setColDim("brand")
    } else if (dim === "brand") {
      setProductDrill((prev) => ({ ...prev, level: "product", brand: key }))
      if (rowDim === "brand") setRowDim("product")
      if (colDim === "brand") setColDim("product")
    } else if (dim === "province") {
      setGeoDrill({ level: "city", province: key })
      if (rowDim === "province") setRowDim("city")
      if (colDim === "province") setColDim("city")
    } else if (alsoCrossFilter) {
      toggleCrossFilter(dim, key, label)
      return
    }

    if (alsoCrossFilter && HIERARCHY_NEXT[dim]) {
      // Keep cross-filter chip for traceability if non-hierarchical, or let drill breadcrumb show it
      setPage(1)
    }
  }

  // Roll-up handlers
  const rollUpTime = () => {
    if (timeDrill.month || timeLevel === "time_day") {
      setTimeDrill((prev) => ({ year: prev.year, quarter: prev.quarter }))
      setTimeLevel("time_month")
      if (rowDim === "time_day") setRowDim("time_month")
      if (colDim === "time_day") setColDim("time_month")
    } else if (timeDrill.quarter || timeLevel === "time_month") {
      setTimeDrill((prev) => ({ year: prev.year }))
      setTimeLevel("time_quarter")
      if (rowDim === "time_month") setRowDim("time_quarter")
      if (colDim === "time_month") setColDim("time_quarter")
    } else if (timeDrill.year || timeLevel === "time_quarter") {
      setTimeDrill({})
      setTimeLevel("time_year")
      if (rowDim === "time_quarter") setRowDim("time_year")
      if (colDim === "time_quarter") setColDim("time_year")
    }
    setPage(1)
  }

  const rollUpProduct = () => {
    if (productDrill.brand || rowDim === "product" || colDim === "product") {
      setProductDrill((prev) => ({ level: "brand", category: prev.category }))
      if (rowDim === "product") setRowDim("brand")
      if (colDim === "product") setColDim("brand")
    } else if (productDrill.category || rowDim === "brand" || colDim === "brand") {
      setProductDrill({ level: "category" })
      if (rowDim === "brand") setRowDim("category")
      if (colDim === "brand") setColDim("category")
    }
    setPage(1)
  }

  const rollUpGeo = () => {
    if (geoDrill.province || rowDim === "city" || colDim === "city") {
      setGeoDrill({ level: "province" })
      if (rowDim === "city") setRowDim("province")
      if (colDim === "city") setColDim("province")
    }
    setPage(1)
  }

  // Compute max cell & top 3 cells for heatmap & cell shading
  const { maxCellVal, top3Keys } = useMemo(() => {
    const entries: { id: string; val: number }[] = []
    let maxV = 0
    ;(result?.rows || []).forEach((r) => {
      ;(result?.columns || []).forEach((c) => {
        const v = Number(r.cells?.[c.key] || 0)
        if (v > maxV) maxV = v
        if (v > 0) entries.push({ id: `${r.key}__${c.key}`, val: v })
      })
    })
    entries.sort((a, b) => b.val - a.val)
    return {
      maxCellVal: maxV || 1,
      top3Keys: new Set(entries.slice(0, 3).map((e) => e.id)),
    }
  }, [result])

  const totalPages = Math.max(1, Math.ceil((result?.total_rows || 0) / pageSize))

  const sliceOptions = useMemo(() => {
    if (!meta) return []
    if (sliceDim === "time_year") return (meta.years || []).map((y) => ({ key: y, label: y }))
    return meta.dimensions?.[sliceDim] || []
  }, [meta, sliceDim])

  const diceDimensions = useMemo(() => {
    if (!meta) return []
    return [
      { id: "time_year", label: "Year", options: (meta.years || []).map((y) => ({ key: y, label: y })) },
      { id: "channel", label: "Channel", options: meta.dimensions?.channel || [] },
      { id: "payment_method", label: "Payment Method", options: meta.dimensions?.payment_method || [] },
      { id: "status", label: "Order Status", options: meta.dimensions?.status || [] },
      { id: "category", label: "Category", options: meta.dimensions?.category || [] },
      { id: "brand", label: "Brand", options: meta.dimensions?.brand || [] },
      { id: "gender", label: "Gender", options: meta.dimensions?.gender || [] },
      { id: "province", label: "Province", options: meta.dimensions?.province || [] },
    ]
  }, [meta])

  const handleExport = async () => {
    if (!result?.rows?.length) return
    const csvRows = result.rows.map((r) => {
      const obj: Record<string, unknown> = {
        [dimLabelMap[rowDim] || rowDim]: r.label,
      }
      result.columns.forEach((c) => {
        const v = Number(r.cells?.[c.key] || 0)
        obj[c.label] = measureDef?.format === "integer" ? v : v.toFixed(2)
      })
      obj["Grand Total"] =
        measureDef?.format === "integer" ? r.total : Number(r.total || 0).toFixed(2)
      obj["Share %"] =
        result.grand_total > 0
          ? `${((Number(r.total || 0) / Number(result.grand_total)) * 100).toFixed(1)}%`
          : "0.0%"
      return obj
    })
    onExportCsv(csvRows, `jacoh-olap-${rowDim}-x-${colDim}-${measure}`)
    try {
      await db.log(
        user,
        `Exported OLAP Cube (${rowDim} x ${colDim}, ${measure})`,
        "Reports",
      )
    } catch (_) {}
  }

  const kpi = result?.kpi
  const isEmptyCube = !loading && !error && result && kpi?.total_orders === 0

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg font-extrabold tracking-wide text-white m-0">
            OLAP Cube Explorer
          </h2>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-[#641B33] text-white border border-[#9E2F54]">
            <Database size={12} /> Database ROLAP
          </span>
          {meta?.min_date && meta?.max_date && (
            <span className="text-xs text-zinc-400">
              Range: <strong className="text-zinc-200">{meta.min_date}</strong> to{" "}
              <strong className="text-zinc-200">{meta.max_date}</strong> ({meta.total_rows?.toLocaleString()} facts)
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="btn small"
            onClick={() => {
              loadMeta()
              runQuery()
            }}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          <button className="btn small" onClick={handleResetCube}>
            <RotateCcw size={13} /> Reset Cube
          </button>
          <button
            className="btn small"
            onClick={handleExport}
            disabled={!result?.rows?.length}
          >
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      {/* Controls: Pivot, Slice, Dice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* PIVOT */}
        <div className="card p-4 lg:col-span-6 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9822B] flex items-center gap-1.5">
              <Layers size={13} /> Pivot
            </span>
            <button
              className="btn small"
              onClick={handleSwapAxes}
              title="Swap Rows and Columns"
            >
              <ArrowLeftRight size={13} /> Swap Axes
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="field text-xs">
              <span>Rows</span>
              <select
                value={rowDim}
                onChange={(e) => {
                  const v = e.target.value
                  setRowDim(v)
                  if (v.startsWith("time_")) setTimeLevel(v)
                  setPage(1)
                }}
              >
                {olapConfig.dimensions.map((d) => (
                  <option key={d.id} value={d.id}>{d.label}</option>
                ))}
              </select>
            </label>
            <label className="field text-xs">
              <span>Columns</span>
              <select
                value={colDim}
                onChange={(e) => {
                  const v = e.target.value
                  setColDim(v)
                  if (v.startsWith("time_")) setTimeLevel(v)
                  setPage(1)
                }}
              >
                {olapConfig.dimensions.map((d) => (
                  <option key={d.id} value={d.id}>{d.label}</option>
                ))}
              </select>
            </label>
            <label className="field text-xs">
              <span>Measure</span>
              <select
                value={measure}
                onChange={(e) => {
                  setMeasure(e.target.value)
                  setPage(1)
                }}
              >
                {olapConfig.measures.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* SLICE */}
        <div className="card p-4 lg:col-span-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9822B] flex items-center gap-1.5">
              <Scissors size={13} /> Slice
            </span>
            {sliceValue && (
              <button
                className="text-[11px] text-zinc-400 hover:text-white"
                onClick={() => {
                  setSliceValue("")
                  setPage(1)
                }}
              >
                Clear
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="field text-xs">
              <span>Dimension</span>
              <select
                value={sliceDim}
                onChange={(e) => {
                  setSliceDim(e.target.value)
                  setSliceValue("")
                  setPage(1)
                }}
              >
                {olapConfig.dimensions
                  .filter((d) => !["time_quarter", "time_month", "time_day"].includes(d.id))
                  .map((d) => (
                    <option key={d.id} value={d.id}>{d.label}</option>
                  ))}
              </select>
            </label>
            <label className="field text-xs">
              <span>Value (1)</span>
              <select
                value={sliceValue}
                onChange={(e) => {
                  setSliceValue(e.target.value)
                  setPage(1)
                }}
              >
                <option value="">All</option>
                {sliceOptions.map((o) => (
                  <option key={o.key} value={o.key}>{o.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* DICE TRIGGER */}
        <div className="card p-4 lg:col-span-3 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9822B] flex items-center gap-1.5">
              <Filter size={13} /> Dice
            </span>
            <span className="badge">{diceCount} active</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              className={`btn small flex-1 ${diceOpen ? "primary" : ""}`}
              onClick={() => setDiceOpen((v) => !v)}
            >
              {diceOpen ? "Hide Multi-Filters" : "Multi-Select Filters"}
            </button>
            {diceCount > 0 && (
              <button
                className="btn small"
                onClick={() => {
                  setDiceFilters({})
                  setPage(1)
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* DICE MULTI-SELECT PANEL */}
      {diceOpen && (
        <div className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-200">
              Dice — Multi-Select Dimensions
            </span>
            {diceCount > 0 && (
              <button
                className="text-xs text-[#D9822B] hover:underline"
                onClick={() => {
                  setDiceFilters({})
                  setPage(1)
                }}
              >
                Clear all dice filters ({diceCount})
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {diceDimensions.map((dim) => {
              const selected = diceFilters[dim.id] || []
              return (
                <div
                  key={dim.id}
                  className="border border-[#2A2A2F] rounded-lg p-2.5 bg-[#0F0F11] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <strong className="text-zinc-200">
                      {dim.label} {selected.length > 0 && `(${selected.length})`}
                    </strong>
                    <div className="flex gap-2 text-[11px]">
                      <button
                        className="text-[#D9822B] hover:underline"
                        onClick={() =>
                          selectAllDice(
                            dim.id,
                            dim.options.map((o) => o.key),
                          )
                        }
                      >
                        Select all
                      </button>
                      <button
                        className="text-zinc-400 hover:text-white"
                        onClick={() => clearDiceDim(dim.id)}
                      >
                        Clear filters
                      </button>
                    </div>
                  </div>
                  <div className="max-h-28 overflow-auto space-y-1 pr-1">
                    {dim.options.map((opt) => (
                      <label
                        key={opt.key}
                        className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer hover:text-white"
                      >
                        <input
                          type="checkbox"
                          checked={selected.includes(opt.key)}
                          onChange={() => toggleDiceValue(dim.id, opt.key)}
                        />
                        <span className="truncate">{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* DRILL-DOWN & ROLL-UP BREADCRUMBS */}
      <div className="card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9822B]">
              Drill-down / Roll-up:
            </span>
            <span className="text-zinc-300">
              Time: <strong>All Years</strong>
              {timeDrill.year && ` > ${timeDrill.year}`}
              {timeDrill.quarter && ` > ${timeDrill.quarter}`}
              {timeDrill.month && ` > ${timeDrill.month}`}
              {!timeDrill.year && ` (${dimLabelMap[timeLevel] || timeLevel})`}
            </span>
            {(timeDrill.year || timeLevel !== "time_year") && (
              <button className="btn small" onClick={rollUpTime}>
                <ArrowUp size={12} /> Roll-up Time
              </button>
            )}
            {timeLevel === "time_year" && (
              <button
                className="btn small"
                onClick={() => {
                  setTimeLevel("time_quarter")
                  if (rowDim === "time_year") setRowDim("time_quarter")
                  if (colDim === "time_year") setColDim("time_quarter")
                  setPage(1)
                }}
              >
                Drill-down Quarter
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-300">
              Product: <strong>All Categories</strong>
              {productDrill.category && ` > ${productDrill.category}`}
              {productDrill.brand && ` > ${productDrill.brand}`}
            </span>
            {(productDrill.category || productDrill.brand || rowDim === "brand" || rowDim === "product" || colDim === "brand" || colDim === "product") && (
              <button className="btn small" onClick={rollUpProduct}>
                <ArrowUp size={12} /> Roll-up Product
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-300">
              Geography: <strong>All Provinces</strong>
              {geoDrill.province && ` > ${geoDrill.province}`}
            </span>
            {(geoDrill.province || rowDim === "city" || colDim === "city") && (
              <button className="btn small" onClick={rollUpGeo}>
                <ArrowUp size={12} /> Roll-up Geo
              </button>
            )}
          </div>
        </div>
      </div>

      {/* CROSS-FILTER CHIPS */}
      {crossFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-400 font-semibold">Cross-Filters:</span>
          {crossFilters.map((cf) => (
            <button
              key={cf.id}
              className="chip hover:border-[#D9822B]"
              onClick={() => toggleCrossFilter(cf.dim, cf.key, cf.label)}
              title="Click to remove filter"
            >
              <span>
                {cf.dimLabel}: <strong>{cf.label}</strong>
              </span>
              <X size={12} className="text-[#D9822B]" />
            </button>
          ))}
          <button
            className="text-xs text-[#D9822B] hover:underline ml-1"
            onClick={() => {
              setCrossFilters([])
              setPage(1)
            }}
          >
            Clear cross-filters
          </button>
        </div>
      )}

      {/* ERROR STATE */}
      {error && (
        <div className="card p-4 border-red-500/40 flex items-center justify-between gap-3">
          <span className="text-sm text-red-300">{error}</span>
          <button className="btn small" onClick={runQuery}>Retry</button>
        </div>
      )}

      {/* LOADING STATE (when no result yet) */}
      {loading && !result && (
        <div className="card p-10 text-center text-zinc-400 text-sm">
          Querying PostgreSQL ROLAP cube...
        </div>
      )}

      {/* KPI CARDS */}
      {kpi && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="card metric">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">TOTAL ORDERS</div>
            <div
              className="font-bold text-white mt-1 tabular-nums break-words"
              style={{ fontSize: "clamp(1.2rem, 1.9vw, 1.55rem)" }}
            >
              {kpi.total_orders.toLocaleString()}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
              {kpi.completed_orders} Completed · {kpi.refunded_orders} Refunded
            </div>
          </div>
          <div className="card metric">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">GROSS REVENUE</div>
            <div
              className="font-bold text-white mt-1 tabular-nums break-words"
              style={{ fontSize: "clamp(1.2rem, 1.9vw, 1.55rem)" }}
            >
              {money(kpi.gross_revenue)}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
              Completed + Refunded
            </div>
          </div>
          <div className="card metric">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">APPROVED REFUNDS</div>
            <div
              className="font-bold text-white mt-1 tabular-nums break-words"
              style={{ fontSize: "clamp(1.2rem, 1.9vw, 1.55rem)" }}
            >
              {money(kpi.approved_refunds)}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
              Deducted from Gross
            </div>
          </div>
          <div className="card metric">
            <div className="text-[11px] uppercase tracking-wider text-[#D9822B]">NET REVENUE</div>
            <div
              className="font-bold text-white mt-1 tabular-nums break-words"
              style={{ fontSize: "clamp(1.2rem, 1.9vw, 1.55rem)" }}
            >
              {money(kpi.net_revenue)}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
              Gross minus Approved Refunds
              {measure === "net_revenue" && result && Math.abs(Number(kpi.net_revenue) - Number(result.grand_total)) >= 0.01 && (
                <span className="text-red-400 ml-1">(Mismatch with Pivot)</span>
              )}
            </div>
          </div>
          <div className="card metric">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">UNITS SOLD</div>
            <div
              className="font-bold text-white mt-1 tabular-nums break-words"
              style={{ fontSize: "clamp(1.2rem, 1.9vw, 1.55rem)" }}
            >
              {kpi.units_sold.toLocaleString()}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
              Discounts: {money(kpi.discount_total)}
            </div>
          </div>
        </div>
      )}

      {/* EMPTY STATE */}
      {isEmptyCube && (
        <div className="card p-10 text-center space-y-3">
          <p className="text-base font-semibold text-zinc-200">No facts in this sub-cube</p>
          <p className="text-xs text-zinc-400">
            Adjust your Slice, Dice, or Cross-filters to explore matching transactions.
          </p>
          <button className="btn small primary" onClick={handleResetCube}>
            Reset Cube
          </button>
        </div>
      )}

      {/* CHARTS: TREND + BREAKDOWN */}
      {result && !isEmptyCube && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Trend Over Time */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                  {dimLabelMap[timeLevel] || "Time"} Trend ({measureDef?.label})
                </h3>
                <p className="text-[11px] text-zinc-400 m-0">
                  Click any bar or point to drill down{HIERARCHY_NEXT[timeLevel] ? "" : " / cross-filter"}
                </p>
              </div>
              <div className="flex gap-1">
                {["time_year", "time_quarter", "time_month", "time_day"].map((lvl) => (
                  <button
                    key={lvl}
                    className={`px-2 py-1 rounded text-[11px] font-bold border ${
                      timeLevel === lvl
                        ? "bg-[#641B33] border-[#9E2F54] text-white"
                        : "bg-[#1A1A1D] border-[#2A2A2F] text-zinc-400 hover:text-white"
                    }`}
                    onClick={() => {
                      setTimeLevel(lvl)
                      if (rowDim.startsWith("time_")) setRowDim(lvl)
                      if (colDim.startsWith("time_")) setColDim(lvl)
                      setPage(1)
                    }}
                  >
                    {dimLabelMap[lvl]}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={result.trend}
                  margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
                >
                  <CartesianGrid stroke="#2A2A2F" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#A1A1AA"
                    tick={{ fill: "#D4D4D8", fontSize: 11 }}
                    interval="preserveStartEnd"
                    minTickGap={22}
                  />
                  <YAxis
                    stroke="#A1A1AA"
                    tick={{ fill: "#D4D4D8", fontSize: 11 }}
                    width={64}
                    tickFormatter={(v) =>
                      measureDef?.format === "integer"
                        ? Number(v).toLocaleString()
                        : `₱${Number(v) >= 1000000 ? `${(Number(v) / 1000000).toFixed(1)}M` : Number(v) >= 1000 ? `${Math.round(Number(v) / 1000)}k` : v}`
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#121214",
                      border: "1px solid #641B33",
                      borderRadius: 8,
                      color: "#fff",
                      fontSize: 12,
                    }}
                    formatter={(value: unknown) => [formatMeasure(Number(value)), measureDef?.label]}
                  />
                  <Bar
                    dataKey="value"
                    fill="#9E2F54"
                    radius={[4, 4, 0, 0]}
                    cursor="pointer"
                    onClick={(entry: unknown) => {
                      const item = entry as { payload?: { key?: string; label?: string }; key?: string; label?: string }
                      const k = item?.payload?.key || item?.key
                      const lbl = item?.payload?.label || item?.label || k
                      if (k) handleDrillDown(timeLevel, k, String(lbl), true)
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="#D9822B"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "#D9822B" }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Dimension Breakdown */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                  Breakdown by {dimLabelMap[colDim] || colDim} ({measureDef?.label})
                </h3>
                <p className="text-[11px] text-zinc-400 m-0">
                  Click any bar to cross-filter{HIERARCHY_NEXT[colDim] ? " & drill down" : ""}
                </p>
              </div>
            </div>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={result.breakdown.slice(0, 10)}
                  margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
                >
                  <CartesianGrid stroke="#2A2A2F" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#A1A1AA"
                    tick={{ fill: "#D4D4D8", fontSize: 11 }}
                    interval={0}
                    tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 12)}…` : v)}
                  />
                  <YAxis
                    stroke="#A1A1AA"
                    tick={{ fill: "#D4D4D8", fontSize: 11 }}
                    width={64}
                    tickFormatter={(v) =>
                      measureDef?.format === "integer"
                        ? Number(v).toLocaleString()
                        : `₱${Number(v) >= 1000000 ? `${(Number(v) / 1000000).toFixed(1)}M` : Number(v) >= 1000 ? `${Math.round(Number(v) / 1000)}k` : v}`
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#121214",
                      border: "1px solid #641B33",
                      borderRadius: 8,
                      color: "#fff",
                      fontSize: 12,
                    }}
                    formatter={(value: unknown) => [formatMeasure(Number(value)), measureDef?.label]}
                  />
                  <Bar
                    dataKey="value"
                    radius={[4, 4, 0, 0]}
                    cursor="pointer"
                    onClick={(entry: unknown) => {
                      const item = entry as { payload?: { key?: string; label?: string }; key?: string; label?: string }
                      const k = item?.payload?.key || item?.key
                      const lbl = item?.payload?.label || item?.label || k
                      if (k) handleDrillDown(colDim, k, String(lbl), true)
                    }}
                  >
                    {result.breakdown.slice(0, 10).map((entry, idx) => (
                      <Cell
                        key={entry.key}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* PIVOT MATRIX & 2D HEATMAP */}
      {result && !isEmptyCube && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#2A2A2F]">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200 m-0">
                Pivot Matrix &amp; Heatmap — {dimLabelMap[rowDim]} × {dimLabelMap[colDim]}
              </h3>
              <span className="text-[11px] text-zinc-400">
                Top 3 cells highlighted in gold · Click any row, column, or cell to cross-filter / drill down
              </span>
            </div>
            <div className="text-xs text-zinc-400">
              Showing {result.total_rows ? (page - 1) * pageSize + 1 : 0}–
              {Math.min(page * pageSize, result.total_rows)} of {result.total_rows} rows
            </div>
          </div>

          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>{dimLabelMap[rowDim] || rowDim}</th>
                  {result.columns.map((c) => (
                    <th
                      key={c.key}
                      className="text-right cursor-pointer hover:text-[#D9822B]"
                      onClick={() => handleDrillDown(colDim, c.key, c.label, true)}
                      title={`Click to filter/drill by ${c.label}`}
                    >
                      {c.label}
                    </th>
                  ))}
                  <th className="text-right">Grand Total</th>
                  <th className="text-right">Share %</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => {
                  const share =
                    result.grand_total > 0
                      ? ((Number(r.total || 0) / Number(result.grand_total)) * 100).toFixed(1)
                      : "0.0"
                  return (
                    <tr key={r.key}>
                      <td
                        className="font-semibold text-white cursor-pointer hover:text-[#D9822B]"
                        onClick={() => handleDrillDown(rowDim, r.key, r.label, true)}
                        title={`Click to filter/drill ${r.label}`}
                      >
                        {r.label}
                      </td>
                      {result.columns.map((c) => {
                        const val = Number(r.cells?.[c.key] || 0)
                        const isTop3 = top3Keys.has(`${r.key}__${c.key}`)
                        const intensity = val > 0 ? Math.min(0.45, 0.08 + (val / maxCellVal) * 0.37) : 0
                        return (
                          <td
                            key={c.key}
                            className="text-right tabular-nums cursor-pointer"
                            style={{
                              backgroundColor:
                                val > 0 ? `rgba(158, 47, 84, ${intensity.toFixed(2)})` : undefined,
                              outline: isTop3 ? "1px solid #D9822B" : undefined,
                              outlineOffset: isTop3 ? "-1px" : undefined,
                            }}
                            onClick={() => {
                              toggleCrossFilter(rowDim, r.key, r.label)
                              toggleCrossFilter(colDim, c.key, c.label)
                            }}
                            title={
                              val > 0
                                ? `${r.label} × ${c.label}: ${formatMeasure(val)}${isTop3 ? " (Top 3)" : ""}`
                                : "No facts"
                            }
                          >
                            {val > 0 ? (
                              <span className={isTop3 ? "text-[#FCD34D] font-bold" : "text-zinc-100"}>
                                {formatMeasure(val)}
                              </span>
                            ) : (
                              <span className="text-zinc-500">-</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="text-right font-bold text-white tabular-nums">
                        {formatMeasure(r.total)}
                      </td>
                      <td className="text-right text-zinc-300 tabular-nums">{share}%</td>
                    </tr>
                  )
                })}
                {/* Grand Total Row */}
                <tr className="bg-[#1A1A1D] font-bold">
                  <td className="text-[#D9822B] uppercase text-xs">Grand Total</td>
                  {result.columns.map((c) => (
                    <td key={c.key} className="text-right text-white tabular-nums">
                      {Number(c.total || 0) > 0 ? formatMeasure(c.total) : "-"}
                    </td>
                  ))}
                  <td className="text-right text-[#D9822B] tabular-nums">
                    {formatMeasure(result.grand_total)}
                  </td>
                  <td className="text-right text-white tabular-nums">100.0%</td>
                </tr>
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#2A2A2F]">
              <button
                className="btn small"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={13} /> Prev
              </button>
              <span className="text-xs text-zinc-300">
                Page {page} of {totalPages}
              </span>
              <button
                className="btn small"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

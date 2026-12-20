// @ts-nocheck
import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import LandingPage, { AuthPopup } from "./LandingPage"
import OlapCubeExplorer from "./OlapCubeExplorer"
import { supabase } from "./lib/supabase.js"
import { getNewArrivalIds } from "./newArrivals"
import { cardThumb } from "./cardThumbs"
import psgcData from "./data/psgc.json"
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom"
import {
  LayoutDashboard,
  Building2,
  Package,
  Users,
  ShoppingBag,
  Boxes,
  ChartNoAxesCombined,
  UserCog,
  MessageSquare,
  ScrollText,
  CircleUserRound,
  LogOut,
  Bell,
  Search,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  Menu,
  X,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  Download,
  Printer,
  Filter,
  ShoppingCart,
  Heart,
  Check,
  Minus,
  ArrowRight,
  Truck,
  MapPin,
  CreditCard,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Send,
  Upload,
  Camera,
  ShieldCheck,
  Clock,
  TrendingUp,
  AlertTriangle,
  Receipt,
  ChevronDown,
  Tag,
  Sparkles,
  Percent,
  BellOff,
  CheckCircle2,
} from "lucide-react"
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts"
import * as db from "./services/db.js"
import { sections, can } from "./permissions.js"
const tables = [
  "organization",
  "staff",
  "customers",
  "categories",
  "brands",
  "suppliers",
  "products",
  "productVariants",
  "stockMovements",
  "transactions",
  "transactionItems",
  "orderStatusHistory",
  "reviews",
  "inquiries",
  "activityLogs",
  "companySyncLog",
  "stockOrders",
  "stockOrderItems",
  "stockOrderHistory",
  "stockReceived",
]
const money = (n) =>
  "₱" +
  Number(n || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
const productPrice = (product) => Number(product?.price) || 0
const customerName = (customer) =>
  customer
    ? [customer.firstName, customer.lastName].filter(Boolean).join(" ") ||
      customer.name ||
      "Customer"
    : ""
const customerFirstName = (customer) =>
  customer?.firstName || customerName(customer).split(" ")[0]
const date = (d) =>
  new Date(d).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
const datetime = (d) =>
  new Date(d).toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
const nice = (s) =>
  s.replace(/-/g, " ").replace(/\b\w/g, (x) => x.toUpperCase())
const roleLabel = (role) =>
  role === "owner" ? "Owner" : role === "staff" ? "Staff" : nice(role)
const numberRange = (start, end) =>
  Array.from({ length: end - start + 1 }, (_, index) => start + index)
const EU_SIZES = {
  Men: numberRange(39, 47),
  Women: numberRange(35, 42),
  Unisex: numberRange(36, 46),
  Kids: numberRange(28, 35),
}
const KIDS_SIZE_GROUPS = [
  {
    name: "Infant",
    age: "0-1 year",
    shortAge: "0-1 yr",
    sizes: numberRange(16, 19),
  },
  {
    name: "Toddler",
    age: "1-3 years",
    shortAge: "1-3 yrs",
    sizes: numberRange(20, 25),
  },
  {
    name: "Little Kid",
    age: "4-7 years",
    shortAge: "4-7 yrs",
    sizes: numberRange(26, 32),
  },
  {
    name: "Big Kid",
    age: "8-12 years",
    shortAge: "8-12 yrs",
    sizes: numberRange(33, 38),
  },
]
const isKidsProduct = (product) =>
  product?.gender === "Kids" || product?.categoryId === "c5"
const productSizeAudience = (product) =>
  isKidsProduct(product)
    ? "Kids"
    : product?.gender === "Male"
      ? "Men"
      : product?.gender === "Female"
        ? "Women"
        : "Unisex"
const productKidsGroup = (product) =>
  KIDS_SIZE_GROUPS.find((group) => group.name === product?.ageGroup) ||
  KIDS_SIZE_GROUPS[2]
const sizesForProduct = (product) =>
  isKidsProduct(product)
    ? productKidsGroup(product).sizes
    : EU_SIZES[productSizeAudience(product)]
const SIZE_GUIDE_ROWS = {
  Men: EU_SIZES.Men.map((eu, index) => ({
    eu,
    us: ["6.5", "7", "8", "9", "10", "10.5", "11.5", "12.5", "13"][index],
  })),
  Women: EU_SIZES.Women.map((eu, index) => ({
    eu,
    us: ["5", "6", "6.5", "7.5", "8.5", "9", "10", "10.5"][index],
  })),
  Kids: KIDS_SIZE_GROUPS.flatMap((group) =>
    group.sizes.map((eu, index) => ({
      eu,
      group: group.name,
      groupLabel: `${group.name} · ${group.shortAge}`,
      us: {
        Infant: ["1K", "2K", "3K", "4K"],
        Toddler: ["5K", "6K", "7K", "8K", "9K", "10K"],
        "Little Kid": ["10.5K", "11K", "12K", "13K", "1Y", "2Y", "3Y"],
        "Big Kid": ["3.5Y", "4Y", "4.5Y", "5Y", "5.5Y", "6Y"],
      }[group.name][index],
    })),
  ),
}
const blank = <span className="muted">—</span>
const icons = {
  dashboard: LayoutDashboard,
  "store-settings": Building2,
  orders: ShoppingBag,
  products: Package,
  customers: Users,
  sales: ShoppingBag,
  inventory: Boxes,
  reports: ChartNoAxesCombined,
  users: UserCog,
  feedback: MessageSquare,
  activity: ScrollText,
  profile: CircleUserRound,
}
function LogoMark({ small = false }) {
  return (
    <span className={"logo-mark " + (small ? "small" : "")}>
      <img src="/jacoh-step-logo.png" alt="JACOH STEP logo" />
    </span>
  )
}
function Logo({ small = false }) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: small ? 0 : 10,
      }}
    >
      <LogoMark small={small} />
      {!small && (
        <div className="logo-text">
          <div className="logo-type">JACOH</div>
          <div
            style={{
              fontSize: 10,
              letterSpacing: ".5em",
              marginTop: 4,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span className="logo-step-line" style={{ height: 1, width: 16, background: "#D9822B" }} />
            STEP
            <span className="logo-step-line" style={{ height: 1, width: 16, background: "#D9822B" }} />
          </div>
        </div>
      )}
    </div>
  )
}
function Brand({ name, compact = false }) {
  const [imgError, setImgError] = useState(false)
  useEffect(() => {
    setImgError(false)
  }, [name])
  const logoFile = {
    Nike: "nike.WEBP.webp",
    Adidas: "adidas.jpg.jpg",
    Puma: "puma.png.png",
    "New Balance": "new-balance.png.png",
    Converse: "converse.png.png",
    Vans: "vans.jpg.jpg",
    Reebok: "reebok.png.png",
    ASICS: "asics.png.png",
    Havaianas: "havaianas.png.png",
    Birkenstock: "birkenstock.png.png",
    Crocs: "crocs.png.png",
    "Dr. Martens": "dr-martens.WEBP.webp",
    Clarks: "clarks.png.png",
    Timberland: "timberland.png.png",
    Skechers: "skechers.png.png",
  }[name]
  const initials =
    {
      Nike: "NK",
      Adidas: "AD",
      Puma: "PM",
      "New Balance": "NB",
      Converse: "CV",
      Vans: "VN",
      Reebok: "RB",
      ASICS: "AS",
      Havaianas: "HV",
      Birkenstock: "BK",
      Crocs: "CR",
      "Dr. Martens": "DM",
      Clarks: "CL",
      Timberland: "TB",
      Skechers: "SK",
    }[name] ||
    String(name || "")
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase()
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        color: "#F5EDE1",
        fontWeight: 800,
        fontSize: compact ? 11 : 15,
        letterSpacing: "-.03em",
        whiteSpace: "nowrap",
      }}
    >
      {logoFile && !imgError ? (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: compact ? 20 : 28,
            height: compact ? 20 : 28,
            borderRadius: 6,
            background: "#ffffff",
            padding: compact ? 2 : 3,
            flexShrink: 0,
            overflow: "hidden",
          }}
          aria-hidden="true"
        >
          <img
            src={`/${logoFile}`}
            alt=""
            onError={() => setImgError(true)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              display: "block",
            }}
          />
        </span>
      ) : (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: compact ? 20 : 28,
            height: compact ? 20 : 28,
            borderRadius: 6,
            background: "#D9822B",
            color: "#19191B",
            fontWeight: 900,
            fontSize: compact ? 9 : 12,
            letterSpacing: "0.02em",
            flexShrink: 0,
          }}
          aria-hidden="true"
        >
          {initials}
        </span>
      )}
      <span style={{ fontWeight: 800 }}>{name}</span>
    </span>
  )
}
function Status({ value }) {
  return <span className={"badge " + value}>{value}</span>
}
function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
function Empty({ text = "Nothing here yet." }) {
  return <div className="empty">{text}</div>
}
function Modal({ title, onClose, children, wide = false }) {
  const panelRef = useRef(null)
  useLayoutEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0
  }, [title])
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKey = (e) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener("keydown", onKey)
    }
  }, [onClose])

  return createPortal(
    <div
      className="modal-backdrop"
      style={{ position: "fixed", inset: 0, zIndex: 9999 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        className={"card " + (wide ? "drawer" : "modal")}
        role="dialog"
        aria-modal="true"
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 20,
          }}
        >
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button
            className="btn ghost small"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
function FootwearSizeGuide({
  onClose,
  audience = "Men",
  product = null,
  selectedSize = "",
}) {
  const availableTabs =
    audience === "Kids"
      ? ["Kids"]
      : !product || audience === "Unisex"
        ? ["Men", "Women"]
        : [audience]
  const defaultTab =
    audience === "Kids" ? "Kids" : audience === "Women" ? "Women" : "Men"
  const [tab, setTab] = useState(defaultTab)
  const closeBtnRef = useRef(null)
  const panelRef = useRef(null)
  useEffect(() => setTab(defaultTab), [defaultTab])

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const prevFocus = document.activeElement
    closeBtnRef.current?.focus()
    if (panelRef.current) panelRef.current.scrollTop = 0
    const onKey = (e) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener("keydown", onKey)
      prevFocus?.focus?.()
    }
  }, [onClose])

  const rows = SIZE_GUIDE_ROWS[tab] || []

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Footwear Size Guide"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(10, 10, 11, 0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding:
          "max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))",
      }}
    >
      <div
        ref={panelRef}
        className="modal-card"
        style={{
          background: "#ffffff",
          color: "#19191b",
          borderRadius: 14,
          width: "100%",
          maxWidth: 720,
          maxHeight: "90dvh",
          overflowY: "auto",
          padding: 20,
          boxShadow: "0 20px 50px rgba(0,0,0,0.45)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <img
            src="/jacoh-step-logo.png"
            alt="JACOH STEP"
            style={{ height: 32, width: "auto", objectFit: "contain" }}
          />
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close size guide"
            onClick={onClose}
            style={{
              width: 36,
              height: 36,
              borderRadius: "50%",
              border: "1px solid #e4e4e7",
              background: "#f4f4f5",
              color: "#19191b",
              fontSize: 20,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ×
          </button>
        </div>

        <h2 style={{ margin: "0 0 6px", fontSize: 20, color: "#19191b" }}>
          Footwear Size Guide
        </h2>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: "#52525b" }}>
          Sizes may vary slightly by brand. If you are between sizes, we
          recommend choosing the larger size.
        </p>

        {availableTabs.length > 1 && (
          <div
            style={{
              display: "inline-flex",
              background: "#f4f4f5",
              padding: 4,
              borderRadius: 8,
              gap: 4,
              marginBottom: 14,
            }}
          >
            {availableTabs.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setTab(name)}
                style={{
                  border: 0,
                  borderRadius: 6,
                  padding: "6px 14px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  background: tab === name ? "#641B33" : "transparent",
                  color: tab === name ? "#ffffff" : "#3f3f46",
                }}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        {tab === "Kids" ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: 12,
            }}
          >
            {KIDS_SIZE_GROUPS.map((group) => (
              <div
                key={group.name}
                style={{
                  border: "1px solid #e4e4e7",
                  borderRadius: 8,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    background: "#641B33",
                    color: "#ffffff",
                    padding: "6px 10px",
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {group.name} · {group.shortAge}
                </div>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 12,
                  }}
                >
                  <thead>
                    <tr style={{ background: "#f4f4f5", color: "#3f3f46" }}>
                      <th style={{ padding: "5px 8px", textAlign: "left", width: "50%" }}>EU</th>
                      <th style={{ padding: "5px 8px", textAlign: "left", width: "50%" }}>US</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SIZE_GUIDE_ROWS.Kids.filter(
                      (row) => row.group === group.name,
                    ).map((row, idx) => {
                      const isSel = String(row.eu) === String(selectedSize)
                      const plainUs = String(row.us).replace(/[KY]/gi, "")
                      return (
                        <tr
                          key={row.eu}
                          style={{
                            background: isSel
                              ? "#fef3c7"
                              : idx % 2
                                ? "#fafafa"
                                : "#ffffff",
                            borderTop: "1px solid #e4e4e7",
                            fontWeight: isSel ? 700 : 400,
                          }}
                        >
                          <td style={{ padding: "5px 8px" }}>{row.eu}</td>
                          <td style={{ padding: "5px 8px" }}>{plainUs}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 13,
                tableLayout: "fixed",
              }}
            >
              <thead>
                <tr style={{ background: "#641B33", color: "#ffffff" }}>
                  <th style={{ padding: "7px 10px", textAlign: "left", width: "50%" }}>EU</th>
                  <th style={{ padding: "7px 10px", textAlign: "left", width: "50%" }}>US</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const isSel = String(row.eu) === String(selectedSize)
                  return (
                    <tr
                      key={`${tab}-${row.eu}`}
                      style={{
                        height: 32,
                        background: isSel
                          ? "#fef3c7"
                          : idx % 2
                            ? "#fafafa"
                            : "#ffffff",
                        borderBottom: "1px solid #e4e4e7",
                        fontWeight: isSel ? 700 : 400,
                      }}
                    >
                      <td style={{ padding: "6px 10px" }}>{row.eu}</td>
                      <td style={{ padding: "6px 10px" }}>{row.us}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
function useSessionState(key, initialValue) {
  const [state, setState] = useState(() => {
    try {
      const saved = sessionStorage.getItem(key)
      if (saved !== null) return JSON.parse(saved)
    } catch {}
    return typeof initialValue === "function" ? initialValue() : initialValue
  })
  const setSessionState = (val) => {
    setState((prev) => {
      const next = typeof val === "function" ? val(prev) : val
      try {
        sessionStorage.setItem(key, JSON.stringify(next))
      } catch {}
      return next
    })
  }
  return [state, setSessionState]
}

function getActivePromo(org) {
  const p = org?.settings?.promoSale
  if (!p?.enabled || !p.startDate || !p.endDate) return null
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())
  const minSpend = Number(p.minSpend || 0)
  const discountAmount = Number(p.discountAmount || 0)
  if (p.endDate < p.startDate || minSpend < 0 || discountAmount <= 0) return null
  if (today < p.startDate || today > p.endDate) return null
  return { ...p, minSpend, discountAmount }
}

function clearDraft(prefix) {
  try {
    for (const k of Object.keys(sessionStorage)) {
      if (k.startsWith(prefix)) sessionStorage.removeItem(k)
    }
  } catch {}
}

function useApp() {
  return window.__jacohContext
}
class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error, info) {
    console.error("Render error:", error, info)
  }
  render() {
    if (this.state.error) {
      return (
        <div className="empty">
          <p>{this.state.error?.message || "Something went wrong."}</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            <button
              className="btn"
              onClick={() => this.setState({ error: null })}
            >
              Retry
            </button>
            <button
              className="btn btn-outline"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
const CATALOG_CACHE_KEY = "jacoh-catalog-cache-v1"
function readCatalogCache() {
  try {
    const raw = sessionStorage.getItem(CATALOG_CACHE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
function writeCatalogCache(payload) {
  try {
    sessionStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // ignore storage quota errors
  }
}
function CatalogSkeleton() {
  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0A0A0B",
        padding: "28px 24px",
        maxWidth: 1320,
        margin: "0 auto",
      }}
    >
      <div
        className="skeleton-shimmer"
        style={{ height: 42, width: 180, borderRadius: 8, marginBottom: 28 }}
      />
      <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 28 }}>
        <div
          className="skeleton-shimmer hide-mobile"
          style={{ height: 420, borderRadius: 12 }}
        />
        <div className="product-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="card"
              style={{ overflow: "hidden", borderRadius: 12 }}
            >
              <div className="skeleton-shimmer" style={{ height: 270 }} />
              <div style={{ padding: 14, display: "grid", gap: 8 }}>
                <div className="skeleton-shimmer" style={{ height: 14, width: "45%", borderRadius: 4 }} />
                <div className="skeleton-shimmer" style={{ height: 18, width: "80%", borderRadius: 4 }} />
                <div className="skeleton-shimmer" style={{ height: 16, width: "35%", borderRadius: 4 }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
function AppInner() {
  const [data, setData] = useState(() => readCatalogCache())
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [toast, setToast] = useState("")
  const [loadError, setLoadError] = useState("")
  const [logoutConfirm, setLogoutConfirm] = useState(false)
  const [authPopup, setAuthPopup] = useState(null)
  const [cart, setCart] = useState([])
  const [variantStockStatus, setVariantStockStatus] = useState([])
  const [adminStockAlerts, setAdminStockAlerts] = useState([])
  const [stockAlertError, setStockAlertError] = useState("")
  const [orderDataLoading, setOrderDataLoading] = useState(false)
  const [orderDataError, setOrderDataError] = useState("")
  const navigate = useNavigate()
  const location = useLocation()
let refreshCount = 0
  const refresh = async (
    customerId = user?.role === "customer" ? user.id : null,
    explicitUser = undefined,
  ) => {
    console.info(`[App] refresh() #${++refreshCount}`)
    try {
      setLoadError("")
      const sessionPromise =
        explicitUser !== undefined
          ? Promise.resolve(explicitUser)
          : user
            ? Promise.resolve(user)
            : db.restoreSession().catch(() => null)
      sessionPromise.then((restored) => {
        if (restored && restored !== user) setUser(restored)
      })
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Connection timed out after 8 seconds.")),
          8000,
        ),
      )
      await Promise.race([db.seed(), timeoutPromise])
      const freshData = Object.fromEntries(
        await Promise.all(tables.map(async (t) => [t, await db.list(t)])),
      )
      setData(freshData)
      writeCatalogCache(freshData)
      const firstImgs = (freshData.products || [])
        .slice(0, 4)
        .map((p) => p.images?.[0])
        .filter(Boolean)
      ;["/jacoh-step-logo.png", ...firstImgs].forEach((src) => {
        const img = new Image()
        img.src = src
      })
      const resolvedUser = await sessionPromise
      if (resolvedUser) {
        setOrderDataLoading(true)
        setOrderDataError("")
        db.ensureOrderDataLoaded(resolvedUser.organizationId, resolvedUser.role)
          .then(async () => {
            const orderFreshData = Object.fromEntries(
              await Promise.all(tables.map(async (t) => [t, await db.list(t)])),
            )
            setData(orderFreshData)
          })
          .catch((err) => {
            console.error("[App] ensureOrderDataLoaded failed:", err)
            setOrderDataError(err?.message || "Could not load order data.")
          })
          .finally(() => {
            setOrderDataLoading(false)
          })
      } else {
        setOrderDataLoading(false)
        setOrderDataError("")
      }
      if (resolvedUser && (resolvedUser.role === "owner" || resolvedUser.role === "staff")) {
        setStockAlertError("")
        const [vStatus, sAlerts] = await Promise.all([
          db.fetchVariantStockStatus(resolvedUser.organizationId).catch((err) => {
            console.error("[App] fetchVariantStockStatus failed:", err)
            setStockAlertError("Could not load stock status.")
            return []
          }),
          db.fetchAdminStockAlerts(resolvedUser.organizationId).catch((err) => {
            console.error("[App] fetchAdminStockAlerts failed:", err)
            setStockAlertError("Could not load stock alerts.")
            return []
          }),
        ])
        setVariantStockStatus(vStatus)
        setAdminStockAlerts(sAlerts)
      } else {
        setVariantStockStatus([])
        setAdminStockAlerts([])
        setStockAlertError("")
      }
      if (resolvedUser?.role === "customer") {
        const dbItems = await db.getCart(resolvedUser.id)
        let guestItems = []
        try {
          guestItems = JSON.parse(localStorage.getItem("jacoh-guest-cart") || "[]")
        } catch {}
        if (guestItems.length > 0) {
          const merged = [...dbItems]
          for (const g of guestItems) {
            const ex = merged.find((m) => m.variantId === g.variantId)
            if (ex) ex.qty += g.qty || 1
            else merged.push({ variantId: g.variantId, qty: g.qty || 1, selected: true })
          }
          await db.saveCart(merged, resolvedUser.id).catch(() => {})
          try { localStorage.removeItem("jacoh-guest-cart") } catch {}
          setCart(merged)
        } else {
          setCart(dbItems)
        }
      } else {
        try {
          setCart(JSON.parse(localStorage.getItem("jacoh-guest-cart") || "[]"))
        } catch {
          setCart([])
        }
      }
    } catch (err) {
      console.error("Failed to load JACOH STEP data:", err)
      if (!data) {
        setLoadError(err?.message || "Failed to load store data.")
      } else {
        notify(err?.message || "Could not refresh data; showing cached catalog.")
      }
    } finally {
      setAuthLoading(false)
    }
  }
  useEffect(() => {
    refresh()
  }, [])
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4000)
      return () => clearTimeout(t)
    }
  }, [toast])
  const notify = (s) => setToast(s)
  const run = async (fn, success) => {
    try {
      const result = await fn()
      await refresh()
      if (success) notify(success)
      return result
    } catch (e) {
      notify(e.message || "Something went wrong.")
      return null
    }
  }
  const signIn = async (email, password, remember = true) => {
    let result = await db.login(email, password)
    const isCustomer = result.role === "customer"
    localStorage.removeItem("jacoh-session")
    sessionStorage.removeItem("jacoh-session")
    ;(remember ? localStorage : sessionStorage).setItem(
      "jacoh-session",
      JSON.stringify({ id: result.id, role: result.role }),
    )
    setUser({ id: result.id, role: result.role })
    let pending = null
    try {
      pending = JSON.parse(
        sessionStorage.getItem("jacoh-pending-action") || "null",
      )
    } catch {
      sessionStorage.removeItem("jacoh-pending-action")
    }
    if (isCustomer && pending?.variantId) {
      const variants = await db.list("productVariants")
      const variant = variants.find((v) => v.id === pending.variantId)
      const savedCart = await db.getCart(result.id)
      const existing = savedCart.find(
        (item) => item.variantId === pending.variantId,
      )
      const requestedQty = (existing?.qty || 0) + (pending.qty || 1)
      if (variant && variant.stockQty >= requestedQty) {
        const nextCart = existing
          ? savedCart.map((item) =>
              item.variantId === pending.variantId
                ? { ...item, qty: requestedQty, selected: true }
                : item,
            )
          : [
              ...savedCart,
              {
                variantId: pending.variantId,
                qty: pending.qty || 1,
                selected: true,
              },
            ]
        await db.saveCart(nextCart, result.id)
      }
      sessionStorage.removeItem("jacoh-pending-action")
    }
    if (!isCustomer) sessionStorage.removeItem("jacoh-pending-action")
    await refresh(isCustomer ? result.id : null, result)
    const rawDest = pending?.returnTo || location.state?.from || "/shop"
    const customerDestination =
      rawDest.startsWith("/admin") || rawDest.startsWith("/staff") || rawDest === "/login" || rawDest === "/signup"
        ? "/shop"
        : rawDest
    navigate(isCustomer ? customerDestination : "/admin/dashboard", {
      replace: true,
    })
    notify(
      `Welcome back, ${
        result.role === "customer"
          ? customerFirstName(result)
          : (result.name || result.email || "User").split(" ")[0]
      }.`,
    )
  }
  const requestAuth = (returnTo, pendingAction = null) => {
    if (pendingAction)
      sessionStorage.setItem(
        "jacoh-pending-action",
        JSON.stringify({ ...pendingAction, returnTo }),
      )
    setAuthPopup("login")
    notify("Please log in or create an account to continue.")
  }
  const logout = () => {
    setLogoutConfirm(true)
  }
  const confirmLogout = async () => {
    await db.logout()
    localStorage.removeItem("jacoh-session")
    sessionStorage.removeItem("jacoh-session")
    try {
      for (const k of Object.keys(sessionStorage)) {
        if (k.startsWith("jacoh-")) sessionStorage.removeItem(k)
      }
    } catch {}
    setUser(null)
    setCart([])
    setAuthPopup(null)
    navigate("/shop", { replace: true })
    notify("You have logged out.")
    setLogoutConfirm(false)
  }
  const current = user
    ? {
        ...user,
        name: user.role === "customer" ? customerName(user) : user.name,
      }
    : null
  const addCart = async (variantId, qty = 1) => {
    let variant = data.productVariants.find((v) => v.id === variantId)
    let old = cart.find((x) => x.variantId === variantId)
    if (!variant || variant.stockQty < (old?.qty || 0) + qty) {
      notify("Not enough stock available.")
      return
    }
    let next = old
      ? cart.map((x) =>
          x.variantId === variantId ? { ...x, qty: x.qty + qty } : x,
        )
      : [...cart, { variantId, qty, selected: true }]
    setCart(next)
    if (!user || user.role !== "customer") {
      try {
        localStorage.setItem("jacoh-guest-cart", JSON.stringify(next))
      } catch {}
      notify("Added to bag.")
      return
    }
    try {
      await db.saveCart(next, user.id)
      notify("Added to bag.")
    } catch (err) {
      console.error("[Cart] addCart failed:", err)
      notify(err?.message || "Could not update bag.")
      setCart(await db.getCart(user.id))
    }
  }
  const setCartSaved = async (next) => {
    setCart(next)
    if (!user || user.role !== "customer") {
      try {
        localStorage.setItem("jacoh-guest-cart", JSON.stringify(next))
      } catch {}
      return
    }
    try {
      await db.saveCart(next, user.id)
    } catch (err) {
      console.error("[Cart] setCartSaved failed:", err)
      notify(err?.message || "Could not update bag.")
      setCart(await db.getCart(user.id))
    }
  }
  window.__jacohContext = {
    data,
    user: current,
    refresh,
    run,
    notify,
    cart,
    addCart,
    setCartSaved,
    signIn,
    logout,
    navigate,
    requestAuth,
    openAuthPopup: (mode = "login") => setAuthPopup(mode),
    variantStockStatus,
    adminStockAlerts,
    setAdminStockAlerts,
    stockAlertError,
    orderDataLoading,
    orderDataError,
    retryOrderData: () => refresh(user),
  }
  useEffect(() => {
    if (!current?.id) return
    const isCust = current.role === "customer"
    const isStaff = current.role === "owner" || current.role === "staff" || current.role === "super_admin"
    if (!isCust && !isStaff) return

    let subscribed = false
    let pollTimer = null
    const filterExpr = isCust
      ? `customer_id=eq.${current.id}`
      : `organization_id=eq.${current.organizationId}`

    const channel = supabase
      .channel(`order-tracking-${current.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "transactions", filter: filterExpr },
        (payload) => {
          const row = payload.new
          if (!row?.id) return
          setData((prev) => {
            if (!prev?.transactions) return prev
            const exists = prev.transactions.some((t) => t.id === row.id)
            if (!exists) return prev
            return {
              ...prev,
              transactions: prev.transactions.map((t) =>
                t.id === row.id
                  ? {
                      ...t,
                      status: row.status ?? t.status,
                      fulfillmentStage: row.fulfillment_stage ?? t.fulfillmentStage,
                      courier: row.courier ?? t.courier,
                      trackingNumber: row.tracking_number ?? t.trackingNumber,
                      shippedAt: row.shipped_at ?? t.shippedAt,
                      deliveredAt: row.delivered_at ?? t.deliveredAt,
                      trackingStage: row.tracking_stage ?? t.trackingStage,
                    }
                  : t,
              ),
            }
          })
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "order_status_history" },
        (payload) => {
          const h = payload.new
          if (!h?.id || !h?.transaction_id) return
          setData((prev) => {
            if (!prev) return prev
            const belongs = (prev.transactions || []).some((t) => t.id === h.transaction_id)
            if (!belongs) return prev
            const already = (prev.orderStatusHistory || []).some((x) => x.id === h.id)
            if (already) return prev
            const mapped = {
              id: h.id,
              organizationId: h.organization_id,
              transactionId: h.transaction_id,
              status: h.status,
              changedByStaffId: h.changed_by_staff_id,
              changedByRole: h.changed_by_role,
              date: h.date,
              note: h.note || "",
            }
            return {
              ...prev,
              orderStatusHistory: [mapped, ...(prev.orderStatusHistory || [])],
            }
          })
        },
      )
      .subscribe((status) => {
        subscribed = status === "SUBSCRIBED"
      })

    pollTimer = setInterval(async () => {
      if (subscribed || document.visibilityState !== "visible") return
      try {
        await db.ensureOrderDataLoaded(current.organizationId, current.role)
        const [txs, hist] = await Promise.all([
          db.list("transactions"),
          db.list("orderStatusHistory"),
        ])
        setData((prev) => (prev ? { ...prev, transactions: txs, orderStatusHistory: hist } : prev))
      } catch (_) {}
    }, 5000)

    return () => {
      if (pollTimer) clearInterval(pollTimer)
      supabase.removeChannel(channel)
    }
  }, [current?.id, current?.role, current?.organizationId])

  if (loadError)
    return (
      <div className="empty">
        <p>{loadError}</p>
        <button className="btn" onClick={() => refresh()}>
          Retry
        </button>
      </div>
    )
  if (authLoading || !data)
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#0A0A0B",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
        }}
      >
        <div
          style={{
            transform: "scale(1.8)",
            filter: "drop-shadow(0 0 1.5px rgba(255,255,255,0.75))",
            animation: "jacohPulse 1.6s ease-in-out infinite",
          }}
        >
          <LogoMark />
        </div>
        <div
          style={{
            width: 140,
            height: 3,
            background: "#2A2A2F",
            borderRadius: 999,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: "45%",
              height: "100%",
              background: "#641B33",
              borderRadius: 999,
              animation: "jacohLoadBar 1.2s ease-in-out infinite",
            }}
          />
        </div>
        <span className="muted" style={{ fontSize: 12 }}>
          Loading...
        </span>
      </div>
    )
  return (
    <>
      <ErrorBoundary>
        <div key={location.pathname} className="route-fade-in">
          <Routes>
        <Route
          path="/"
          element={
            <LandingPage
              app={window.__jacohContext}
              Logo={Logo}
              NotificationBell={NotificationBell}
              money={money}
              productPrice={productPrice}
            />
          }
        />
        <Route
          path="/login"
          element={
            current ? (
              <Navigate
                to={current.role === "customer" ? "/shop" : "/admin/dashboard"}
              />
            ) : (
              <LandingPage
                app={window.__jacohContext}
                Logo={Logo}
                NotificationBell={NotificationBell}
                money={money}
                productPrice={productPrice}
              />
            )
          }
        />
        <Route
          path="/signup"
          element={
            current ? (
              <Navigate
                to={current.role === "customer" ? "/shop" : "/admin/dashboard"}
              />
            ) : (
              <LandingPage
                app={window.__jacohContext}
                Logo={Logo}
                NotificationBell={NotificationBell}
                money={money}
                productPrice={productPrice}
              />
            )
          }
        />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/check-email" element={<CheckEmail />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/password-updated" element={<PasswordUpdated />} />
        <Route path="/setup-password" element={<SetStaffPassword />} />
        <Route path="/set-password/:token" element={<SetStaffPassword />} />
        <Route
          path="/supplier-update/:token"
          element={<SupplierOrderUpdate />}
        />
        <Route
          path="/admin/dashboard"
          element={
            <Guard portal="staff">
              <StaffShell />
            </Guard>
          }
        />
        <Route
          path="/staff/dashboard"
          element={<Navigate to="/admin/dashboard" replace />}
        />
        <Route
          path="/staff/products/new"
          element={
            <Guard portal="staff">
              <StaffShell productEditor="new" />
            </Guard>
          }
        />
        <Route
          path="/staff/products/:id/edit"
          element={
            <Guard portal="staff">
              <StaffShell productEditor="edit" />
            </Guard>
          }
        />
        <Route
          path="/staff/:section"
          element={
            <Guard portal="staff">
              <StaffShell />
            </Guard>
          }
        />
        <Route path="/shop" element={<StoreShell publicSection="shop" />} />
        <Route path="/shop/home" element={<Navigate to="/shop" replace />} />
        <Route path="/shop/shop" element={<Navigate to="/shop" replace />} />
        <Route path="/shop/product/:id" element={<StoreShell productRoute />} />
        {[
          "cart",
          "checkout",
          "success",
          "orders",
          "dashboard",
          "inquiries",
          "notifications",
          "profile",
        ].map((section) => (
          <Route
            key={section}
            path={`/shop/${section}`}
            element={
              <Guard portal="customer">
                <StoreShell publicSection={section} />
              </Guard>
            }
          />
        ))}
        <Route path="/shop/:id" element={<StoreShell productRoute />} />
        <Route
          path="*"
          element={
            <Navigate
              to={
                current
                  ? current.role === "customer"
                    ? "/shop"
                    : "/admin/dashboard"
                  : "/shop"
              }
            />
          }
        />
        </Routes>
        </div>
      </ErrorBoundary>

      {logoutConfirm && (
        <Modal title="Log out" onClose={() => setLogoutConfirm(false)}>
          <p>Are you sure you want to log out?</p>
          <div className="modal-actions">
            <button className="btn" onClick={() => setLogoutConfirm(false)}>
              Cancel
            </button>
            <button className="btn primary" onClick={confirmLogout}>
              Log out
            </button>
          </div>
        </Modal>
      )}
      {toast && <div className="toast">{toast}</div>}
      {(authPopup || location.pathname === "/login" || location.pathname === "/signup") && !current && (
        <AuthPopup
          mode={authPopup || (location.pathname === "/signup" ? "signup" : "login")}
          onSwitchMode={(m) => setAuthPopup(m)}
          onClose={(didLogin) => {
            setAuthPopup(null)
            if (!didLogin && (location.pathname === "/login" || location.pathname === "/signup")) {
              navigate("/shop", { replace: true })
            }
          }}
          app={window.__jacohContext}
          Logo={Logo}
        />
      )}
    </>
  )
}
function PrototypeDemoAccounts() {
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem("jacoh-demo-accounts-dismissed") === "1",
  )
  if (dismissed) return null
  return (
    <aside className="prototype-demo-panel card">
      <button
        className="prototype-demo-dismiss"
        aria-label="Dismiss prototype demo accounts"
        onClick={() => {
          localStorage.setItem("jacoh-demo-accounts-dismissed", "1")
          setDismissed(true)
        }}
      >
        <X size={14} />
      </button>
      <details>
        <summary>Prototype demo accounts</summary>
        <div className="prototype-demo-content">
          <p>
            <strong>Owner</strong>
            <span>admin@jacohstep.com</span>
            <span>Admin@12345</span>
          </p>
          <p>
            <strong>Staff</strong>
            <span>staff@jacohstep.com</span>
            <span>Staff@12345</span>
          </p>
          <p>
            <strong>Customer</strong>
            <span>customer@jacohstep.com</span>
            <span>Customer@12345</span>
          </p>
        </div>
      </details>
    </aside>
  )
}
function Guard({ portal, children }) {
  const { user } = useApp()
  const location = useLocation()
  const section = location.pathname.split("/")[2]
  const allowed =
    user &&
    (portal === "customer") === (user.role === "customer") &&
    can(user.role, section)
  if (!user)
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname + location.search }}
        replace
      />
    )
  if (!allowed)
    return (
      <div className="access-denied">
        <div className="card">
          <ShieldCheck size={32} />
          <h2>Access denied</h2>
          <p>Access denied. You do not have permission to view this page.</p>
          <Link
            className="btn primary"
            to={user.role === "customer" ? "/shop" : "/admin/dashboard"}
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  return children
}
function Auth({ signup = false }) {
  const { signIn } = useApp()
  const navigate = useNavigate()
  const [show, setShow] = useState(false)
  const [remember, setRemember] = useState(true)
  const [form, setForm] = useState({})
  const [error, setError] = useState("")
  const [fieldErrors, setFieldErrors] = useState({})
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const passwordStrength = !form.password
    ? "No password"
    : /^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(form.password)
      ? form.password.length >= 12
        ? "Strong"
        : "Fair"
      : "Weak"
  const signupValid =
    !!form.firstName?.trim() &&
    !!form.lastName?.trim() &&
    /^\+639\d{9}$/.test(form.phone || "") &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email || "") &&
    /^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(form.password || "") &&
    form.password === form.confirm &&
    !!form.ageConfirm &&
    !!form.terms
  const submit = async (e) => {
    e.preventDefault()
    setError("")
    setFieldErrors({})
    try {
      if (signup) {
        const errors = {}
        if (!form.firstName?.trim())
          errors.firstName = "First name is required."
        if (!form.lastName?.trim()) errors.lastName = "Last name is required."
        if (!/^\+639\d{9}$/.test(form.phone || ""))
          errors.phone = "Enter a valid Philippine mobile number."
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email || ""))
          errors.email = "Enter a valid email address."
        if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(form.password || ""))
          errors.password =
            "Use 8 or more characters with at least one letter and one number."
        if (form.password !== form.confirm)
          errors.confirm = "Passwords do not match."
        if (!form.ageConfirm)
          errors.ageConfirm = "Confirm that you are 13 years old or above."
        if (!form.terms)
          errors.terms = "You must accept the Terms and Privacy Policy."
        if (Object.keys(errors).length) {
          setFieldErrors(errors)
          throw Error("Please correct the highlighted fields.")
        }
        await db.signup("customer", {
          ...form,
        })
        await signIn(form.email, form.password, true)
      } else await signIn(form.email || "", form.password || "", remember)
    } catch (err) {
      if (signup && /email/i.test(err.message))
        setFieldErrors((current) => ({ ...current, email: err.message }))
      setError(err.message)
    }
  }
  return (
    <div className="auth-bg">
      <div className="auth-layout">
        <div className="auth-intro">
          <Logo />
          <div
            className="muted"
            style={{ fontSize: 12, letterSpacing: ".38em", marginTop: 24 }}
          >
            STEP INTO YOUR STYLE
          </div>
          <h1>
            PREMIUM
            <br />
            <span className="maroon">FOOTWEAR</span>
            <br />
            FOR EVERY
            <br />
            JOURNEY.
          </h1>
          <div
            style={{
              width: 68,
              height: 4,
              background: "#641B33",
              marginBottom: 22,
            }}
          />
          <p className="muted">
            Quality footwear from top brands, designed for comfort, style, and
            your everyday adventures.
          </p>
        </div>
        <div>
          <div className="card auth-card">
            <Link
              to={location.state?.from || "/"}
              className="text-link"
              style={{ fontSize: 13, marginBottom: 12, display: "inline-block" }}
            >
              ← Back to shop
            </Link>
            <div style={{ textAlign: "center" }}>
              <Link to="/" aria-label="Go to home">
                <Logo />
              </Link>
              <h2>{signup ? "Create Account" : "WELCOME BACK"}</h2>
              <p className="muted" style={{ fontSize: 13, lineHeight: 1.6 }}>
                {signup
                  ? "Create an account for faster checkout, saved addresses and order tracking."
                  : "Log in to your JACOH STEP account and continue your journey."}
              </p>
            </div>
            <form onSubmit={submit}>
              {signup && (
                <>
                  <Field label="First name">
                    <input
                      required
                      autoComplete="given-name"
                      value={form.firstName || ""}
                      onChange={(e) => set("firstName", e.target.value)}
                    />
                    {fieldErrors.firstName && (
                      <small className="form-error">
                        {fieldErrors.firstName}
                      </small>
                    )}
                  </Field>
                  <Field label="Last name">
                    <input
                      required
                      autoComplete="family-name"
                      value={form.lastName || ""}
                      onChange={(e) => set("lastName", e.target.value)}
                    />
                    {fieldErrors.lastName && (
                      <small className="form-error">
                        {fieldErrors.lastName}
                      </small>
                    )}
                  </Field>
                  <Field label="Phone number">
                    <div className="phone-field">
                      <span>+63</span>
                      <input
                        required
                        inputMode="numeric"
                        autoComplete="tel"
                        placeholder="9XXXXXXXXX"
                        value={(form.phone || "").replace(/^\+63/, "")}
                        onChange={(e) =>
                          set(
                            "phone",
                            "+63" +
                              e.target.value.replace(/\D/g, "").slice(0, 10),
                          )
                        }
                      />
                    </div>
                    {fieldErrors.phone && (
                      <small className="form-error">{fieldErrors.phone}</small>
                    )}
                  </Field>
                </>
              )}
              <Field label="Email address">
                <div className="icon-field">
                  <Mail size={17} />
                  <input
                    required
                    type="email"
                    placeholder="you@example.com"
                    value={form.email || ""}
                    onChange={(e) => set("email", e.target.value)}
                  />
                </div>
                {fieldErrors.email && (
                  <small className="form-error">{fieldErrors.email}</small>
                )}
              </Field>
              <Field label="Password">
                <div className="icon-field">
                  <LockKeyhole size={17} />
                  <input
                    required
                    type={show ? "text" : "password"}
                    placeholder="Enter your password"
                    style={{ paddingRight: 40 }}
                    value={form.password || ""}
                    onChange={(e) => set("password", e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShow(!show)}
                    style={{
                      position: "absolute",
                      right: 12,
                      top: "50%",
                      transform: "translateY(-50%)",
                      width: 32,
                      height: 32,
                      border: 0,
                      background: "transparent",
                      color: "#A1A1AA",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      padding: 0,
                    }}
                    aria-label={show ? "Hide password" : "Show password"}
                  >
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {signup && (
                  <>
                    <div
                      className={
                        "password-strength " +
                        passwordStrength.toLowerCase().replace(" ", "-")
                      }
                    >
                      <span />
                    </div>
                    <small className="muted">{passwordStrength}</small>
                    {fieldErrors.password && (
                      <small className="form-error">
                        {fieldErrors.password}
                      </small>
                    )}
                  </>
                )}
              </Field>
              {signup ? (
                <>
                  <Field label="Confirm password">
                    <input
                      required
                      type={show ? "text" : "password"}
                      value={form.confirm || ""}
                      onChange={(e) => set("confirm", e.target.value)}
                    />
                    {fieldErrors.confirm && (
                      <small className="form-error">
                        {fieldErrors.confirm}
                      </small>
                    )}
                  </Field>
                  <div className="signup-consents">
                    <label>
                      <input
                        required
                        type="checkbox"
                        checked={!!form.ageConfirm}
                        onChange={(e) => set("ageConfirm", e.target.checked)}
                      />
                      I confirm that I am 13 years old or above.
                    </label>
                    {fieldErrors.ageConfirm && (
                      <small className="form-error">
                        {fieldErrors.ageConfirm}
                      </small>
                    )}
                    <label>
                      <input
                        required
                        type="checkbox"
                        checked={!!form.terms}
                        onChange={(e) => set("terms", e.target.checked)}
                      />
                      I agree to the Terms and Privacy Policy
                    </label>
                    {fieldErrors.terms && (
                      <small className="form-error">{fieldErrors.terms}</small>
                    )}
                  </div>
                </>
              ) : (
                <div className="auth-options-row">
                  <label>
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />
                    Remember me
                  </label>
                  <Link className="auth-accent-link" to="/forgot-password">
                    Forgot password?
                  </Link>
                </div>
              )}
              {error && (
                <p style={{ color: "#C94A3D", fontSize: 13 }}>{error}</p>
              )}
              <button
                className="btn primary"
                style={{ width: "100%" }}
                type="submit"
                disabled={signup && !signupValid}
              >
                {signup ? "Create account" : "Log In"} <ArrowRight size={17} />
              </button>
            </form>
            <p
              style={{ textAlign: "center", margin: "20px 0 0", fontSize: 13 }}
              className="muted"
            >
              {signup ? "Already have an account?" : "Don't have an account?"}{" "}
              <Link
                className="amber"
                to={signup ? "/login" : "/signup"}
                state={location.state}
              >
                {signup ? "Log in" : "Create account"}
              </Link>
            </p>
            <p style={{ textAlign: "center", margin: "10px 0 0", fontSize: 13 }}>
              <Link className="muted" to={location.state?.from || "/"}>
                Continue as guest
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
function AuthRecoveryLayout({ icon, title, subtitle, children }) {
  return (
    <div className="auth-bg">
      <div className="auth-layout">
        <div className="auth-intro">
          <Logo />
          <div
            className="muted"
            style={{ fontSize: 12, letterSpacing: ".38em", marginTop: 24 }}
          >
            STEP INTO YOUR STYLE
          </div>
          <h1>
            PREMIUM
            <br />
            <span className="maroon">FOOTWEAR</span>
            <br />
            FOR EVERY
            <br />
            JOURNEY.
          </h1>
          <div
            style={{
              width: 68,
              height: 4,
              background: "#641B33",
              marginBottom: 22,
            }}
          />
          <p className="muted">
            Quality footwear from top brands, designed for comfort, style, and
            your everyday adventures.
          </p>
        </div>
        <div className="card auth-card recovery-card">
          <div className="recovery-heading">
            <Logo />
            {icon && <div className="recovery-icon">{icon}</div>}
            <h2>{title}</h2>
            <p className="muted">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
function RecoveryPasswordField({ label, value, onChange, placeholder, error }) {
  const [show, setShow] = useState(false)
  return (
    <Field label={label}>
      <div className={"icon-field " + (error ? "field-error" : "")}>
        <LockKeyhole size={17} />
        <input
          required
          type={show ? "text" : "password"}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="recovery-password-toggle"
          onClick={() => setShow(!show)}
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error && <small className="form-error">{error}</small>}
    </Field>
  )
}
function ForgotPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState("")
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    if (submitting) return
    const cleanEmail = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address")
      return
    }
    setSubmitting(true)
    setError("")
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        { redirectTo: `${window.location.origin}/reset-password` },
      )
      if (resetErr) {
        setError(resetErr.message || "Could not send reset link. Please try again.")
        return
      }
      sessionStorage.setItem("jacoh-reset-email", cleanEmail)
      navigate("/check-email", { state: { email: cleanEmail } })
    } catch (err) {
      setError(err?.message || "Could not send reset link. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <AuthRecoveryLayout
      title="FORGOT PASSWORD?"
      subtitle="Enter the email linked to your JACOH STEP account and we'll send you a link to reset your password."
    >
      <form className="recovery-form" onSubmit={submit} noValidate>
        <Field label="Email address">
          <div className={"icon-field " + (error ? "field-error" : "")}>
            <Mail size={17} />
            <input
              required
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setError("")
              }}
            />
          </div>
          {error && <small className="form-error">{error}</small>}
        </Field>
        <button
          className="btn primary recovery-primary"
          disabled={!email.trim() || submitting}
        >
          {submitting ? "Sending..." : <>Send Reset Link <ArrowRight size={17} /></>}
        </button>
      </form>
      <Link className="auth-accent-link recovery-back" to="/login">
        ← Back to Log In
      </Link>
    </AuthRecoveryLayout>
  )
}
function CheckEmail() {
  const navigate = useNavigate()
  const { notify } = useApp()
  const location = useLocation()
  const [resending, setResending] = useState(false)
  const email =
    location.state?.email ||
    sessionStorage.getItem("jacoh-reset-email") ||
    "your email"
  const handleResend = async () => {
    if (resending || !email.includes("@")) return
    setResending(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (error) notify(error.message || "Could not resend reset link.")
      else notify("Password reset link resent.")
    } catch (err) {
      notify(err?.message || "Could not resend reset link.")
    } finally {
      setResending(false)
    }
  }
  return (
    <AuthRecoveryLayout
      icon={<Mail size={25} />}
      title="CHECK YOUR EMAIL"
      subtitle={`We've sent a password reset link to ${email}. If you don't see it, check your spam folder.`}
    >
      <button
        className="btn primary recovery-primary"
        onClick={() => navigate("/reset-password")}
      >
        Open Email App
      </button>
      <p className="recovery-secondary">
        Didn't receive it?{" "}
        <button
          className="auth-accent-link recovery-link-button"
          disabled={resending}
          onClick={handleResend}
        >
          {resending ? "Sending..." : "Resend"}
        </button>
      </p>
      <Link className="auth-accent-link recovery-back" to="/login">
        ← Back to Log In
      </Link>
    </AuthRecoveryLayout>
  )
}
function ResetPassword() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ password: "", confirm: "" })
  const [errors, setErrors] = useState({})
  const [checkingSession, setCheckingSession] = useState(true)
  const [hasRecoverySession, setHasRecoverySession] = useState(false)
  const [sessionError, setSessionError] = useState("")
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""))
    const urlError = hashParams.get("error_description")
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event === "PASSWORD_RECOVERY" || session) {
        setHasRecoverySession(true)
        setSessionError("")
        setCheckingSession(false)
      }
    })
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      if (data?.session) {
        setHasRecoverySession(true)
        setSessionError("")
      } else {
        setSessionError(
          urlError ||
            "This password reset link is invalid or has expired. Please request a new one.",
        )
      }
      setCheckingSession(false)
    })
    return () => {
      active = false
      authListener?.subscription?.unsubscribe()
    }
  }, [])

  const submit = async (event) => {
    event.preventDefault()
    if (submitting) return
    const nextErrors = {}
    if (!/^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(form.password))
      nextErrors.password =
        "Use at least 8 characters with a number and a symbol"
    if (form.confirm !== form.password)
      nextErrors.confirm = "Passwords do not match"
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setSubmitting(true)
    try {
      const { error } = await supabase.auth.updateUser({
        password: form.password,
      })
      if (error) {
        setErrors({
          password:
            error.message || "Could not update password. Please request a new link.",
        })
        return
      }
      sessionStorage.removeItem("jacoh-reset-email")
      await supabase.auth.signOut().catch(() => null)
      navigate("/password-updated", { replace: true })
    } catch (err) {
      setErrors({
        password:
          err?.message || "Could not update password. Please request a new link.",
      })
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <AuthRecoveryLayout
      title="RESET PASSWORD"
      subtitle="Create a new password for your account."
    >
      {checkingSession ? (
        <p className="muted">Verifying reset link...</p>
      ) : !hasRecoverySession ? (
        <div className="recovery-form">
          <small className="form-error">{sessionError}</small>
          <Link
            className="btn primary recovery-primary"
            to="/forgot-password"
            style={{ marginTop: 14 }}
          >
            Request New Reset Link <ArrowRight size={17} />
          </Link>
        </div>
      ) : (
        <form className="recovery-form" onSubmit={submit}>
          <RecoveryPasswordField
            label="New password"
            placeholder="Enter new password"
            value={form.password}
            error={errors.password}
            onChange={(password) => {
              setForm({ ...form, password })
              setErrors({ ...errors, password: "" })
            }}
          />
          <RecoveryPasswordField
            label="Confirm new password"
            placeholder="Confirm new password"
            value={form.confirm}
            error={errors.confirm}
            onChange={(confirm) => {
              setForm({ ...form, confirm })
              setErrors({ ...errors, confirm: "" })
            }}
          />
          <small className="muted recovery-helper">
            At least 8 characters, with a number and a symbol
          </small>
          <button
            className="btn primary recovery-primary"
            disabled={!form.password || !form.confirm || submitting}
          >
            {submitting ? "Updating..." : <>Reset Password <ArrowRight size={17} /></>}
          </button>
        </form>
      )}
      <Link className="auth-accent-link recovery-back" to="/login">
        ← Back to Log In
      </Link>
    </AuthRecoveryLayout>
  )
}
function PasswordUpdated() {
  return (
    <AuthRecoveryLayout
      icon={<Check size={25} />}
      title="PASSWORD UPDATED"
      subtitle="Your password has been changed. You can now log in with your new password."
    >
      <Link className="btn primary recovery-primary" to="/login">
        Back to Log In <ArrowRight size={17} />
      </Link>
    </AuthRecoveryLayout>
  )
}
function SetStaffPassword() {
  const { notify, navigate } = useApp()
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ password: "", confirm: "" })
  const [checkingSession, setCheckingSession] = useState(true)
  const [hasSession, setHasSession] = useState(false)
  const [sessionError, setSessionError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")

  useEffect(() => {
    let active = true
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""))
    const urlError = hashParams.get("error_description")
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      if (session) {
        setHasSession(true)
        setSessionError("")
        setCheckingSession(false)
      }
    })
    supabase.auth.getSession().then(({ data: sessionData }) => {
      if (!active) return
      if (sessionData?.session) {
        setHasSession(true)
        setSessionError("")
      } else {
        setSessionError(
          urlError ||
            "This password setup link is invalid or has already been used.",
        )
      }
      setCheckingSession(false)
    })
    return () => {
      active = false
      authListener?.subscription?.unsubscribe()
    }
  }, [])

  const strong = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(form.password)

  if (checkingSession)
    return (
      <AuthRecoveryLayout
        icon={<LockKeyhole size={25} />}
        title="SET YOUR PASSWORD"
        subtitle="Verifying your invite link..."
      />
    )

  if (!hasSession)
    return (
      <AuthRecoveryLayout
        title="LINK UNAVAILABLE"
        subtitle={
          sessionError ||
          "This password setup link is invalid or has already been used."
        }
      >
        <Link className="btn primary recovery-primary" to="/login">
          Back to Log In
        </Link>
      </AuthRecoveryLayout>
    )

  const activate = async (event) => {
    event.preventDefault()
    if (submitting || !strong || form.password !== form.confirm) return
    setSubmitting(true)
    setErrorMsg("")
    try {
      const { error: pwErr } = await supabase.auth.updateUser({
        password: form.password,
      })
      if (pwErr) {
        setErrorMsg(pwErr.message || "Could not set password.")
        return
      }
      await db.activateOwnStaffAccount()
      await supabase.auth.signOut().catch(() => null)
      navigate("/login", { replace: true })
      notify("Account activated. Please log in.")
    } catch (err) {
      setErrorMsg(err?.message || "Could not activate account.")
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <AuthRecoveryLayout
      icon={<LockKeyhole size={25} />}
      title="SET YOUR PASSWORD"
      subtitle="Set your password to activate your staff account."
    >
      <form onSubmit={activate}>
        <Field label="New password">
          <div className="icon-field">
            <input
              type={show ? "text" : "password"}
              value={form.password}
              onChange={(event) =>
                setForm({ ...form, password: event.target.value })
              }
            />
            <button
              className="password-eye"
              type="button"
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <div className={"password-strength " + (strong ? "strong" : "weak")}>
            <span />
          </div>
          <small className="muted">
            {strong
              ? "Strong"
              : "Use at least 8 characters with a letter and a number"}
          </small>
        </Field>
        <Field label="Confirm password">
          <input
            type={show ? "text" : "password"}
            value={form.confirm}
            onChange={(event) =>
              setForm({ ...form, confirm: event.target.value })
            }
          />
        </Field>
        {errorMsg && (
          <p className="field-error" style={{ marginBottom: 12 }}>
            {errorMsg}
          </p>
        )}
        <button
          className="btn primary recovery-primary"
          disabled={submitting || !strong || form.password !== form.confirm}
        >
          {submitting ? "Activating..." : "Activate account"}
        </button>
      </form>
    </AuthRecoveryLayout>
  )
}
function SupplierOrderUpdate() {
  const { data, run } = useApp()
  const { token } = useParams()
  const order = data.stockOrders.find((item) => item.supplierToken === token)
  const [submitted, setSubmitted] = useState(false)
  const [form, setForm] = useState({
    dateShipped: "",
    courier: "J&T Express",
    trackingNumber: "",
  })
  if (!order)
    return (
      <AuthRecoveryLayout
        title="LINK UNAVAILABLE"
        subtitle="This stock order update link is invalid."
      />
    )
  const submit = async (event) => {
    event.preventDefault()
    const result = await run(
      () => db.submitSupplierStockUpdate(token, form),
      "Shipping update submitted.",
    )
    if (result) setSubmitted(true)
  }
  return (
    <AuthRecoveryLayout
      icon={<Truck size={25} />}
      title={order.poNumber}
      subtitle="Submit shipping details for this stock order. No account or login is required."
    >
      {submitted ? (
        <div className="inventory-banner">
          Shipping details submitted. JACOH STEP can now track this delivery.
        </div>
      ) : (
        <form onSubmit={submit}>
          <Field label="Date shipped">
            <input
              required
              type="date"
              value={form.dateShipped}
              onChange={(event) =>
                setForm({ ...form, dateShipped: event.target.value })
              }
            />
          </Field>
          <Field label="Courier">
            <select
              value={form.courier}
              onChange={(event) =>
                setForm({ ...form, courier: event.target.value })
              }
            >
              {["J&T Express", "LBC Express", "Supplier's own delivery", "Other"].map(
                (item) => (
                  <option key={item}>{item}</option>
                ),
              )}
            </select>
          </Field>
          <Field label="Tracking number">
            <input
              value={form.trackingNumber}
              onChange={(event) =>
                setForm({ ...form, trackingNumber: event.target.value })
              }
            />
          </Field>
          <button className="btn primary recovery-primary">Submit</button>
        </form>
      )}
    </AuthRecoveryLayout>
  )
}
function StaffShell({ productEditor = "" }) {
  const { user, data, logout, navigate, notify, variantStockStatus, adminStockAlerts, setAdminStockAlerts, stockAlertError } = useApp()
  const location = useLocation()
  const { section: routeSection, id } = useParams()
  const section = routeSection || location.pathname.split("/")[2]
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState(false)
  const [search, setSearch] = useState("")
  const unreadAlerts = (adminStockAlerts || []).filter(
    (a) => !(a.read_by || []).includes(user.id),
  )
  const [unread, setUnread] = useState(
    () => localStorage.getItem(`jacoh-notifications-read-${user.id}`) !== "1",
  )
  const hasUnread = unread || unreadAlerts.length > 0
  const counts = {
    inventory: (variantStockStatus || []).filter(
      (v) => v.stock_state === "Low stock" || v.stock_state === "Out of stock",
    ).length,
    sales: data.transactions.filter((t) => t.channel === "walk-in-sale").length,
    orders: data.transactions.filter((t) => t.channel === "online-order")
      .length,
    feedback: data.inquiries.filter((i) => i.status === "Open").length,
    users: 0,
  }
  const productMatches = search
    ? data.products
        .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
        .slice(0, 3)
    : []
  const customerMatches =
    search && user.role === "owner"
      ? data.customers
          .filter((c) =>
            customerName(c).toLowerCase().includes(search.toLowerCase()),
          )
          .slice(0, 3)
      : []
  const orderMatches = search
    ? data.transactions
        .filter((t) => t.id.toLowerCase().includes(search.toLowerCase()))
        .slice(0, 3)
    : []
  const markNotificationsRead = () => {
    setUnread(false)
    localStorage.setItem(`jacoh-notifications-read-${user.id}`, "1")
  }
  return (
    <div className="staff-shell">
      <aside className={"sidebar " + (open ? "open" : "")}>
        <div className="sidebar-brand">
          <Logo />
        </div>
        <nav>
          {[
            "dashboard",
            "products",
            "customers",
            "sales",
            "orders",
            "inventory",
            "feedback",
            "reports",
            "users",
            "activity",
            "store-settings",
          ]
            .filter((key) => can(user.role, key))
            .map((key) => {
              let Icon = icons[key]
              const label =
                key === "store-settings"
                  ? "Store Settings"
                  : key === "feedback"
                    ? "Customer Feedback"
                    : key === "users"
                      ? "Users"
                      : key === "products"
                        ? "Product"
                        : key === "customers"
                          ? "Customer"
                          : nice(key)
              return (
                <NavLink
                  key={key}
                  to={
                    key === "dashboard" ? "/admin/dashboard" : "/staff/" + key
                  }
                  onClick={() => setOpen(false)}
                  aria-label={label}
                  className={({ isActive }) =>
                    "nav-link " + (isActive ? "active" : "")
                  }
                >
                  <Icon size={18} />
                  <span>{label}</span>
                  {counts[key] > 0 && (
                    <span className="badge nav-count">{counts[key]}</span>
                  )}
                </NavLink>
              )
            })}
        </nav>
        <div style={{ padding: 16, borderTop: "1px solid #2A2A2F" }}>
          <div className="sidebar-user">
            <strong>{user.name}</strong>
            <span className={"role-badge " + user.role}>
              {roleLabel(user.role)}
            </span>
            <small className="muted">JACOH STEP Portal</small>
          </div>
          <button className="nav-link" aria-label="Log out" onClick={logout}>
            <LogOut size={18} /> <span>Log out</span>
          </button>
        </div>
      </aside>
      {open && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 40 }}
          onClick={() => setOpen(false)}
        />
      )}
      <div className="staff-main">
        <header className="topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              className="btn small mobile-menu"
              onClick={() => setOpen(true)}
            >
              <Menu size={18} />
            </button>
            <div>
              <div
                className="muted"
                style={{ fontSize: 11, letterSpacing: ".12em" }}
              >
                JACOH CORP / FOOTWEAR
              </div>
              <strong
                style={{
                  fontFamily: "Barlow Condensed",
                  fontSize: 22,
                  textTransform: "uppercase",
                }}
              >
                {productEditor
                  ? productEditor === "new"
                    ? "Add Product"
                    : "Edit Product"
                  : section === "feedback"
                    ? "Customer Feedback"
                    : section === "store-settings"
                      ? "Store Settings"
                      : nice(section)}
              </strong>
              <span className={"role-badge topbar-role " + user.role}>
                {roleLabel(user.role)}
              </span>
            </div>
          </div>
          <div className="staff-top-actions">
            <div className="global-search">
              <Search size={16} />
              <input
                aria-label="Global search"
                placeholder="Search products, customers, orders"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <div className="search-results card">
                  {productMatches.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        navigate(
                          "/staff/products?search=" +
                            encodeURIComponent(p.name),
                        )
                        setSearch("")
                      }}
                    >
                      Product · {p.name}
                    </button>
                  ))}
                  {customerMatches.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        navigate(
                          "/staff/customers?search=" +
                            encodeURIComponent(customerName(c)),
                        )
                        setSearch("")
                      }}
                    >
                      Customer · {customerName(c)}
                    </button>
                  ))}
                  {orderMatches.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        navigate("/staff/sales?search=" + t.id)
                        setSearch("")
                      }}
                    >
                      Order · #{t.id.slice(0, 8)}
                    </button>
                  ))}
                  {!productMatches.length &&
                    !customerMatches.length &&
                    !orderMatches.length && <span>No matches found.</span>}
                </div>
              )}
            </div>
            <span className="muted hide-mobile" style={{ fontSize: 12 }}>
              {date(new Date())}
            </span>
            <div style={{ position: "relative" }}>
              <button
                className="btn small"
                onClick={() => {
                  setNotifications(!notifications)
                  markNotificationsRead()
                }}
                aria-label="Notifications"
              >
                <Bell size={17} />
                {hasUnread && <span className="notification-dot" />}
              </button>
              {notifications && (
                <div
                  className="card"
                  style={{
                    position: "absolute",
                    right: 0,
                    top: 45,
                    width: 310,
                    maxHeight: 380,
                    overflowY: "auto",
                    padding: 17,
                    zIndex: 25,
                  }}
                >
                  {stockAlertError && (
                    <div style={{ fontSize: 12, color: "var(--danger, #f87171)", padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
                      {stockAlertError}
                    </div>
                  )}
                  {(adminStockAlerts || []).map((a) => {
                    const variant = data.productVariants.find((v) => v.id === a.variant_id)
                    const vStatus = (variantStockStatus || []).find((v) => v.variant_id === a.variant_id)
                    const skuLabel = variant?.sku || vStatus?.sku || "—"
                    const product = data.products.find((p) => p.id === variant?.productId)
                    const isUnread = !(a.read_by || []).includes(user.id)
                    return (
                      <button
                        key={a.id}
                        type="button"
                        className="row between"
                        style={{
                          width: "100%",
                          textAlign: "left",
                          padding: "8px 6px",
                          borderBottom: "1px solid var(--border)",
                          background: isUnread ? "rgba(255,255,255,0.04)" : "transparent",
                          cursor: "pointer",
                        }}
                        onClick={async () => {
                          if (isUnread) {
                            try {
                              await db.markStockAlertRead(a.id)
                              setAdminStockAlerts((prev) =>
                                prev.map((item) =>
                                  item.id === a.id
                                    ? { ...item, read_by: [...(item.read_by || []), user.id] }
                                    : item,
                                ),
                              )
                            } catch (err) {
                              console.error("[Bell] markStockAlertRead failed:", err)
                              notify("Could not mark alert as read.")
                            }
                          }
                          setNotifications(false)
                          navigate("/staff/inventory")
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: isUnread ? 700 : 500 }}>
                            {a.state} · {product?.name || skuLabel}
                          </div>
                          <div className="muted" style={{ fontSize: 11 }}>
                            {variant ? `EU ${variant.size} · ${variant.color}` : skuLabel}
                          </div>
                        </div>
                        <span className={`badge ${a.state === "Out of stock" ? "danger" : "warn"}`}>
                          {a.on_hand}
                        </span>
                      </button>
                    )
                  })}
                  {[
                    ...data.transactions
                      .filter(
                        (t) =>
                          t.channel === "online-order" &&
                          t.status === "Pending",
                      )
                      .slice(0, 2)
                      .map((t) => [
                        `New order · #${t.id.slice(0, 8)}`,
                        "Open",
                        "sales?status=Pending",
                      ]),
                    ...(user.role === "owner"
                      ? data.stockOrders
                          .filter(
                            (order) =>
                              order.status !== "Received" &&
                              order.expectedArrival <
                                new Date().toISOString().slice(0, 10),
                          )
                          .slice(0, 2)
                          .map((order) => [
                            `Delayed stock order · ${order.poNumber}`,
                            "Delayed",
                            "inventory",
                          ])
                      : []),
                    ...data.inquiries
                      .filter((q) => q.status === "Open")
                      .slice(0, 2)
                      .map((q) => [
                        `Inquiry · ${q.subject}`,
                        "Open",
                        "feedback",
                      ]),
                  ].map(([label, count, to]) => (
                    <Link
                      key={label}
                      to={"/staff/" + to}
                      onClick={() => setNotifications(false)}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        padding: 10,
                        borderBottom: "1px solid #2A2A2F",
                      }}
                    >
                      {label}
                      <b>{count}</b>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <details className="user-menu">
              <summary>
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name || "Profile"}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      objectFit: "cover",
                      border: "1px solid #333",
                    }}
                  />
                ) : (
                  <span
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      background: "#641B33",
                      color: "#fff",
                      fontSize: 11,
                      fontWeight: 700,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {(user?.name || user?.email || "S")
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w[0]?.toUpperCase())
                      .join("") || "S"}
                  </span>
                )}
                <span className="hide-mobile">{(user?.name || user?.email || "Staff").split(" ")[0]}</span>
                <ChevronDown size={14} />
              </summary>
              <div className="card user-menu-panel">
                <Link to="/staff/profile">
                  <CircleUserRound size={16} /> My Profile
                </Link>
                <button onClick={logout}>
                  <LogOut size={16} /> Log out
                </button>
              </div>
            </details>
          </div>
        </header>
        <main className="content">
          {productEditor ? (
            <ProductEditorPage id={id} />
          ) : (
            {
              dashboard:
                user.role === "staff" ? (
                  <StaffOpsDashboard />
                ) : (
                  <StaffDashboard />
                ),
              "store-settings": <Organization />,
              products: <StaffProducts />,
              customers: <Customers />,
              sales: <Sales />,
              orders: <Sales />,
              inventory: <Inventory />,
              reports: <Reports />,
              users: <UsersPage />,
              feedback: <Feedback />,
              activity: <Activity />,
              profile: <Profile />,
            }[section] || <Navigate to="/admin/dashboard" />
          )}
        </main>
      </div>
    </div>
  )
}
function Heading({ eyebrow, title, description, action }) {
  return (
    <div className="section-head">
      <div>
        <div
          className="amber"
          style={{
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: ".18em",
            marginBottom: 8,
          }}
        >
          {eyebrow || "JACOH STEP / WORKSPACE"}
        </div>
        <h1 style={{ margin: 0 }}>{title}</h1>
        {description && (
          <p className="muted" style={{ fontSize: 13 }}>
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  )
}
function Pager({ page, setPage, total, limit = 10 }) {
  let pages = Math.max(1, Math.ceil(total / limit))
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 18,
        fontSize: 12,
      }}
      className="muted"
    >
      <span>
        Showing {total ? (page - 1) * limit + 1 : 0}–
        {Math.min(page * limit, total)} of {total}
      </span>
      <div style={{ display: "flex", gap: 6 }}>
        <button
          className="btn small"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        <span style={{ padding: 8 }}>
          Page {page} / {pages}
        </span>
        <button
          className="btn small"
          disabled={page >= pages}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  )
}
function StaffOpsDashboard() {
  const { data, navigate, variantStockStatus } = useApp()
  const cards = [
    [
      "New orders",
      data.transactions.filter((order) => order.status === "Pending").length,
      "sales?status=Pending",
      ShoppingBag,
    ],
    [
      "Orders to pack",
      data.transactions.filter(
        (order) =>
          order.channel === "online-order" &&
          adminOrderLabel(order) === "Placed",
      ).length,
      "orders?status=Placed",
      Package,
    ],
    [
      "Orders to ship",
      data.transactions.filter(
        (order) =>
          order.channel === "online-order" &&
          adminOrderLabel(order) === "Packed",
      ).length,
      "orders?status=Packed",
      Truck,
    ],
    [
      "Low-stock alerts",
      (variantStockStatus || []).filter(
        (v) => v.stock_state === "Low stock" || v.stock_state === "Out of stock",
      ).length,
      "inventory?low=1",
      AlertTriangle,
    ],
  ]
  return (
    <>
      <Heading
        title={
          <>
            TODAY'S <span className="maroon">WORK.</span>
          </>
        }
        description="Orders and stock alerts that need attention."
      />
      <div className="grid-cards">
        {cards.map(([label, value, route, Icon]) => (
          <button
            className="card metric ops-card"
            key={label}
            onClick={() => navigate(`/staff/${route}`)}
          >
            <span className="muted">{label}</span>
            <Icon size={20} />
            <strong className="value">{value}</strong>
          </button>
        ))}
      </div>
    </>
  )
}
function manilaDateKey(d) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(d))
}

function adminOrderLabel(t) {
  if (!t) return ""
  if (t.status === "Cancelled" || t.status === "Refunded") return t.status
  if (t.fulfillmentStage) return t.fulfillmentStage
  if (t.status === "Pending") return "Placed"
  if (t.status === "Processing") return "Packed"
  if (t.status === "Completed") return "Delivered"
  return t.status
}

function calcNetRevenue(data, startKey, endKey) {
  const completedAndRefunded = data.transactions.filter((t) => {
    if (!["Completed", "Refunded"].includes(t.status)) return false
    const k = manilaDateKey(t.date)
    return k >= startKey && k <= endKey
  })
  const grossSales = completedAndRefunded.reduce((n, t) => n + t.total, 0)
  const approvedRefunds = (data.refunds || [])
    .filter((r) => {
      if (r.status !== "Approved") return false
      const k = manilaDateKey(r.processedAt || r.requestedAt)
      return k >= startKey && k <= endKey
    })
    .reduce((n, r) => n + Number(r.amount || 0), 0)
  return {
    grossSales,
    approvedRefunds,
    netRevenue: grossSales - approvedRefunds,
    completedAndRefunded,
  }
}

function StaffDashboard() {
  const { data, user, navigate, orderDataLoading, orderDataError, retryOrderData } = useApp()
  const [period, setPeriod] = useState("Month")
  const [liveRefunds, setLiveRefunds] = useState(data.refunds || [])
  useEffect(() => {
    let active = true
    db.getRefunds().then((rows) => {
      if (active && rows.length) setLiveRefunds(rows)
    })
    return () => {
      active = false
    }
  }, [data.transactions.length, data.refunds])
  const liveData = {
    ...data,
    refunds: liveRefunds.length ? liveRefunds : data.refunds || [],
  }
  const now = Date.now()
  const todayKey = manilaDateKey(now)
  const days = { Today: 1, Week: 7, Month: 30 }[period]
  const startKey =
    period === "Today"
      ? todayKey
      : period === "Week"
        ? manilaDateKey(Date.now() - 6 * 86400000)
        : todayKey.slice(0, 7) + "-01"
  const {
    grossSales,
    approvedRefunds,
    netRevenue: revenue,
    completedAndRefunded: good,
  } = calcNetRevenue(liveData, startKey, todayKey)
  const items = data.transactionItems.filter((i) =>
    good.some((t) => t.id === i.transactionId),
  )
  const profit = items.reduce((n, i) => {
    let t = good.find((x) => x.id === i.transactionId)
    let refundedForTx = (liveData.refunds || [])
      .filter((r) => r.status === "Approved" && r.transactionId === t?.id)
      .reduce((s, r) => s + Number(r.amount || 0), 0)
    let netFactor =
      t && t.total > 0 ? Math.max(0, 1 - refundedForTx / t.total) : 1
    let v = data.productVariants.find((v) => v.id === i.variantId)
    let p = data.products.find((p) => p.id === v?.productId)
    return n + (i.unitPrice - (p?.costPrice || 0)) * i.qty * netFactor
  }, 0)
  const nonRefundedCount = good.filter(
    (t) =>
      t.status === "Completed" &&
      !(liveData.refunds || []).some(
        (r) => r.status === "Approved" && r.transactionId === t.id,
      ),
  ).length
  let metrics = [
    ["Revenue", money(revenue), "sales", TrendingUp],
    ["Gross profit", money(profit), "reports", ChartNoAxesCombined],
    ["Transactions", good.length, "sales", Receipt],
    [
      "Average sale",
      money(nonRefundedCount > 0 ? revenue / nonRefundedCount : 0),
      "sales",
      ShoppingBag,
    ],
    ["Items sold", items.reduce((n, i) => n + i.qty, 0), "sales", Package],
    [
      "Pending staff requests",
      data.staff.filter((s) => s.status === "pending").length,
      "users",
      UserCog,
    ],
  ]
  const chart = Array.from(
    { length: days === 1 ? 12 : days === 7 ? 7 : 10 },
    (_, i) => {
      let start =
        now -
        (days === 1
          ? (11 - i) * 7200000
          : days === 7
            ? (6 - i) * 86400000
            : (9 - i) * 3 * 86400000)
      let end =
        start + (days === 1 ? 7200000 : days === 7 ? 86400000 : 3 * 86400000)
      return {
        name:
          days === 1
            ? new Date(start).toLocaleTimeString("en-PH", { hour: "numeric" })
            : date(start).slice(0, 6),
        sales: good
          .filter(
            (t) =>
              new Date(t.date).getTime() >= start &&
              new Date(t.date).getTime() < end,
          )
          .reduce((n, t) => n + t.total, 0),
      }
    },
  )
  const byCat = data.categories.map((category) => ({
    name: category.name.split(" ")[0],
    value: items
      .filter((it) => {
        let v = data.productVariants.find((v) => v.id === it.variantId)
        return (
          data.products.find((p) => p.id === v?.productId)?.categoryId ===
          category.id
        )
      })
      .reduce((n, x) => n + x.qty, 0),
  }))
  const productUnits = {}
  items.forEach((item) => {
    const variant = data.productVariants.find((v) => v.id === item.variantId)
    if (variant)
      productUnits[variant.productId] =
        (productUnits[variant.productId] || 0) + item.qty
  })
  const topProducts = Object.entries(productUnits)
    .map(([id, units]) => ({
      product: data.products.find((p) => p.id === id),
      units,
    }))
    .sort((a, b) => b.units - a.units)
    .slice(0, 5)
  if (orderDataError && data.transactions.length === 0)
    return (
      <div className="empty">
        <p>{orderDataError}</p>
        <button className="btn" onClick={() => retryOrderData()}>
          Retry
        </button>
      </div>
    )
  if (orderDataLoading && data.transactions.length === 0)
    return (
      <div className="empty">
        <p className="muted">Loading dashboard data...</p>
      </div>
    )
  return (
    <>
      <Heading
        eyebrow="JACOH CORP / FOOTWEAR"
        title={
          <>
            YOUR STORE, <span className="maroon">AT A GLANCE.</span>
          </>
        }
        description="One team. One stock pool. Every step accounted for."
        action={
          <div className="toggle">
            {["Today", "Week", "Month"].map((p) => (
              <button
                key={p}
                className={period === p ? "selected" : ""}
                onClick={() => setPeriod(p)}
              >
                {p}
              </button>
            ))}
          </div>
        }
      />
      <div className="grid-cards">
        {metrics.map(([label, value, to, Icon]) => (
          <div
            key={label}
            className="card metric clickable"
            onClick={() => navigate("/staff/" + to)}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: 22,
              }}
            >
              <span className="muted" style={{ fontSize: 12, fontWeight: 700 }}>
                {label}
              </span>
              <Icon size={18} color="#D9822B" />
            </div>
            <div className="value">{value}</div>
            <div className="muted" style={{ fontSize: 11, marginTop: 7 }}>
              View {to} <ArrowRight size={11} style={{ display: "inline" }} />
            </div>
          </div>
        ))}
      </div>
      <AdminAttention data={data} user={user} navigate={navigate} />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,2fr) minmax(0,1fr)",
          gap: 16,
          marginTop: 20,
        }}
        className="charts"
      >
        <div className="card chart-card">
          <h3>Sales over time</h3>
          <p className="muted" style={{ fontSize: 12 }}>
            Revenue from completed & delivered orders
          </p>
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart}>
                <CartesianGrid stroke="#28282c" vertical={false} />
                <XAxis dataKey="name" stroke="#777" fontSize={10} />
                <YAxis
                  stroke="#777"
                  fontSize={10}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: "#1A1A1D",
                    border: "1px solid #333",
                    borderRadius: 8,
                  }}
                  formatter={(v) => money(v)}
                />
                <Area
                  dataKey="sales"
                  stroke="#D9822B"
                  fill="#641B33"
                  fillOpacity={0.65}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card chart-card">
          <h3>By category</h3>
          <p className="muted" style={{ fontSize: 12 }}>
            Pairs sold this {period.toLowerCase()}
          </p>
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCat} layout="vertical">
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="#aaa"
                  width={72}
                  fontSize={10}
                />
                <Tooltip
                  contentStyle={{
                    background: "#1A1A1D",
                    border: "1px solid #333",
                  }}
                />
                <Bar dataKey="value" fill="#641B33" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <DashboardBreakdowns items={items} data={data} />
      <div className="card dashboard-list" style={{ marginTop: 20 }}>
        <div className="section-head">
          <h3>Top products</h3>
          <Link className="text-link" to="/staff/products">
            View catalog
          </Link>
        </div>
        {topProducts.map(({ product, units }) => (
          <div className="task-row" key={product?.id}>
            <div className="table-product">
              <img src={product?.images[0]} alt="" />
              <span>
                <strong>{product?.name}</strong>
                <Brand
                  compact
                  name={
                    data.brands.find((b) => b.id === product?.brandId)?.name
                  }
                />
              </span>
            </div>
            <strong>{units} pairs</strong>
          </div>
        ))}
      </div>
      <div className="card" style={{ padding: 22, marginTop: 20 }}>
        <div className="section-head">
          <h3>Recent orders</h3>
          <Link className="text-link" to="/staff/sales">
            View all <ArrowRight size={13} />
          </Link>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Channel</th>
                <th>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.transactions.slice(0, 6).map((t) => (
                <tr
                  key={t.id}
                  className="clickable"
                  onClick={() => navigate("/staff/sales")}
                >
                  <td>#{t.id.slice(0, 8)}</td>
                  <td>
                    {customerName(
                      data.customers.find((c) => c.id === t.customerId),
                    ) ||
                      t.walkInName ||
                      "Walk-in"}
                  </td>
                  <td>{date(t.date)}</td>
                  <td>{nice(t.channel)}</td>
                  <td>{money(t.total)}</td>
                  <td>
                    <Status value={adminOrderLabel(t)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
function AdminAttention({ data, user, navigate }) {
  const { variantStockStatus } = useApp()
  const today = new Date().toISOString().slice(0, 10)
  const pending = data.transactions.filter(
    (t) => t.channel === "online-order" && t.status === "Pending",
  )
  const processing = data.transactions.filter(
    (t) => t.channel === "online-order" && t.status === "Processing",
  )
  const ownSales = data.transactions.filter(
    (t) => t.staffId === user.id && t.date.slice(0, 10) === today,
  )
  const low = (variantStockStatus || []).filter(
    (v) => v.stock_state === "Low stock" || v.stock_state === "Out of stock",
  )
  const openInquiries = data.inquiries.filter((q) => q.status === "Open")
  const metrics = [
    ["Orders to process", pending.length, "/staff/sales?status=Pending", Clock],
    [
      "Orders to ship",
      processing.length,
      "/staff/sales?status=Processing",
      Truck,
    ],
    ["Today's sales", ownSales.length, "/staff/sales?mine=today", Receipt],
    ["Low-stock items", low.length, "/staff/inventory?low=1", AlertTriangle],
    ["Open inquiries", openInquiries.length, "/staff/feedback", MessageSquare],
  ]
  return (
    <div style={{ marginTop: 34 }}>
      <div className="section-head">
        <div>
          <h2 style={{ margin: 0 }}>Work that needs your attention</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            The work that needs your attention right now.
          </p>
        </div>
        <div className="quick-actions">
          <button
            className="btn primary"
            onClick={() => navigate("/staff/sales?new=1")}
          >
            <Plus size={16} /> New Sale
          </button>
          <button
            className="btn"
            onClick={() => navigate("/staff/customers?add=1")}
          >
            <Users size={16} /> Add Walk-in Customer
          </button>
        </div>
      </div>
      <div className="grid-cards attention-metrics">
        {metrics.map(([label, value, to, Icon]) => (
          <button
            key={label}
            className="card metric clickable metric-button"
            onClick={() => navigate(to)}
          >
            <span className="muted">{label}</span>
            <Icon size={20} className="amber" />
            <strong className="value">{value}</strong>
          </button>
        ))}
      </div>
      <div className="attention-dashboard-grid">
        <div className="card dashboard-list">
          <div className="section-head">
            <h3>Online orders waiting for action</h3>
            <Link className="text-link" to="/staff/sales?status=Pending">
              View all
            </Link>
          </div>
          {!pending.length && <Empty text="No pending online orders." />}
          {pending.slice(0, 6).map((t) => (
            <div className="task-row" key={t.id}>
              <span>
                <strong>#{t.id.slice(0, 8)}</strong>
                <small className="muted">
                  {date(t.date)} · {money(t.total)}
                </small>
              </span>
              <button
                className="btn small"
                onClick={() => navigate(`/staff/sales?search=${t.id}`)}
              >
                Open order
              </button>
            </div>
          ))}
        </div>
        <div className="card dashboard-list">
          <div className="section-head">
            <h3>Low-stock watch</h3>
            <Link className="text-link" to="/staff/inventory?low=1">
              View inventory
            </Link>
          </div>
          {low.slice(0, 6).map((vs) => {
            const v = data.productVariants.find((item) => item.id === vs.variant_id)
            const p = data.products.find((item) => item.id === vs.product_id)
            const brandSuppliers = (data.suppliers || []).filter((s) =>
              (s.brandIds || []).includes(p?.brandId),
            )
            const sup = brandSuppliers[0]
            return (
              <div className="task-row" key={vs.variant_id}>
                <span>
                  <strong>
                    {p?.name} · EU {v?.size ?? vs.size} · {v?.color ?? vs.color}
                  </strong>
                  <small className="muted">
                    {vs.sku} · {vs.on_hand} in stock
                    {sup ? ` · ${sup.name}${sup.phone ? ` (${sup.phone})` : sup.email ? ` (${sup.email})` : ""}` : ""}
                  </small>
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className={`badge ${vs.stock_state === "Out of stock" ? "danger" : "warn"}`}>
                    {vs.stock_state === "Out of stock" ? "Out of stock" : "Low stock"}
                  </span>
                  {user.role === "owner" && (
                    <button
                      className="btn small primary"
                      onClick={() => navigate(`/staff/inventory?tab=orders&restock=${vs.variant_id}`)}
                    >
                      Restock Now
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
function DashboardBreakdowns({ items, data }) {
  const breakdown = (field) => {
    let totals = {}
    for (let i of items) {
      let v = data.productVariants.find((v) => v.id === i.variantId)
      let p = data.products.find((p) => p.id === v?.productId)
      let t = data.transactions.find((t) => t.id === i.transactionId)
      let c = data.customers.find((c) => c.id === t?.customerId)
      let key = field === "gender" ? p?.gender : c?.generation || "Other"
      totals[key] = (totals[key] || 0) + i.qty
    }
    return Object.entries(totals).map(([name, value]) => ({ name, value }))
  }
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))",
        gap: 16,
        marginTop: 20,
      }}
    >
      {[["Sales by gender", "gender", "#D9822B"]].map(
        ([title, field, color]) => (
          <div className="card chart-card" key={field}>
            <h3>{title}</h3>
            <div style={{ height: 185 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={breakdown(field)} layout="vertical">
                  <XAxis type="number" stroke="#A1A1AA" fontSize={10} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#A1A1AA"
                    width={80}
                    fontSize={11}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#1A1A1D",
                      border: "1px solid #333",
                    }}
                  />
                  <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ),
      )}
    </div>
  )
}
function Organization() {
  const { data, user, run } = useApp()
  const org = data.organization[0]
  const [tab, setTab] = useSessionState("jacoh-org-tab", "Store Profile")
  const [edit, setEdit] = useSessionState("jacoh-org-edit", false)
  const [form, setForm] = useSessionState("jacoh-draft-settings", org)
  const set = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }))
  const setting = (key, value) =>
    setForm((current) => ({
      ...current,
      settings: { ...current.settings, [key]: value },
    }))
  const save = async (event) => {
    event.preventDefault()
    await run(() => db.saveOrganization(form, user), "Store settings updated.")
    await db.log(user, `Updated ${tab}`, "Store Settings")
    clearDraft("jacoh-draft-settings")
    setEdit(false)
  }
  return (
    <>
      <Heading
        title={
          <>
            STORE <span className="maroon">SETTINGS.</span>
          </>
        }
        description="JACOH STEP store profile, payments and delivery. One shared inventory."
        action={
          <button className="btn primary" onClick={() => setEdit(!edit)}>
            <Pencil size={16} />
            {edit ? "Cancel editing" : "Edit store info"}
          </button>
        }
      />
      <div className="toggle settings-tabs">
        {["Store Profile", "Payments", "Delivery", "Receipt"].map(
          (name) => (
            <button
              key={name}
              className={tab === name ? "selected" : ""}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ),
        )}
      </div>
      <form className="card settings-panel" onSubmit={save}>
        {tab === "Store Profile" && (
          <>
            <div className="settings-identity">
              <Logo />
              <Status value={org.status} />
            </div>
            <div className="form-grid">
              {[
                ["businessName", "Business name"],
                ["name", "Name"],
                ["tagline", "Tagline"],
                ["address", "Address"],
                ["phone", "Phone"],
                ["email", "Email"],
              ].map(([key, label]) => (
                <Field key={key} label={label}>
                  <input
                    disabled={!edit}
                    value={form[key] || ""}
                    onChange={(e) => set(key, e.target.value)}
                  />
                </Field>
              ))}
            </div>
          </>
        )}
        {tab === "Payments" && (
          <div className="settings-checks">
            {[
              "Cash",
              "Cash on Delivery",
              "GCash",
              "Maya",
              "QR Ph",
            ].map((method) => (
              <label className="chip" key={method}>
                <input
                  type="checkbox"
                  disabled={!edit}
                  checked={form.settings.paymentMethods.includes(method)}
                  onChange={(e) =>
                    setting(
                      "paymentMethods",
                      e.target.checked
                        ? [...form.settings.paymentMethods, method]
                        : form.settings.paymentMethods.filter(
                            (item) => item !== method,
                          ),
                    )
                  }
                />
                {method}
              </label>
            ))}
          </div>
        )}
        {tab === "Delivery" && (
          <>
            <div className="form-grid">
              {form.settings.couriers
                .map((courier, index) => ({ courier, index }))
                .filter(({ courier }) => courier.enabled !== false)
                .map(({ courier, index }) => (
                <div className="card settings-courier" key={index}>
                  <Field label="Courier">
                    <input
                      disabled={!edit || form.slug === "jacoh-step"}
                      value={courier.name}
                      onChange={(e) =>
                        setting(
                          "couriers",
                          form.settings.couriers.map((item, i) =>
                            i === index
                              ? { ...item, name: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Field label="Shipping fee (₱)">
                    <input
                      type="number"
                      disabled={!edit}
                      value={courier.shippingFee}
                      onChange={(e) =>
                        setting(
                          "couriers",
                          form.settings.couriers.map((item, i) =>
                            i === index
                              ? { ...item, shippingFee: +e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Field label="Estimated days">
                    <input
                      type="number"
                      disabled={!edit}
                      value={courier.estimatedDays}
                      onChange={(e) =>
                        setting(
                          "couriers",
                          form.settings.couriers.map((item, i) =>
                            i === index
                              ? { ...item, estimatedDays: +e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                </div>
              ))}
            </div>
            {form.slug !== "jacoh-step" && (
              <button
                type="button"
                className="btn"
                disabled={!edit}
                onClick={() =>
                  setting("couriers", [
                    ...form.settings.couriers,
                    { name: "New courier", shippingFee: 0, estimatedDays: 3 },
                  ])
                }
              >
                <Plus size={15} />
                Add courier
              </button>
            )}
          </>
        )}
        {tab === "Receipt" && (
          <div className="form-grid">
            {[
              ["lowStockThreshold", "Low-stock threshold", "number"],
              ["freeShippingMinimum", "Free shipping minimum (₱)", "number"],
              ["currency", "Currency", "text"],
              ["receiptHeader", "Receipt header", "text"],
              ["receiptFooter", "Receipt footer", "text"],
            ].map(([key, label, type]) => (
              <Field key={key} label={label}>
                <input
                  type={type}
                  disabled={!edit}
                  value={form.settings[key] ?? ""}
                  onChange={(e) =>
                    setting(
                      key,
                      type === "number" ? +e.target.value : e.target.value,
                    )
                  }
                />
              </Field>
            ))}
            <Field label="Daily sync time">
              <input
                disabled={!edit}
                value={form.settings.dailySyncTime || "5:00 PM"}
                onChange={(e) => setting("dailySyncTime", e.target.value)}
              />
              <small className="muted">
                The sales summary is sent to the company system automatically at
                this time every day.
              </small>
            </Field>
          </div>
        )}
        <button className="btn primary settings-save" disabled={!edit}>
          Save changes
        </button>
      </form>
    </>
  )
}
function ProductFormContainer({ standalone, title, onClose, children }) {
  if (standalone)
    return (
      <>
        <Heading
          eyebrow="JACOH CORP / FOOTWEAR"
          title={title}
          description="Manage product details, photography and size/color inventory."
          action={
            <button className="btn" onClick={onClose}>
              <X size={16} /> Cancel
            </button>
          }
        />
        <div className="card product-form-page">{children}</div>
      </>
    )
  return (
    <Modal title={title} onClose={onClose} wide>
      {children}
    </Modal>
  )
}
function ProductEditorPage({ id }) {
  const { data, user, navigate } = useApp()
  if (user.role !== "owner")
    return (
      <div className="access-denied inline">
        <div className="card">
          <ShieldCheck size={32} />
          <h2>Access denied</h2>
          <p>Access denied. You do not have permission to view this page.</p>
          <Link className="btn primary" to="/admin/dashboard">
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  const product = id ? data.products.find((p) => p.id === id) : null
  if (id && !product) return <Empty text="Product not found." />
  return (
    <ProductForm
      product={product}
      standalone
      onClose={() => navigate("/staff/products")}
    />
  )
}
function ProductForm({ product, onClose, standalone = false }) {
  const { data, user, run, notify } = useApp()
  const [form, setForm] = useSessionState(`jacoh-draft-product-${product?.id || "new"}`, () =>
    product
      ? {
          ...product,
          materials: {
            upper: product.materials?.upper || "",
            lining: product.materials?.lining || "",
            outsole: product.materials?.outsole || "",
          },
          keyFeatures: product.keyFeatures || [],
          fit: product.fit || "True to size",
          care: product.care || "",
        }
      : {
          name: "",
          brandId: "b0",
          categoryId: "c0",
          gender: "Unisex",
          price: "",
          costPrice: "",
          description: "",
          materials: { upper: "", lining: "", outsole: "" },
          keyFeatures: [],
          fit: "True to size",
          care: "",
          images: [],
          status: "active",
        },
  )
  const existing = data.productVariants.filter(
    (v) => v.productId === product?.id,
  )
  const [variants, setVariants] = useState(
    existing.length
      ? existing
      : [{ size: 40, color: "Black", stockQty: 10, sku: "" }],
  )
  const [imageUrl, setImageUrl] = useState("")
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setMaterial = (key, value) =>
    setForm((current) => ({
      ...current,
      materials: { ...current.materials, [key]: value },
    }))
  const resize = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        let img = new Image()
        img.onload = () => {
          let scale = Math.min(1, 600 / Math.max(img.width, img.height))
          let canvas = document.createElement("canvas")
          canvas.width = img.width * scale
          canvas.height = img.height * scale
          canvas
            .getContext("2d")
            .drawImage(img, 0, 0, canvas.width, canvas.height)
          resolve(canvas.toDataURL("image/jpeg", 0.76))
        }
        img.onerror = reject
        img.src = reader.result
      }
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
  const files = async (fs) => {
    let imgs = await Promise.all(
      [...fs].filter((f) => f.type.startsWith("image/")).map(resize),
    )
    set("images", [...form.images, ...imgs])
  }
  const save = async (e) => {
    e.preventDefault()
    if (
      form.status === "active" &&
      (!form.materials.upper.trim() ||
        !form.materials.outsole.trim() ||
        !form.care.trim())
    )
      return notify(
        "Upper material, outsole material and care instructions are required before publishing.",
      )
    if (!form.images.length) return notify("Add at least one product photo.")
    if (+form.costPrice > +form.price)
      return notify("Cost price cannot exceed selling price.")
    if (!variants.length)
      return notify("Add at least one size and color variant.")
    if (
      new Set(variants.map((v) => `${v.size}-${v.color}`)).size !==
      variants.length
    )
      return notify("Duplicate size/color variants are not allowed.")
    if (
      existing.some(
        (v) =>
          !variants.some((x) => x.id === v.id) &&
          data.transactionItems.some((i) => i.variantId === v.id),
      )
    )
      return notify("Cannot remove a variant with transactions.")
    let p = await run(
      async () => {
        if (user.role !== "owner") throw Error("Access denied.")
        let saved = await db.saveProductRecord(
          product?.id,
          {
            ...form,
            materials: {
              upper: form.materials.upper.trim(),
              lining: form.materials.lining.trim(),
              outsole: form.materials.outsole.trim(),
            },
            keyFeatures: form.keyFeatures
              .map((feature) => feature.trim())
              .filter(Boolean)
              .slice(0, 4),
            care: form.care.trim(),
            price: +form.price,
            costPrice: +form.costPrice,
          },
          user,
        )
        for (let v of variants) {
          let sku =
            v.sku ||
            `JS-${saved.id.slice(0, 5).toUpperCase()}-${v.size}-${v.color.slice(0, 2).toUpperCase()}`
          if (v.id)
            await db.saveProductVariant(
              saved.id,
              v.id,
              {
                size: +v.size,
                color: v.color,
                stockQty: +v.stockQty,
                sku,
              },
              user,
            )
          else
            await db.saveProductVariant(
              saved.id,
              null,
              {
                size: +v.size,
                color: v.color,
                stockQty: +v.stockQty,
                sku,
              },
              user,
            )
        }
        for (let old of existing.filter(
          (v) => !variants.some((x) => x.id === v.id),
        )) {
          if (data.transactionItems.some((i) => i.variantId === old.id))
            throw Error("Cannot remove a variant with transactions.")
          await db.removeProductVariant(old.id, user)
        }
        await db.log(
          user,
          product ? "Updated product" : "Created product",
          "Products",
        )
        return saved
      },
      product ? "Product updated." : "Product created.",
    )
    if (p) onClose()
  }
  return (
    <ProductFormContainer
      standalone={standalone}
      title={product ? "Edit product" : "Add product"}
      onClose={onClose}
    >
      <form onSubmit={save}>
        <div className="form-grid">
          <Field label="Product name">
            <input
              required
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>
          <Field label="Brand">
            <select
              value={form.brandId}
              onChange={(e) => set("brandId", e.target.value)}
            >
              {data.brands.map((b) => (
                <option value={b.id}>{b.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Category">
            <select
              value={form.categoryId}
              onChange={(e) => set("categoryId", e.target.value)}
            >
              {data.categories.map((c) => (
                <option value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Gender">
            <select
              value={form.gender}
              onChange={(e) => set("gender", e.target.value)}
            >
              {["Male", "Female", "Unisex", "Kids"].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </Field>
          <Field label="Price (₱)">
            <input
              required
              type="number"
              min="1"
              value={form.price}
              onChange={(e) => set("price", e.target.value)}
            />
          </Field>
          <Field label="Cost price (₱)">
            <input
              required
              type="number"
              min="0"
              value={form.costPrice}
              onChange={(e) => set("costPrice", e.target.value)}
            />
          </Field>
          <Field label="Status">
            <select
              value={form.status}
              onChange={(e) => set("status", e.target.value)}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
        </div>
        <Field label="Description">
          <textarea
            required
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>
        <div className="divider" />
        <h3>Materials, fit & care</h3>
        <div className="form-grid">
          <Field label="Upper material">
            <input
              required={form.status === "active"}
              value={form.materials.upper}
              onChange={(e) => setMaterial("upper", e.target.value)}
            />
          </Field>
          <Field label="Lining material">
            <input
              value={form.materials.lining}
              onChange={(e) => setMaterial("lining", e.target.value)}
            />
          </Field>
          <Field label="Outsole material">
            <input
              required={form.status === "active"}
              value={form.materials.outsole}
              onChange={(e) => setMaterial("outsole", e.target.value)}
            />
          </Field>
          <Field label="Fit">
            <select
              value={form.fit}
              onChange={(e) => set("fit", e.target.value)}
            >
              {["True to size", "Runs small", "Runs large"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Key features (up to 4)">
          <div className="product-feature-fields">
            {Array.from({ length: 4 }, (_, index) => (
              <input
                key={index}
                maxLength="80"
                placeholder={`Feature ${index + 1}`}
                value={form.keyFeatures[index] || ""}
                onChange={(e) => {
                  const next = [...form.keyFeatures]
                  next[index] = e.target.value
                  set("keyFeatures", next)
                }}
              />
            ))}
          </div>
        </Field>
        <Field label="Care instructions">
          <textarea
            required={form.status === "active"}
            value={form.care}
            onChange={(e) => set("care", e.target.value)}
          />
        </Field>
        <div className="divider" />
        <h3>Product photos</h3>
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            marginBottom: 12,
          }}
        >
          {form.images.map((src, i) => (
            <div key={i} style={{ position: "relative" }}>
              <img
                src={src}
                style={{
                  width: 85,
                  height: 85,
                  objectFit: "cover",
                  borderRadius: 8,
                }}
              />
              <button
                type="button"
                className="btn small danger"
                style={{ position: "absolute", right: 0, top: 0, padding: 3 }}
                onClick={() =>
                  set(
                    "images",
                    form.images.filter((_, j) => i !== j),
                  )
                }
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            files(e.dataTransfer.files)
          }}
          className="card"
          style={{ padding: 22, textAlign: "center", marginBottom: 12 }}
        >
          <Camera size={22} style={{ margin: "auto" }} />
          <p className="muted" style={{ margin: "8px 0" }}>
            Drop photos here or choose files (resized to 600px)
          </p>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => files(e.target.files)}
          />
        </div>
        <div style={{ display: "flex", gap: 7 }}>
          <input
            placeholder="Or paste an image URL"
            style={{ flex: 1 }}
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
          />
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (imageUrl.trim()) {
                set("images", [...form.images, imageUrl.trim()])
                setImageUrl("")
              }
            }}
          >
            Add URL
          </button>
        </div>
        <div className="divider" />
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <h3>Sizes & colors</h3>
          <button
            type="button"
            className="btn small"
            onClick={() =>
              setVariants([
                ...variants,
                {
                  size:
                    form.categoryId === "c5"
                      ? 26
                      : form.gender === "Female"
                        ? 35
                        : form.gender === "Male"
                          ? 39
                          : 36,
                  color: "Black",
                  stockQty: 0,
                  sku: "",
                },
              ])
            }
          >
            <Plus size={14} /> Add variant
          </button>
        </div>
        {variants.map((v, i) => (
          <div
            key={i}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr auto",
              gap: 8,
              marginBottom: 8,
            }}
          >
            <select
              value={v.size}
              onChange={(e) =>
                setVariants(
                  variants.map((x, j) =>
                    i === j ? { ...x, size: +e.target.value } : x,
                  ),
                )
              }
            >
              {(form.categoryId === "c5"
                ? numberRange(16, 38)
                : form.gender === "Male"
                  ? EU_SIZES.Men
                  : form.gender === "Female"
                    ? EU_SIZES.Women
                    : EU_SIZES.Unisex
              ).map((s) => (
                <option value={s}>EU {s}</option>
              ))}
            </select>
            <select
              value={v.color}
              onChange={(e) =>
                setVariants(
                  variants.map((x, j) =>
                    i === j ? { ...x, color: e.target.value } : x,
                  ),
                )
              }
            >
              {db.colors.map((c) => (
                <option>{c}</option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              aria-label="Stock quantity"
              value={v.stockQty}
              onChange={(e) =>
                setVariants(
                  variants.map((x, j) =>
                    i === j ? { ...x, stockQty: e.target.value } : x,
                  ),
                )
              }
            />
            <button
              type="button"
              className="btn small danger"
              onClick={() => setVariants(variants.filter((_, j) => j !== i))}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <button
          type="submit"
          className="btn primary"
          style={{ width: "100%", marginTop: 18 }}
        >
          Save product
        </button>
      </form>
    </ProductFormContainer>
  )
}
function StaffProducts() {
  const { data, user, run, navigate } = useApp()
  const location = useLocation()
  const [search, setSearch] = useSessionState(
    "jacoh-prod-search",
    () => new URLSearchParams(location.search).get("search") || "",
  )
  const [filters, setFilters] = useSessionState("jacoh-prod-filters", {
    brand: "",
    category: "",
    gender: "",
    status: "",
  })
  const [sort, setSort] = useSessionState("jacoh-prod-sort", "Newest")
  const [page, setPage] = useSessionState("jacoh-prod-page", 1)
  const set = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }))
    setPage(1)
  }
  let products = data.products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) &&
      (!filters.brand || p.brandId === filters.brand) &&
      (!filters.category || p.categoryId === filters.category) &&
      (!filters.gender || p.gender === filters.gender) &&
      (!filters.status || p.status === filters.status),
  )
  if (sort === "Oldest")
    products.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
  else if (sort === "Name (A to Z)")
    products.sort((a, b) => a.name.localeCompare(b.name))
  else products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  return (
    <>
      <Heading
        title={
          <>
            THE <span className="maroon">COLLECTION.</span>
          </>
        }
        description={`${products.length} products · ${data.brands.length} original brands · One shared catalog`}
        action={
          user.role === "owner" && (
            <button
              className="btn primary"
              onClick={() => navigate("/staff/products/new")}
            >
              <Plus size={17} /> Add product
            </button>
          )
        }
      />
      <div className="brand-logo-filter" aria-label="Filter by brand">
        <button
          className={!filters.brand ? "selected" : ""}
          onClick={() => set("brand", "")}
        >
          All brands
        </button>
        {data.brands.map((brand) => (
          <button
            key={brand.id}
            className={filters.brand === brand.id ? "selected" : ""}
            onClick={() => set("brand", brand.id)}
          >
            <Brand compact name={brand.name} />
          </button>
        ))}
      </div>
      <div className="toolbar">
        <input
          placeholder="Search products..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
        {[
          ["brand", "All brands", data.brands.map((b) => [b.id, b.name])],
          [
            "category",
            "All categories",
            data.categories.map((c) => [c.id, c.name]),
          ],
          [
            "gender",
            "All genders",
            ["Male", "Female", "Unisex", "Kids"].map((x) => [x, x]),
          ],
          [
            "status",
            "All statuses",
            ["active", "inactive"].map((x) => [x, nice(x)]),
          ],
        ].map(([key, label, options]) => (
          <select
            key={key}
            value={filters[key]}
            onChange={(e) => set(key, e.target.value)}
          >
            <option value="">{label}</option>
            {options.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        ))}
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          {["Newest", "Oldest", "Name (A to Z)"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Brand</th>
              <th>Category</th>
              <th>Gender</th>
              <th>Variants / Sizes</th>
              <th>Price</th>
              <th>Status</th>
              {user.role === "owner" && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {products.slice((page - 1) * 10, page * 10).map((p) => {
              let variants = data.productVariants.filter(
                (v) => v.productId === p.id,
              )
              return (
                <tr key={p.id}>
                  <td>
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 11 }}
                    >
                      <img
                        src={p.images[0]}
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 7,
                          objectFit: "cover",
                        }}
                      />
                      <strong>{p.name}</strong>
                    </div>
                  </td>
                  <td>
                    <Brand
                      compact
                      name={data.brands.find((b) => b.id === p.brandId)?.name}
                    />
                  </td>
                  <td>
                    {data.categories.find((c) => c.id === p.categoryId)?.name}
                  </td>
                  <td>{p.gender}</td>
                  <td>
                    {variants.length} ·{" "}
                    {variants.length
                      ? `EU ${Math.min(...variants.map((v) => v.size))}–${Math.max(...variants.map((v) => v.size))}`
                      : "—"}
                  </td>
                  <td>
                    <strong className="amber">{money(p.price)}</strong>
                  </td>
                  <td>
                    <Status value={p.status} />
                  </td>
                  {user.role === "owner" && (
                    <td>
                      <div style={{ display: "flex", gap: 5 }}>
                        <button
                          className="btn small"
                          title="Edit"
                          onClick={() =>
                            navigate(`/staff/products/${p.id}/edit`)
                          }
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          className="btn small"
                          onClick={() =>
                            run(
                              () =>
                                db.setProductStatus(
                                  p.id,
                                  p.status === "active" ? "inactive" : "active",
                                  user,
                                ),
                              "Product status changed.",
                            )
                          }
                        >
                          {p.status === "active" ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          className="btn small danger"
                          title="Delete"
                          onClick={() => {
                            if (window.confirm(`Delete ${p.name}?`))
                              run(
                                () => db.deleteProduct(p.id, user),
                                "Product deleted.",
                              )
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
        {!products.length && <Empty text="No products match these filters." />}
      </div>
      <Pager page={page} setPage={setPage} total={products.length} />
    </>
  )
}
function Customers() {
  const { data, user, run } = useApp()
  const location = useLocation()
  const [search, setSearch] = useSessionState("jacoh-cust-search", "")
  const [status, setStatus] = useSessionState("jacoh-cust-status", "")
  const [type, setType] = useSessionState("jacoh-cust-type", "")
  const [page, setPage] = useSessionState("jacoh-cust-page", 1)
  const [detail, setDetail] = useState(null)
  const [editing, setEditing] = useSessionState("jacoh-cust-editing", false)
  const [form, setForm] = useSessionState(`jacoh-draft-cust-${detail?.id || "new"}`, {
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    address: "",
    isWalkIn: true,
    status: "active",
  })
  const customerStats = (c) => {
    const orders = data.transactions.filter(
      (t) =>
        t.customerId === c.id &&
        !String(t.recordNumber || "").startsWith("SEED-"),
    )
    return {
      orders,
      total: orders
        .filter((t) => ["Completed", "Delivered"].includes(t.status))
        .reduce((sum, t) => sum + t.total, 0),
      last: orders.sort((a, b) => new Date(b.date) - new Date(a.date))[0],
    }
  }
  const rows = data.customers
    .filter(
      (c) =>
        (customerName(c) + " " + (c.email || ""))
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!status || c.status === status) &&
        (!type || (c.type || (c.isWalkIn ? "Walk-in" : "Registered")) === type),
    )
    .sort((a, b) => {
      const aTs = new Date(customerStats(a).last?.date || a.createdAt || 0).getTime()
      const bTs = new Date(customerStats(b).last?.date || b.createdAt || 0).getTime()
      return bTs - aTs
    })
  const open = () => {
    setForm({
      firstName: "",
      lastName: "",
      phone: "",
      email: "",
      address: "",
      isWalkIn: true,
      status: "active",
    })
    setEditing(true)
  }
  useEffect(() => {
    if (new URLSearchParams(location.search).get("add") === "1") open()
  }, [location.search])
  const save = async (e) => {
    e.preventDefault()
    const result = await run(
      () => db.saveCustomerRecord(null, { ...form, type: "Walk-in" }, user),
      "Customer saved.",
    )
    if (result) setEditing(false)
  }
  return (
    <>
      <Heading
        title={
          <>
            OUR <span className="maroon">COMMUNITY.</span>
          </>
        }
        description="Customer profiles and purchase histories."
        action={
          <button className="btn primary" onClick={open}>
            <Plus size={16} /> Add walk-in customer
          </button>
        }
      />
      <div className="toolbar">
        <input
          placeholder="Search name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {["Registered", "Walk-in"].map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        {(search || status || type) && (
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setSearch("")
              setStatus("")
              setType("")
              setPage(1)
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email / Phone</th>
              <th>Location</th>
              <th>Orders</th>
              <th>Total spent</th>
              <th>Last order</th>
              <th>
                Type{" "}
                <span
                  className="table-tooltip"
                  title="Registered: has an account. Walk-in: added by admin."
                >
                  ?
                </span>
              </th>
              <th>Status</th>
              <th>View</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice((page - 1) * 10, page * 10).map((c) => {
              const stats = customerStats(c)
              return (
                <tr key={c.id}>
                  <td>
                    <strong>{customerName(c)}</strong>
                  </td>
                  <td>
                    {c.email || blank}
                    <div className="muted">{c.phone}</div>
                  </td>
                  <td>
                    {[c.address, c.city, c.province]
                      .filter(Boolean)
                      .join(", ") || blank}
                  </td>
                  <td>{stats.orders.length}</td>
                  <td>{money(stats.total)}</td>
                  <td>{stats.last ? date(stats.last.date) : blank}</td>
                  <td>
                    <Status
                      value={c.type || (c.isWalkIn ? "Walk-in" : "Registered")}
                    />
                  </td>
                  <td>
                    <Status value={c.status} />
                  </td>
                  <td>
                    <button className="btn small" onClick={() => setDetail(c)}>
                      Details
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pager page={page} setPage={setPage} total={rows.length} />
      {editing && (
        <Modal title="Add walk-in customer" onClose={() => setEditing(false)}>
          <form onSubmit={save}>
            {[
              ["firstName", "Full name"],
              ["phone", "Phone number"],
              ["email", "Email (optional)"],
              ["address", "Delivery address"],
            ].map(([key, label]) => (
              <Field key={key} label={label}>
                <input
                  required={key !== "email"}
                  type={key === "email" ? "email" : "text"}
                  value={
                    key === "firstName"
                      ? [form.firstName, form.lastName]
                          .filter(Boolean)
                          .join(" ")
                      : form[key]
                  }
                  onChange={(e) =>
                    key === "firstName"
                      ? setForm({
                          ...form,
                          firstName: e.target.value,
                          lastName: "",
                        })
                      : setForm({ ...form, [key]: e.target.value })
                  }
                />
              </Field>
            ))}
            <button className="btn primary modal-submit">
              Add walk-in customer
            </button>
          </form>
        </Modal>
      )}
      {detail && (
        <Modal wide title="Customer Details" onClose={() => setDetail(null)}>
          <h3>{customerName(detail)}</h3>
          <p className="muted">
            {detail.email || "No email"} · {detail.phone}
            <br />
            {[detail.address, detail.city, detail.province]
              .filter(Boolean)
              .join(", ")}
            <br />
            {detail.type || (detail.isWalkIn ? "Walk-in" : "Registered")}
          </p>
          <h3>Purchase history</h3>
          {data.transactions
            .filter((t) => t.customerId === detail.id)
            .map((t) => (
              <div className="card customer-order" key={t.id}>
                <span>
                  {t.recordNumber || `#${t.id.slice(0, 8)}`} · {date(t.date)}
                </span>
                <span>
                  {money(t.total)} <Status value={adminOrderLabel(t)} />
                </span>
              </div>
            ))}
        </Modal>
      )}
    </>
  )
}
function SaleForm({ close, onSaved }) {
  const { data, user, run, notify } = useApp()
  const [form, setForm] = useSessionState("jacoh-draft-walkin-form", {
    customerId: "",
    walkInName: "",
    discount: 0,
    paymentMethod: "Cash",
    notes: "",
    channel: "walk-in-sale",
  })
  const [lines, setLines] = useSessionState("jacoh-draft-walkin-lines", [{ variantId: "", qty: 1 }])
  const [productId, setProductId] = useSessionState("jacoh-draft-walkin-prod", {})
  const settings = data.organization[0].settings
  const subtotal = lines.reduce((total, line) => {
    const variant = data.productVariants.find(
      (item) => item.id === line.variantId,
    )
    const product = data.products.find((item) => item.id === variant?.productId)
    return total + productPrice(product) * line.qty
  }, 0)
  const total = Math.max(0, subtotal - (+form.discount || 0))
  const save = async (e) => {
    e.preventDefault()
    if (!lines.every((l) => l.variantId))
      return notify("Select a product and size/color for each item.")
    let t = await run(
      () =>
        db.saveSale(
          {
            ...form,
            items: lines.map((l) => ({ variantId: l.variantId, qty: +l.qty })),
          },
          user,
        ),
      "Sale saved. Stock and dashboard updated.",
    )
    if (t) {
      close()
      onSaved(t)
    }
  }
  return (
    <Modal wide title="New walk-in sale" onClose={close}>
      <form onSubmit={save}>
        <div className="form-grid">
          <Field label="Customer">
            <select
              required
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
            >
              <option value="">Select a walk-in customer</option>
              {data.customers
                .filter(
                  (c) =>
                    c.status === "active" &&
                    (c.type === "Walk-in" || c.isWalkIn),
                )
                .map((c) => (
                  <option value={c.id}>{customerName(c)}</option>
                ))}
            </select>
            {user.role === "owner" && (
              <Link className="text-link" to="/staff/customers?add=1">
                Add walk-in customer
              </Link>
            )}
          </Field>
        </div>
        <div className="divider" />
        <h3>Items</h3>
        {lines.map((line, i) => (
          <div
            className="card"
            style={{ padding: 12, marginBottom: 8 }}
            key={i}
          >
            <div className="form-grid">
              <Field label="Product">
                <select
                  value={productId[i] || ""}
                  onChange={(e) => {
                    setProductId({ ...productId, [i]: e.target.value })
                    setLines(
                      lines.map((l, j) =>
                        i === j ? { ...l, variantId: "" } : l,
                      ),
                    )
                  }}
                  required
                >
                  <option value="">Select a product</option>
                  {data.products
                    .filter((p) => p.status === "active")
                    .map((p) => (
                      <option value={p.id}>
                        {data.brands.find((b) => b.id === p.brandId)?.name} ·{" "}
                        {p.name} · {money(productPrice(p))}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="EU size / color">
                <select
                  value={line.variantId}
                  required
                  onChange={(e) =>
                    setLines(
                      lines.map((l, j) =>
                        i === j ? { ...l, variantId: e.target.value } : l,
                      ),
                    )
                  }
                >
                  <option value="">Select variant</option>
                  {data.productVariants
                    .filter((v) => v.productId === productId[i])
                    .map((v) => (
                      <option disabled={!v.stockQty} value={v.id}>
                        EU {v.size} · {v.color} · {v.stockQty} left
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Quantity">
                <input
                  type="number"
                  min="1"
                  max={
                    data.productVariants.find((v) => v.id === line.variantId)
                      ?.stockQty || 1
                  }
                  value={line.qty}
                  onChange={(e) =>
                    setLines(
                      lines.map((l, j) =>
                        i === j ? { ...l, qty: +e.target.value } : l,
                      ),
                    )
                  }
                />
              </Field>
            </div>
            <button
              type="button"
              className="text-link"
              style={{ marginTop: 8 }}
              onClick={() => setLines(lines.filter((_, j) => j !== i))}
              disabled={lines.length === 1}
            >
              Remove item
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn small"
          onClick={() => setLines([...lines, { variantId: "", qty: 1 }])}
        >
          <Plus size={15} /> Add another item
        </button>
        <div className="divider" />
        <div className="form-grid">
          <Field label="Discount (₱)">
            <input
              type="number"
              min="0"
              max={subtotal}
              value={form.discount}
              onChange={(e) => setForm({ ...form, discount: e.target.value })}
            />
          </Field>
          <Field label="Payment method">
            <select
              value={form.paymentMethod}
              onChange={(e) =>
                setForm({ ...form, paymentMethod: e.target.value })
              }
            >
              {["Cash", "GCash", "Maya", "QR Ph"].map((x) => (
                <option>{x}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Order notes">
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </Field>
        <div className="card" style={{ padding: 16, margin: "16px 0" }}>
          <div>Subtotal: {money(subtotal)}</div>
          <div>Discount: -{money(form.discount)}</div>
          <h3 style={{ margin: "10px 0 0" }}>
            Total: {money(Math.max(0, subtotal - (+form.discount || 0)))}
          </h3>
        </div>
        <button className="btn primary" style={{ width: "100%" }}>
          Save
        </button>
      </form>
    </Modal>
  )
}
function ReceiptView({
  transaction: requestedTransaction,
  close,
  customerView = false,
}) {
  const { data, user } = useApp()
  const storedTransaction = data.transactions.find(
    (entry) => entry.id === requestedTransaction.id,
  )
  const transaction = storedTransaction || requestedTransaction
  const canView =
    !customerView ||
    (user?.role === "customer" &&
      storedTransaction?.customerId === user.id &&
      storedTransaction.channel === "online-order" &&
      ["Delivered", "Completed"].includes(storedTransaction.status))
  const organization = data.organization[0]
  const settings = organization.settings
  const items = data.transactionItems.filter(
    (i) => i.transactionId === transaction.id,
  )
  const customer = data.customers.find((c) => c.id === transaction.customerId)
  const staff = data.staff.find((s) => s.id === transaction.staffId)
  const receiptNumber = `JS-${transaction.id.toUpperCase().slice(0, 10)}`
  const saleDate = new Date(transaction.date)
  const isOnline = transaction.channel === "online-order"
  useEffect(() => {
    if (!canView) return
    const onKeyDown = (event) => {
      if (event.key === "Escape") close()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [canView, close])
  if (!canView) return null
  return createPortal(
    <div
      className={`receipt-backdrop${customerView ? " customer-receipt" : ""}`}
      style={{ zIndex: 10000 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      {customerView && (
        <div className="customer-print-message">
          Printing is available from the store
        </div>
      )}
      <div
        className="receipt-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-title"
      >
        <div
          id={customerView ? undefined : "print-receipt"}
          className="receipt-paper"
        >
          <header className="receipt-brand">
            <div className="receipt-logo" aria-label="JACOH STEP">
              <LogoMark small />
              <span>
                <b>JACOH</b>
                <small>STEP</small>
              </span>
            </div>
            <strong>{organization.name}</strong>
            <span>{organization.businessName}</span>
            <span>{organization.tagline}</span>
            <span>{organization.address}</span>
            <span>{organization.phone}</span>
            <p>{settings.receiptHeader}</p>
          </header>

          <div className="receipt-rule" />
          <h2 id="receipt-title">SALES RECEIPT</h2>
          <div className="receipt-details">
            <span>Receipt no.</span>
            <strong>{receiptNumber}</strong>
            <span>Date</span>
            <strong>
              {saleDate.toLocaleDateString("en-PH", {
                month: "short",
                day: "2-digit",
                year: "numeric",
              })}
            </strong>
            <span>Time</span>
            <strong>
              {saleDate.toLocaleTimeString("en-PH", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </strong>
            <span>Channel</span>
            <strong>{isOnline ? "Online order" : "Walk-in sale"}</strong>
            <span>Handled by</span>
            <strong>{staff?.name || "Online Store"}</strong>
            <span>Customer</span>
            <strong>
              {customer
                ? customerName(customer)
                : transaction.walkInName || "Walk-in"}
            </strong>
          </div>

          <div className="receipt-rule" />
          <table className="receipt-items">
            <thead>
              <tr>
                <th>Qty / Item</th>
                <th>Unit</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const variant = data.productVariants.find(
                  (entry) => entry.id === item.variantId,
                )
                const product = data.products.find(
                  (entry) => entry.id === variant?.productId,
                )
                const brand = data.brands.find(
                  (entry) => entry.id === product?.brandId,
                )
                return (
                  <tr key={item.id}>
                    <td>
                      <b>
                        {item.qty} × {brand?.name || "JACOH STEP"}
                      </b>
                      <span>{product?.name || "Product"}</span>
                      <small>
                        EU {variant?.size || "—"} / {variant?.color || "—"}
                      </small>
                    </td>
                    <td>{money(item.unitPrice)}</td>
                    <td>{money(item.qty * item.unitPrice)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          <div className="receipt-rule" />
          <div className="receipt-totals">
            <span>Subtotal</span>
            <span>{money(transaction.subtotal)}</span>
            <span>Discount</span>
            <span>-{money(transaction.discount)}</span>
            {isOnline && (
              <>
                <span>Shipping fee</span>
                <span>{money(transaction.shippingFee)}</span>
              </>
            )}
            <strong>TOTAL</strong>
            <strong>{money(transaction.total)}</strong>
          </div>
          <div className="receipt-details receipt-payment">
            <span>Payment</span>
            <strong>{transaction.paymentMethod}</strong>
          </div>

          {isOnline && (
            <>
              <div className="receipt-rule" />
              <section className="receipt-delivery">
                <strong>DELIVERY DETAILS</strong>
                <span>
                  {[
                    transaction.deliveryAddress,
                    transaction.deliveryCity,
                    transaction.deliveryProvince,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
                <span>Courier: {transaction.courier || "Pending"}</span>
                <span>
                  Tracking: {transaction.trackingNumber || "Not yet assigned"}
                </span>
              </section>
            </>
          )}

          <div className="receipt-rule" />
          <footer className="receipt-footer">
            <p>{settings.receiptFooter}</p>
            <strong>Thank you for shopping at JACOH STEP</strong>
            <ReceiptBarcode value={receiptNumber} />
            <small>{receiptNumber}</small>
          </footer>
        </div>
        <div className="receipt-actions">
          {!customerView && (
            <button
              className="btn primary"
              onClick={() => window.print()}
              autoFocus
            >
              <Printer size={16} /> Print
            </button>
          )}
          <button className="btn" onClick={close}>
            <X size={16} /> Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
function ReceiptBarcode({ value }) {
  let cursor = 4
  const bars = []
  ;[...value].forEach((character, characterIndex) => {
    const code = character.charCodeAt(0)
    for (let bit = 0; bit < 7; bit += 1) {
      const width = (code >> bit) & 1 ? 2.4 : 1.2
      bars.push({ x: cursor, width, key: `${characterIndex}-${bit}` })
      cursor += width + 1.1
    }
    cursor += 1.4
  })
  return (
    <svg
      className="receipt-barcode"
      viewBox={`0 0 ${cursor + 4} 44`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Barcode for receipt ${value}`}
    >
      {bars.map((bar, index) =>
        index % 2 === 0 ? (
          <rect
            key={bar.key}
            x={bar.x}
            y="2"
            width={bar.width}
            height="40"
            fill="#000"
          />
        ) : null,
      )}
    </svg>
  )
}
function OrderSummaryView({ transaction: requestedTransaction, close }) {
  const { data, user } = useApp()
  const transaction = data.transactions.find(
    (entry) => entry.id === requestedTransaction.id,
  )
  const summaryStatuses = [
    "Pending",
    "Processing",
    "Shipped",
    "Cancelled",
    "Voided",
    "Refunded",
  ]
  const canView =
    user?.role === "customer" &&
    transaction?.customerId === user.id &&
    transaction.channel === "online-order" &&
    summaryStatuses.includes(transaction.status)
  const customer = data.customers.find(
    (entry) => entry.id === transaction?.customerId,
  )
  const items = data.transactionItems
    .filter((entry) => entry.transactionId === transaction?.id)
    .map((item) => {
      const variant = data.productVariants.find(
        (entry) => entry.id === item.variantId,
      )
      const product = data.products.find(
        (entry) => entry.id === variant?.productId,
      )
      const brand = data.brands.find((entry) => entry.id === product?.brandId)
      return { item, variant, product, brand }
    })
  const stopped = ["Cancelled", "Voided", "Refunded"].includes(
    transaction?.status,
  )
  const reason = transaction?.cancelReason || transaction?.voidReason
  const progressIndex = {
    Pending: 0,
    Processing: 1,
    Shipped: 2,
    Delivered: 3,
  }[transaction?.status]
  const settings = data.organization[0].settings
  const freeShipping =
    transaction && Number(transaction.shippingFee || 0) === 0

  useEffect(() => {
    if (!canView) return
    const onKeyDown = (event) => {
      if (event.key === "Escape") close()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [canView, close])

  if (!canView) return null

  return (
    <div
      className="modal-backdrop order-summary-backdrop customer-receipt"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="customer-print-message">
        Printing is available from the store
      </div>
      <aside
        className="order-summary-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-summary-title"
      >
        <header className="order-summary-header">
          <div>
            <span className="order-summary-kicker">Your order</span>
            <h2 id="order-summary-title">Order summary</h2>
            <p>
              Order no. <strong>#{transaction.id.slice(0, 8)}</strong>
            </p>
            <p className="muted">{datetime(transaction.date)}</p>
          </div>
          <Status value={adminOrderLabel(transaction)} />
        </header>

        <section className="order-summary-section">
          {stopped ? (
            <div className="order-summary-stopped">
              <Status value={adminOrderLabel(transaction)} />
              <div>
                <strong>{transaction.status} order</strong>
                <p>{reason || "No reason provided."}</p>
              </div>
            </div>
          ) : (
            <div className="order-summary-progress">
              {["Order Placed", "Processing", "Shipped", "Delivered"].map(
                (step, index) => (
                  <div
                    className={
                      "order-summary-step " +
                      (index < progressIndex
                        ? "complete"
                        : index === progressIndex
                          ? "current"
                          : "")
                    }
                    key={step}
                  >
                    <span>
                      {index < progressIndex ? <Check size={14} /> : index + 1}
                    </span>
                    <small>{step}</small>
                  </div>
                ),
              )}
            </div>
          )}
        </section>

        <section className="order-summary-section">
          <div className="order-summary-section-title">
            <Package size={18} />
            <h3>Items</h3>
          </div>
          <div className="order-summary-items">
            {items.map(({ item, variant, product, brand }) => (
              <div className="order-summary-item" key={item.id}>
                <img
                  src={product?.images[0]}
                  alt={product?.name || "Ordered product"}
                />
                <div>
                  <Brand compact name={brand?.name} />
                  <strong>{product?.name || "Product"}</strong>
                  <span className="muted">
                    EU {variant?.size || "—"} · {variant?.color || "—"}
                  </span>
                  <span className="muted">
                    Quantity {item.qty} · {money(item.unitPrice)} each
                  </span>
                </div>
                <strong>{money(item.qty * item.unitPrice)}</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="order-summary-section">
          <div className="order-summary-section-title">
            <MapPin size={18} />
            <h3>Delivery details</h3>
          </div>
          <dl className="order-summary-details">
            <dt>Name</dt>
            <dd>{customerName(customer)}</dd>
            <dt>Contact number</dt>
            <dd>{transaction.contactNumber || customer?.phone || "—"}</dd>
            <dt>Address</dt>
            <dd>
              {[
                transaction.deliveryAddress,
                transaction.deliveryCity,
                transaction.deliveryProvince,
              ]
                .filter(Boolean)
                .join(", ") || "—"}
            </dd>
            <dt>Courier</dt>
            <dd>{transaction.courier || "Not yet assigned"}</dd>
            <dt>Tracking number</dt>
            <dd>{transaction.trackingNumber || "Not yet assigned"}</dd>
          </dl>
        </section>

        <section className="order-summary-section">
          <div className="order-summary-section-title">
            <CreditCard size={18} />
            <h3>Payment details</h3>
          </div>
          <dl className="order-summary-payment">
            <dt>Payment method</dt>
            <dd>{transaction.paymentMethod}</dd>
            <dt>Subtotal</dt>
            <dd>{money(transaction.subtotal)}</dd>
            <dt>Discount</dt>
            <dd>-{money(transaction.discount)}</dd>
            <dt>Shipping fee</dt>
            <dd className={freeShipping ? "amber" : ""}>
              {freeShipping ? "FREE" : money(transaction.shippingFee)}
            </dd>
            <dt className="order-summary-total">Total</dt>
            <dd className="order-summary-total">{money(transaction.total)}</dd>
          </dl>
        </section>

        <div className="order-summary-note">
          This is not a final receipt. A receipt is available after the order is completed.
        </div>

        <button className="btn order-summary-close" onClick={close}>
          <X size={16} /> Close
        </button>
      </aside>
    </div>
  )
}
function OrderDetail({ transaction, close }) {
  const { data, user, run, notify } = useApp()
  const [action, setAction] = useState("")
  const [reason, setReason] = useState("")
  const [courier, setCourier] = useState(
    transaction.courier || data.organization[0].settings.couriers[0].name,
  )
  const [trackingNumber, setTrackingNumber] = useState(
    transaction.trackingNumber || "",
  )
  const [receipt, setReceipt] = useState(false)
  const [refundOpen, setRefundOpen] = useState(false)
  const [refundAmount, setRefundAmount] = useState(String(transaction.total || ""))
  const [refundReason, setRefundReason] = useState("")
  const [liveRefund, setLiveRefund] = useState(null)
  const [refundBusy, setRefundBusy] = useState(false)
  const [staffNote, setStaffNote] = useState("")
  const t =
    data.transactions.find((x) => x.id === transaction.id) || transaction
  useEffect(() => {
    let active = true
    db.getRefundForTransaction(t.id).then((r) => {
      if (active) setLiveRefund(r)
    })
    return () => {
      active = false
    }
  }, [t.id, data.refunds])
  const txKey = String(t.id || "").toLowerCase().trim()
  const orderRefund =
    liveRefund ||
    (data.refunds || [])
      .filter(
        (r) => String(r.transactionId || "").toLowerCase().trim() === txKey,
      )
      .sort((a, b) => new Date(b.requestedAt) - new Date(a.requestedAt))[0]
  const items = data.transactionItems.filter((i) => i.transactionId === t.id)
  const history = data.orderStatusHistory
    .filter((h) => h.transactionId === t.id)
    .sort((a, b) => new Date(a.date) - new Date(b.date))
  const stage = adminOrderLabel(t)
  const next = {
    Placed: "Packed",
    Packed: "Shipped",
    Shipped: "Out for Delivery",
    "Out for Delivery": "Delivered",
  }[stage]
  const allowedCancel = ["Placed", "Packed"].includes(stage)
  const confirm = async (e) => {
    e.preventDefault()
    let result = await run(
      () =>
        action === "Cancelled"
          ? db.cancelOrder(t.id, reason)
          : action === "Shipped"
            ? db.advanceOrderStage(
                t.id,
                "Shipped",
                courier,
                trackingNumber.trim() || null,
              )
            : db.changeOrder(t.id, action, user, reason, courier),
      `Order marked ${action}.`,
    )
    if (result !== null) {
      setAction("")
      setReason("")
    }
  }
  return (
    <>
      <Modal
        wide
        title={
          (t.channel === "online-order" ? "Order " : "Sale ") +
          (t.recordNumber || `#${t.id.slice(0, 8)}`)
        }
        onClose={close}
      >
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            marginBottom: 18,
          }}
        >
          <Status value={adminOrderLabel(t)} />
          <span className="muted">
            {datetime(t.date)} · {nice(t.channel)}
          </span>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <h3>Customer & delivery</h3>
          <p>
            {customerName(data.customers.find((c) => c.id === t.customerId)) ||
              t.walkInName ||
              "Walk-in customer"}
            <br />
            <span className="muted">
              {t.contactNumber || "No phone"}
              <br />
              {[t.deliveryAddress, t.deliveryCity, t.deliveryProvince]
                .filter(Boolean)
                .join(", ") || "In-store pickup"}
            </span>
          </p>
          {t.courier && (
            <p>
              <Truck size={14} style={{ display: "inline" }} /> {t.courier} ·{" "}
              {t.trackingNumber || "Tracking pending"}
            </p>
          )}
        </div>
        <h3 style={{ marginTop: 22 }}>Items</h3>
        {items.map((i) => {
          let v = data.productVariants.find((v) => v.id === i.variantId)
          let p = data.products.find((p) => p.id === v?.productId)
          return (
            <div
              className="card"
              key={i.id}
              style={{
                padding: 10,
                display: "flex",
                gap: 12,
                marginBottom: 8,
                alignItems: "center",
              }}
            >
              <img
                src={p?.images[0]}
                style={{
                  width: 64,
                  height: 64,
                  objectFit: "cover",
                  borderRadius: 7,
                }}
              />
              <div style={{ flex: 1 }}>
                <Brand
                  compact
                  name={data.brands.find((b) => b.id === p?.brandId)?.name}
                />
                <div>
                  {p?.name} · EU {v?.size} · {v?.color}
                </div>
                <small className="muted">Qty {i.qty}</small>
              </div>
              <strong>{money(i.unitPrice * i.qty)}</strong>
            </div>
          )
        })}
        <div className="card" style={{ padding: 17, marginTop: 15 }}>
          <div>
            Subtotal <span style={{ float: "right" }}>{money(t.subtotal)}</span>
          </div>
          <div>
            Discount{" "}
            <span style={{ float: "right" }}>-{money(t.discount)}</span>
          </div>
          <div>
            Shipping{" "}
            <span style={{ float: "right" }}>{money(t.shippingFee)}</span>
          </div>
          <div className="divider" />
          <h3>
            Total <span style={{ float: "right" }}>{money(t.total)}</span>
          </h3>
          <span className="muted">
            {t.paymentMethod} · {t.notes || "No notes"}
          </span>
        </div>
        {t.channel === "online-order" && (
          <>
            <h3 style={{ marginTop: 24 }}>Tracking timeline</h3>
            {(() => {
              const steps = ["Placed", "Packed", "Shipped", "Delivered"]
              const cur = adminOrderLabel(t)
              const curIdx = steps.indexOf(cur)
              return steps.map((x, i) => (
                <div
                  key={x}
                  className="progress-line"
                  style={{ opacity: curIdx >= 0 && i <= curIdx ? 1 : 0.35 }}
                >
                  <strong>{x}</strong>
                  {x === "Shipped" &&
                    ["Shipped", "Delivered"].includes(cur) &&
                    (t.courier || t.trackingNumber) && (
                      <div className="muted">
                        {t.courier}
                        {t.trackingNumber ? ` · ${t.trackingNumber}` : ""}
                      </div>
                    )}
                </div>
              ))
            })()}
          </>
        )}
        <h3 style={{ marginTop: 24 }}>Status history</h3>
        {history.map((h) => (
          <div className="progress-line" key={h.id}>
            <b>
              {h.note?.startsWith("Refund ")
                ? h.note.split(":")[0]
                : h.note?.match(/Stage moved to (Placed|Packed|Shipped|Delivered)/)?.[1] ||
                  adminOrderLabel({ status: h.status })}
            </b>{" "}
            <span className="muted">· {datetime(h.date)}</span>
            <div className="muted">
              {h.changedByRole === "customer"
                ? "Customer"
                : data.staff.find((s) => s.id === h.changedByStaffId)?.name ||
                  "System"}{" "}
              · {roleLabel(h.changedByRole)} · {h.note}
            </div>
          </div>
        ))}
        <div
          style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 22 }}
        >
          {t.channel === "online-order" &&
            ["Processing", "Shipped", "Delivered"].includes(t.status) && (
              <button className="btn" onClick={() => setReceipt(true)}>
                <Receipt size={16} /> Print receipt for parcel
              </button>
            )}
          {next && (
            <button className="btn primary" onClick={() => setAction(next)}>
              Mark as {next} <ArrowRight size={16} />
            </button>
          )}
          {allowedCancel && (
            <button
              className="btn danger"
              onClick={() => setAction("Cancelled")}
            >
              Cancel
            </button>
          )}
          {t.status === "Completed" &&
            !["Pending", "Approved"].includes(orderRefund?.status) &&
            ((user.role === "owner" && t.channel === "walk-in-sale") ||
              (user.role !== "owner" && t.channel === "online-order")) && (
              <button
                className="btn danger"
                onClick={() => {
                  setRefundAmount(String(t.total || ""))
                  setRefundReason("")
                  setRefundOpen(true)
                }}
              >
                {user.role === "owner" ? "Refund" : "Log customer request"}
              </button>
            )}
          {orderRefund && (
            <div style={{ width: "100%", marginTop: 10 }}>
              <strong>
                Refund ({orderRefund.status}
                {orderRefund.status === "Pending" && !orderRefund.forwardedAt
                  ? " — not yet forwarded"
                  : ""}
                )
              </strong>
              : {money(orderRefund.amount)} — {orderRefund.reason}
              {orderRefund.staffNote && (
                <div style={{ marginTop: 4 }}>
                  <strong>Staff note:</strong> {orderRefund.staffNote}
                </div>
              )}
              {orderRefund.status === "Pending" &&
                !orderRefund.forwardedAt &&
                user.role !== "owner" && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <input
                      placeholder="Staff note (required)"
                      value={staffNote}
                      onChange={(e) => setStaffNote(e.target.value)}
                    />
                    <button
                      className="btn primary small"
                      disabled={refundBusy || !staffNote.trim()}
                      onClick={async () => {
                        setRefundBusy(true)
                        try {
                          const res = await run(
                            () => db.forwardRefund(orderRefund.id, staffNote),
                            "Refund forwarded to owner.",
                          )
                          if (res !== null) {
                            const r = await db.getRefundForTransaction(t.id)
                            setLiveRefund(r)
                            setStaffNote("")
                          }
                        } finally {
                          setRefundBusy(false)
                        }
                      }}
                    >
                      Forward to Owner
                    </button>
                  </div>
                )}
              {orderRefund.status === "Pending" &&
                orderRefund.forwardedAt &&
                user.role === "owner" && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button
                      className="btn primary small"
                      disabled={refundBusy}
                      onClick={async () => {
                        setRefundBusy(true)
                        try {
                          const res = await run(
                            () => db.decideRefund(orderRefund.id, true),
                            "Refund approved.",
                          )
                          if (res !== null) {
                            const r = await db.getRefundForTransaction(t.id)
                            setLiveRefund(r)
                          }
                        } finally {
                          setRefundBusy(false)
                        }
                      }}
                    >
                      Approve
                    </button>
                    <button
                      className="btn danger small"
                      disabled={refundBusy}
                      onClick={async () => {
                        setRefundBusy(true)
                        try {
                          const res = await run(
                            () => db.decideRefund(orderRefund.id, false),
                            "Refund rejected.",
                          )
                          if (res !== null) {
                            const r = await db.getRefundForTransaction(t.id)
                            setLiveRefund(r)
                          }
                        } finally {
                          setRefundBusy(false)
                        }
                      }}
                    >
                      Reject
                    </button>
                  </div>
                )}
            </div>
          )}
        </div>
      </Modal>
      {refundOpen && (
        <Modal
          title={user.role === "owner" ? "Refund" : "Log customer request"}
          onClose={() => setRefundOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const isOwner = user.role === "owner"
              const res = await run(
                () =>
                  isOwner
                    ? db.ownerRefund(t.id, refundAmount, refundReason)
                    : db.requestRefund(t.id, refundAmount, refundReason),
                isOwner ? "Order refunded." : "Refund requested.",
              )
              if (res !== null) {
                const r = await db.getRefundForTransaction(t.id)
                setLiveRefund(r)
                setRefundOpen(false)
                setRefundReason("")
              }
            }}
          >
            <Field label="Amount">
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={t.total}
                required
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
              />
            </Field>
            <Field label="Reason (required)">
              <textarea
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
              />
            </Field>
            <button
              className="btn primary"
              style={{ marginTop: 18, width: "100%" }}
            >
              {user.role === "owner" ? "Confirm Refund" : "Submit Refund Request"}
            </button>
          </form>
        </Modal>
      )}
      {action && (
        <Modal title={"Confirm " + action} onClose={() => setAction("")}>
          <form onSubmit={confirm}>
            <p className="muted">
              {action === "Shipped"
                ? "Select the courier and generate tracking."
                : `Change order status to ${action}?`}
            </p>
            {action === "Shipped" && (
              <>
                <Field label="Courier">
                  <select
                    value={courier}
                    onChange={(e) => setCourier(e.target.value)}
                  >
                    {data.organization[0].settings.couriers.filter((c) => c.enabled !== false).map((c) => (
                      <option>{c.name}</option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Tracking number"
                  error={
                    !/^[A-Za-z0-9-]{6,30}$/.test(trackingNumber.trim())
                      ? "Tracking number is required to mark an order as Shipped."
                      : ""
                  }
                >
                  <input
                    required
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="e.g. TRK-TEST-1"
                  />
                </Field>
              </>
            )}
            {action === "Cancelled" && (
              <Field label="Reason (required)">
                <textarea
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            )}
            <button
              className="btn primary"
              style={{ marginTop: 18, width: "100%" }}
            >
              Confirm {action}
            </button>
          </form>
        </Modal>
      )}
      {receipt && (
        <ReceiptView transaction={t} close={() => setReceipt(false)} />
      )}
    </>
  )
}
function Sales() {
  const { data } = useApp()
  const location = useLocation()
  const isOrders = location.pathname.includes("/orders")
  const pfx = isOrders ? "jacoh-orders" : "jacoh-sales"
  const params = new URLSearchParams(location.search)
  const [search, setSearch] = useSessionState(`${pfx}-search`, () => params.get("search") || "")
  const [status, setStatus] = useSessionState(`${pfx}-status`, () => params.get("status") || "")
  const [courier, setCourier] = useSessionState(`${pfx}-courier`, "")
  const [payment, setPayment] = useSessionState(`${pfx}-payment`, "")
  const [from, setFrom] = useSessionState(`${pfx}-from`, "")
  const [page, setPage] = useSessionState(`${pfx}-page`, 1)
  const [detail, setDetail] = useState(null)
  const [create, setCreate] = useState(
    () => !isOrders && params.get("new") === "1",
  )
  const [receipt, setReceipt] = useState(null)
  const rows = data.transactions
    .filter((transaction) => {
      const customer = data.customers.find(
        (item) => item.id === transaction.customerId,
      )
      return (
        transaction.channel === (isOrders ? "online-order" : "walk-in-sale") &&
        (transaction.recordNumber + " " + customerName(customer))
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!from || transaction.date.slice(0, 10) >= from) &&
        (!status || adminOrderLabel(transaction) === status) &&
        (!courier || transaction.courier === courier) &&
        (!payment || transaction.paymentMethod === payment)
      )
    })
    .sort((a, b) => {
      const dDiff = new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
      if (dDiff !== 0) return dDiff
      const cDiff = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      if (cDiff !== 0) return cDiff
      return String(b.recordNumber || "").localeCompare(String(a.recordNumber || ""))
    })
  const itemCount = (transaction) =>
    data.transactionItems
      .filter((item) => item.transactionId === transaction.id)
      .reduce((sum, item) => sum + item.qty, 0)
  const statusLabel = (value) => value
  return (
    <>
      <Heading
        title={
          <>
            EVERY{" "}
            <span className="maroon">
              {isOrders ? "ORDER" : "SALE"} COUNTS.
            </span>
          </>
        }
        description={
          isOrders
            ? "Manage and track online orders."
            : "Record and review walk-in sales."
        }
        action={
          !isOrders && (
            <button className="btn primary" onClick={() => setCreate(true)}>
              <Plus size={16} /> New walk-in sale
            </button>
          )
        }
      />
      <div className="toolbar">
        <input
          placeholder={
            isOrders ? "Order ID or customer" : "Sale ID or customer"
          }
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
        />
        <input
          type="date"
          value={from}
          onChange={(event) => {
            setFrom(event.target.value)
            setPage(1)
          }}
        />
        {isOrders ? (
          <>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              <option value="Pending">Pending</option>
              {["Placed", "Packed", "Shipped", "Delivered", "Cancelled", "Refunded"].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              value={courier}
              onChange={(event) => setCourier(event.target.value)}
            >
              <option value="">All couriers</option>
              {data.organization[0].settings.couriers.filter((c) => c.enabled !== false).map((item) => (
                <option key={item.name}>{item.name}</option>
              ))}
            </select>
          </>
        ) : (
          <select
            value={payment}
            onChange={(event) => setPayment(event.target.value)}
          >
            <option value="">All payment methods</option>
            {["Cash", "GCash", "Maya", "QR Ph"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        )}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {isOrders ? (
                <>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Courier</th>
                  <th>Tracking number</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Total</th>
                  <th>Action</th>
                </>
              ) : (
                <>
                  <th>Sale</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Items</th>
                  <th>Payment</th>
                  <th>Total</th>
                  <th>Action</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.slice((page - 1) * 12, page * 12).map((transaction) => {
              const customer = data.customers.find(
                (item) => item.id === transaction.customerId,
              )
              return (
                <tr key={transaction.id}>
                  <td>
                    <strong>{transaction.recordNumber}</strong>
                  </td>
                  <td>
                    {customerName(customer) ||
                      transaction.walkInName ||
                      "Walk-in"}
                  </td>
                  <td>{date(transaction.date)}</td>
                  {isOrders ? (
                    <>
                      <td>{transaction.courier || blank}</td>
                      <td>{transaction.trackingNumber || blank}</td>
                      <td className="payment-cell">
                        {transaction.paymentMethod}
                      </td>
                      <td>
                        <Status value={adminOrderLabel(transaction)} />
                      </td>
                      <td>{money(transaction.total)}</td>
                    </>
                  ) : (
                    <>
                      <td>{itemCount(transaction)}</td>
                      <td className="payment-cell">
                        {transaction.paymentMethod}
                      </td>
                      <td>{money(transaction.total)}</td>
                    </>
                  )}
                  <td>
                    <button
                      className="btn small"
                      onClick={() => setDetail(transaction)}
                    >
                      View <ChevronRight size={14} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!rows.length && (
          <Empty
            text={`No ${isOrders ? "orders" : "sales"} match your filters.`}
          />
        )}
      </div>
      <Pager page={page} setPage={setPage} total={rows.length} limit={12} />
      {create && (
        <SaleForm close={() => setCreate(false)} onSaved={setReceipt} />
      )}{" "}
      {detail && (
        <OrderDetail transaction={detail} close={() => setDetail(null)} />
      )}{" "}
      {receipt && (
        <ReceiptView transaction={receipt} close={() => setReceipt(null)} />
      )}
    </>
  )
}
function Inventory() {
  const { data, user, run, navigate, variantStockStatus } = useApp()
  const location = useLocation()
  const searchParams = new URLSearchParams(location.search)
  const initialTab = searchParams.get("tab") === "orders" && user.role === "owner" ? "Stock orders" : "Inventory list"
  const [tab, setTab] = useSessionState("jacoh-inv-tab", initialTab)
  const [restockVariantId, setRestockVariantId] = useState(() => searchParams.get("restock") || "")
  const [filters, setFilters] = useSessionState("jacoh-inv-filters", {
    search: "",
    brand: "",
    category: "",
    gender: "",
    size: "",
    color: "",
    supplier: "",
    state: "",
  })
  const [selected, setSelected] = useState(null)
  const [lotsVariant, setLotsVariant] = useState(null)
  const [lotsRows, setLotsRows] = useState([])
  const [adjust, setAdjust] = useSessionState("jacoh-draft-adjust", {
    qty: 1,
    note: "",
    supplierId: "s0",
    courier: "J&T Express",
    deliveryStatus: "Received",
  })
  const [create, setCreate] = useSessionState("jacoh-inv-create", () => Boolean(searchParams.get("restock") && user.role === "owner"))
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const restockId = params.get("restock")
    if (params.get("tab") === "orders" && user.role === "owner") {
      setTab("Stock orders")
    }
    if (restockId && user.role === "owner") {
      setRestockVariantId(restockId)
      setCreate(true)
      navigate("/staff/inventory?tab=orders", { replace: true })
    }
  }, [location.search, user.role, navigate])
  const threshold = data.organization[0].settings.lowStockThreshold
  const stockStatusByVariant = new Map(
    (variantStockStatus || []).map((row) => [row.variant_id, row]),
  )
  const globalLowCount = (variantStockStatus || []).filter(
    (r) => r.stock_state === "Low stock",
  ).length
  const globalOutCount = (variantStockStatus || []).filter(
    (r) => r.stock_state === "Out of stock",
  ).length
  const stockStateFor = (variant) =>
    stockStatusByVariant.get(variant.id)?.stock_state ||
    (variant.stockQty === 0
      ? "Out of stock"
      : variant.stockQty <= threshold
        ? "Low stock"
        : "In stock")
  const availableSizes =
    filters.gender === "Male"
      ? EU_SIZES.Men
      : filters.gender === "Female"
        ? EU_SIZES.Women
        : filters.gender === "Unisex"
          ? EU_SIZES.Unisex
          : numberRange(16, 47)
  const supplyFor = (variant) => {
    const product = data.products.find((item) => item.id === variant.productId)
    const latest = [...data.stockMovements]
      .filter((item) => item.variantId === variant.id && item.supplierId)
      .sort((x, y) => new Date(y.date) - new Date(x.date))[0]
    const supplier =
      data.suppliers.find((item) => item.id === latest?.supplierId) ||
      data.suppliers.find((item) => item.brandIds?.includes(product?.brandId))
    return {
      latest,
      supplier,
      courier: latest?.courier || supplier?.usualCourier,
      status: latest?.deliveryStatus || "Received",
    }
  }
  const rows = data.productVariants.filter((variant) => {
    const product = data.products.find((item) => item.id === variant.productId)
    const supply = supplyFor(variant)
    return (
      product &&
      (product.name + " " + variant.sku)
        .toLowerCase()
        .includes(filters.search.toLowerCase()) &&
      (!filters.brand || product.brandId === filters.brand) &&
      (!filters.category || product.categoryId === filters.category) &&
      (!filters.gender || product.gender === filters.gender) &&
      (!filters.size || variant.size === +filters.size) &&
      (!filters.color || variant.color === filters.color) &&
      (!filters.supplier || supply.supplier?.id === filters.supplier) &&
      (!filters.state || stockStateFor(variant) === filters.state) &&
      (!new URLSearchParams(location.search).get("low") ||
        stockStateFor(variant) === "Low stock" ||
        stockStateFor(variant) === "Out of stock")
    )
  })
  const set = (key, value) =>
    setFilters({
      ...filters,
      [key]: value,
      ...(key === "gender" ? { size: "" } : {}),
    })
  const saveAdjust = async (event) => {
    event.preventDefault()
    const result = await run(
      () =>
        db.adjustStock(
          selected.id,
          +adjust.qty,
          "stock-in",
          user,
          adjust.supplierId,
          adjust.note,
          {
            shippedBy: "Third-party courier",
            courier: adjust.courier,
            deliveryStatus: adjust.deliveryStatus,
            dateReceived: new Date().toISOString().slice(0, 10),
          },
        ),
      "Stock updated.",
    )
    if (result !== null) setSelected(null)
  }
  return (
    <>
      <Heading
        title={
          <>
            ONE POOL. <span className="maroon">TOTAL CONTROL.</span>
          </>
        }
        description={`${globalLowCount} low-stock · ${globalOutCount} out-of-stock · Alert threshold: ${threshold}`}
        action={
          tab === "Stock orders" && user.role === "owner" ? (
            <button className="btn primary" onClick={() => setCreate(true)}>
              <Plus size={16} /> New stock order
            </button>
          ) : null
        }
      />
      <div className="toggle inventory-tabs">
        {(user.role === "owner"
          ? ["Inventory list", "Stock orders", "Stock received", "Suppliers"]
          : ["Inventory list"]
        ).map((name) => (
          <button
            key={name}
            className={tab === name ? "selected" : ""}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === "Inventory list" && (
        <>
          <div className="toolbar inventory-filters">
            <input
              placeholder="Search product / SKU"
              value={filters.search}
              onChange={(e) => set("search", e.target.value)}
            />
            <select
              value={filters.state}
              onChange={(e) => set("state", e.target.value)}
            >
              <option value="">All states</option>
              <option value="In stock">In stock</option>
              <option value="Low stock">Low stock</option>
              <option value="Out of stock">Out of stock</option>
            </select>
            <select
              value={filters.brand}
              onChange={(e) => set("brand", e.target.value)}
            >
              <option value="">All brands</option>
              {data.brands.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <select
              value={filters.category}
              onChange={(e) => set("category", e.target.value)}
            >
              <option value="">All categories</option>
              {data.categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <select
              value={filters.gender}
              onChange={(e) => set("gender", e.target.value)}
            >
              <option value="">All genders</option>
              {["Male", "Female", "Unisex", "Kids"].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              value={filters.size}
              onChange={(e) => set("size", e.target.value)}
            >
              <option value="">All sizes</option>
              {availableSizes.map((item) => (
                <option key={item} value={item}>
                  EU {item}
                </option>
              ))}
            </select>
            <select
              value={filters.color}
              onChange={(e) => set("color", e.target.value)}
            >
              <option value="">All colors</option>
              {db.colors.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              value={filters.supplier}
              onChange={(e) => set("supplier", e.target.value)}
            >
              <option value="">All suppliers</option>
              {data.suppliers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="table-wrap inventory-table">
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: "28%" }}>Product</th>
                  <th style={{ width: "13%" }}>Size &amp; color</th>
                  <th style={{ width: "15%" }}>In stock</th>
                  <th style={{ width: "18%" }}>Supplier</th>
                  <th style={{ width: "11%" }}>Delivery</th>
                  <th style={{ width: "15%" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((variant) => {
                  const product = data.products.find(
                    (item) => item.id === variant.productId,
                  )
                  const supply = supplyFor(variant)
                  return (
                    <tr key={variant.id}>
                      <td>
                        <div className="table-product">
                          <img src={product.images[0]} alt="" />
                          <span>
                            {product.name}
                            <small className="muted">
                              {product.ageGroup || product.gender} · {variant.sku}
                            </small>
                          </span>
                        </div>
                      </td>
                      <td>
                        EU {variant.size} · {variant.color}
                      </td>
                      <td>
                        <span className="stock-quantity">
                          {variant.stockQty}
                        </span>{" "}
                        <Status value={stockStateFor(variant)} />
                      </td>
                      <td>
                        {supply.supplier?.name || blank}
                        <div className="muted" style={{ fontSize: 12 }}>
                          {supply.courier || blank}
                        </div>
                      </td>
                      <td>
                        <Status value={supply.status} />
                      </td>
                      <td>
                        {user.role === "owner" ? (
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              className="btn small"
                              onClick={() => {
                                setSelected(variant)
                                setAdjust({
                                  ...adjust,
                                  supplierId: supply.supplier?.id || "s0",
                                  courier: supply.courier || "J&T Express",
                                })
                              }}
                            >
                              Adjust stock
                            </button>
                            <button
                              className="btn small"
                              onClick={async () => {
                                setLotsVariant(variant)
                                setLotsRows(
                                  await db.getBatchesForVariant(variant.id),
                                )
                              }}
                            >
                              Lots
                            </button>
                          </div>
                        ) : (
                          <span className="muted">View only</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {tab === "Stock orders" && <StockOrdersPanel onSelect={setSelected} />}{" "}
      {tab === "Suppliers" && user.role === "owner" && <SuppliersPanel />}{" "}
      {tab === "Stock received" && (
        <StockReceivedPanel
          onSelect={(order) => {
            setTab("Stock orders")
            setSelected(order)
          }}
        />
      )}
      {selected?.poNumber && (
        <StockOrderDetails order={selected} close={() => setSelected(null)} />
      )}{" "}
      {create && (
        <StockOrderForm
          initialVariantId={restockVariantId}
          close={() => {
            setCreate(false)
            setRestockVariantId("")
          }}
        />
      )}
      {lotsVariant && (
        <Modal wide title="Stock Lots" onClose={() => setLotsVariant(null)}>
          {(() => {
            const prod = data.products.find(
              (p) => p.id === lotsVariant.productId,
            )
            const openLots = lotsRows.filter((b) => b.remaining_qty > 0)
            const nextOutId = openLots[0]?.id
            const totalUnits = lotsRows.reduce(
              (s, b) => s + Number(b.remaining_qty || 0),
              0,
            )
            const totalVal = lotsRows.reduce(
              (s, b) =>
                s + Number(b.remaining_qty || 0) * Number(b.unit_cost || 0),
              0,
            )
            const sourceLabel = (code = "") =>
              code.startsWith("OPENING")
                ? "Opening"
                : code.startsWith("ADJ")
                  ? "Adjustment"
                  : "Purchase order"
            return (
              <>
                <p>
                  <strong>{prod?.name}</strong> · {lotsVariant.sku} · EU{" "}
                  {lotsVariant.size} · {lotsVariant.color}
                </p>
                <p className="muted" style={{ fontSize: 13 }}>
                  Sales take the oldest lot first, and cancels return units to
                  the same lot.
                </p>
                <p>
                  <strong>Open lots:</strong> {openLots.length} ·{" "}
                  <strong>Units in lots:</strong> {totalUnits} ·{" "}
                  <strong>Value:</strong> {money(totalVal)}
                </p>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th style={{ width: "32%" }}>Lot / Ref</th>
                        <th style={{ width: "18%" }}>Received</th>
                        <th style={{ width: "18%" }}>Source</th>
                        <th style={{ width: "18%" }}>Remaining / Received</th>
                        <th style={{ width: "14%" }}>Unit cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lotsRows.map((b) => (
                        <tr key={b.id}>
                          <td>
                            {b.batch_code}{" "}
                            {b.id === nextOutId && (
                              <span className="badge Pending">Next out</span>
                            )}
                          </td>
                          <td>{date(b.date_received)}</td>
                          <td>{sourceLabel(b.batch_code)}</td>
                          <td>
                            {b.remaining_qty} / {b.initial_qty}
                          </td>
                          <td>{money(b.unit_cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          })()}
        </Modal>
      )}
      {selected && !selected.poNumber && (
        <Modal title="Adjust stock" onClose={() => setSelected(null)}>
          <p className="muted">
            {data.products.find((item) => item.id === selected.productId)?.name}{" "}
            · EU {selected.size} · Current: {selected.stockQty}
          </p>
          <form onSubmit={saveAdjust}>
            <Field label="Quantity">
              <input
                required
                min="1"
                type="number"
                value={adjust.qty}
                onChange={(e) => setAdjust({ ...adjust, qty: e.target.value })}
              />
            </Field>
            <Field label="Reason">
              <input
                required
                value={adjust.note}
                onChange={(e) => setAdjust({ ...adjust, note: e.target.value })}
              />
            </Field>
            <Field label="Supplier">
              <select
                value={adjust.supplierId}
                onChange={(e) =>
                  setAdjust({ ...adjust, supplierId: e.target.value })
                }
              >
                {data.suppliers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Inbound courier">
              <select
                value={adjust.courier}
                onChange={(e) =>
                  setAdjust({ ...adjust, courier: e.target.value })
                }
              >
                {["J&T Express", "LBC Express", "Supplier's own delivery", "Other"].map(
                  (item) => (
                    <option key={item}>{item}</option>
                  ),
                )}
              </select>
            </Field>
            <button className="btn primary modal-submit">Save movement</button>
          </form>
        </Modal>
      )}
    </>
  )
}
function SuppliersPanel() {
  const { data, run } = useApp()
  const [suppliers, setSuppliers] = useState(data.suppliers || [])
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    name: "",
    contactPerson: "",
    phone: "",
    email: "",
    address: "",
    usualCourier: "",
  })
  useEffect(() => {
    db.getSuppliers().then((rows) => {
      if (rows.length) setSuppliers(rows)
    })
  }, [data.suppliers])
  const openModal = (s = null) => {
    setEditing(s || {})
    setForm({
      name: s?.name || "",
      contactPerson: s?.contactPerson || "",
      phone: s?.phone || "",
      email: s?.email || "",
      address: s?.address || "",
      usualCourier: s?.usualCourier || "",
    })
  }
  const save = async (e) => {
    e.preventDefault()
    const res = await run(
      () => db.saveSupplierRecord(editing?.id || null, form),
      "Supplier saved.",
    )
    if (res !== null) {
      setEditing(null)
      const rows = await db.getSuppliers()
      setSuppliers(rows)
    }
  }
  return (
    <div className="card" style={{ padding: 20 }}>
      <div className="section-head" style={{ marginBottom: 16 }}>
        <h3>Suppliers ({suppliers.length})</h3>
        <button className="btn primary small" onClick={() => openModal(null)}>
          Add Supplier
        </button>
      </div>
      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th style={{ width: "20%" }}>Supplier</th>
              <th style={{ width: "20%" }}>Phone / Email</th>
              <th style={{ width: "20%" }}>Address</th>
              <th style={{ width: "13%" }}>Courier</th>
              <th style={{ width: "19%" }}>Linked Brands</th>
              <th style={{ width: "8%" }}></th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id}>
                <td>
                  <strong>{s.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {s.contactPerson || "—"}
                  </div>
                </td>
                <td>
                  {s.phone || "—"}
                  {s.email ? <div className="muted">{s.email}</div> : null}
                </td>
                <td>{s.address || "—"}</td>
                <td>{s.usualCourier || "—"}</td>
                <td>
                  {(s.brandIds || [])
                    .map((bid) => data.brands.find((b) => b.id === bid)?.name)
                    .filter(Boolean)
                    .join(", ") || "—"}
                </td>
                <td>
                  <button className="btn small" onClick={() => openModal(s)}>
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <Modal
          title={editing.id ? "Edit Supplier" : "Add Supplier"}
          onClose={() => setEditing(null)}
        >
          <form onSubmit={save}>
            <Field label="Supplier Name">
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Contact Person">
              <input
                value={form.contactPerson}
                onChange={(e) =>
                  setForm({ ...form, contactPerson: e.target.value })
                }
              />
            </Field>
            <Field label="Phone">
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field label="Address">
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </Field>
            <Field label="Usual Courier">
              <input
                value={form.usualCourier}
                onChange={(e) =>
                  setForm({ ...form, usualCourier: e.target.value })
                }
              />
            </Field>
            <button
              className="btn primary"
              style={{ marginTop: 18, width: "100%" }}
            >
              Save Supplier
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
function StockOrdersPanel({ onSelect }) {
  const { data } = useApp()
  const [supplier, setSupplier] = useState("")
  const [status, setStatus] = useState("")
  const today = new Date().toISOString().slice(0, 10)
  const rows = data.stockOrders
    .filter(
      (order) =>
        (!supplier || order.supplierId === supplier) &&
        (!status || order.status === status),
    )
    .sort((a, b) => {
      const ta = a.dateOrdered ? new Date(a.dateOrdered).getTime() : 0
      const tb = b.dateOrdered ? new Date(b.dateOrdered).getTime() : 0
      if (tb !== ta) return tb - ta
      return String(b.id || "").localeCompare(String(a.id || ""))
    })
  const delayed = data.stockOrders.filter(
    (order) => order.expectedArrival < today && order.status !== "Received",
  ).length
  const total = (order) =>
    data.stockOrderItems
      .filter((item) => item.stockOrderId === order.id)
      .reduce((sum, item) => sum + item.orderedQty, 0)
  return (
    <>
      <div className="inventory-tab-note">
        <AlertTriangle size={16} />
        <span>
          Suppliers are contacted outside the system (message, call, or email).
          Update the status here when the supplier confirms.
        </span>
        <strong>{delayed} delayed</strong>
      </div>
      <div className="toolbar">
        <select value={supplier} onChange={(e) => setSupplier(e.target.value)}>
          <option value="">All suppliers</option>
          {data.suppliers.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {["Ordered", "In transit", "Received"].map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>PO ID</th>
              <th>Supplier</th>
              <th>Total items</th>
              <th>Total quantity</th>
              <th>Date ordered</th>
              <th>Expected arrival</th>
              <th>Inbound courier</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((order) => {
              const isDelayed =
                order.expectedArrival < today && order.status !== "Received"
              const updateNeeded =
                order.status === "In transit" &&
                Date.now() - new Date(order.updatedAt).getTime() > 3 * 86400000
              return (
                <tr key={order.id}>
                  <td>
                    <strong>{order.poNumber}</strong>
                  </td>
                  <td>
                    {
                      data.suppliers.find(
                        (item) => item.id === order.supplierId,
                      )?.name
                    }
                  </td>
                  <td>
                    {
                      data.stockOrderItems.filter(
                        (item) => item.stockOrderId === order.id,
                      ).length
                    }
                  </td>
                  <td>{total(order)}</td>
                  <td>{date(order.dateOrdered)}</td>
                  <td>{date(order.expectedArrival)}</td>
                  <td>{order.courier}</td>
                  <td>
                    <Status value={order.status} />
                    {isDelayed && <Status value="Delayed" />}
                    {updateNeeded && <Status value="Update needed" />}
                  </td>
                  <td>
                    <button
                      className="btn small"
                      onClick={() => onSelect(order)}
                    >
                      Details
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
function StockOrderForm({ close, initialVariantId = "" }) {
  const { data, user, run, notify } = useApp()
  const [form, setForm] = useSessionState(`jacoh-draft-stock-order-${initialVariantId || "new"}`, () => {
    const threshold = data.organization[0]?.settings?.lowStockThreshold ?? 5
    const v = initialVariantId
      ? data.productVariants.find((item) => item.id === initialVariantId)
      : null
    const p = v ? data.products.find((item) => item.id === v.productId) : null
    const sup = initialVariantId
      ? (p &&
          data.suppliers.find((item) =>
            (item.brandIds || []).includes(p.brandId),
          )) ||
        null
      : data.suppliers[0]
    const suggestedQty = v
      ? Math.max(threshold * 2 - (v.stockQty ?? 0), threshold)
      : 0
    return {
      supplierId: sup?.id || "",
      dateOrdered: new Date().toISOString().slice(0, 10),
      expectedArrival: "",
      status: "Ordered",
      notes: "",
      lines: v && p
        ? [
            {
              productId: p.id,
              color: v.color,
              unitCost: "",
              quantities: { [v.size]: suggestedQty },
            },
          ]
        : [{ productId: "", color: "", unitCost: "", quantities: {} }],
    }
  })
  const supplier = data.suppliers.find((item) => item.id === form.supplierId)
  const products = data.products.filter((item) =>
    supplier?.brandIds?.includes(item.brandId),
  )
  const save = async (event) => {
    event.preventDefault()
    if (
      form.expectedArrival &&
      form.dateOrdered &&
      form.expectedArrival < form.dateOrdered
    ) {
      return notify("Expected arrival cannot be earlier than Date ordered.")
    }
    const items = []
    for (const line of form.lines) {
      const hasQty = Object.values(line.quantities).some((q) => +q > 0)
      if (hasQty && !(Number(line.unitCost) > 0)) {
        return notify("Unit cost must be greater than 0.")
      }
      for (const [size, qty] of Object.entries(line.quantities))
        if (+qty > 0) {
          const variant = data.productVariants.find(
            (item) =>
              item.productId === line.productId &&
              item.color === line.color &&
              item.size === +size,
          )
          if (variant)
            items.push({
              variantId: variant.id,
              qty: +qty,
              unitCost: Number(line.unitCost),
            })
        }
    }
    if (!items.length) return notify("Enter at least one size quantity.")
    const receiveNow = form.status === "Received now"
    const result = await run(async () => {
      const order = await db.createStockOrder(
        {
          ...form,
          status: receiveNow ? "Ordered" : form.status,
          courier: supplier.usualCourier,
          items,
        },
        user,
      )
      if (receiveNow && order?.id) {
        await db.receiveStockOrder(order.id)
      }
      return order
    }, receiveNow ? "Stock order created and received." : "Stock order created.")
    if (result) close()
  }
  const lineSet = (index, changes) =>
    setForm({
      ...form,
      lines: form.lines.map((line, i) =>
        i === index ? { ...line, ...changes } : line,
      ),
    })
  return (
    <Modal wide title="New stock order" onClose={close}>
      <form onSubmit={save}>
        <div className="form-grid">
          <Field label="Supplier">
            <select
              value={form.supplierId}
              onChange={(e) =>
                setForm({
                  ...form,
                  supplierId: e.target.value,
                  lines: [{ productId: "", color: "", quantities: {} }],
                })
              }
            >
              {data.suppliers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Usual inbound courier">
            <input disabled value={supplier?.usualCourier || ""} />
          </Field>
          <Field label="Date ordered">
            <input
              required
              type="date"
              value={form.dateOrdered}
              onChange={(e) =>
                setForm({ ...form, dateOrdered: e.target.value })
              }
            />
          </Field>
          <Field label="Expected arrival">
            <input
              required
              type="date"
              min={form.dateOrdered || undefined}
              value={form.expectedArrival}
              onChange={(e) =>
                setForm({ ...form, expectedArrival: e.target.value })
              }
            />
          </Field>
          <Field label="Status">
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="Draft">Draft</option>
              <option value="Ordered">Ordered</option>
              <option value="Received now">Received now</option>
            </select>
          </Field>
        </div>
        <Field label="Notes">
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </Field>
        {form.lines.map((line, index) => {
          const product = data.products.find(
            (item) => item.id === line.productId,
          )
          const colors = [
            ...new Set(
              data.productVariants
                .filter((item) => item.productId === line.productId)
                .map((item) => item.color),
            ),
          ]
          return (
            <div className="card stock-order-line" key={index}>
              <div className="form-grid">
                <Field label="Product">
                  <select
                    required
                    value={line.productId}
                    onChange={(e) =>
                      lineSet(index, {
                        productId: e.target.value,
                        color: "",
                        quantities: {},
                      })
                    }
                  >
                    <option value="">Choose product</option>
                    {products.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Color">
                  <select
                    required
                    value={line.color}
                    onChange={(e) =>
                      lineSet(index, { color: e.target.value, quantities: {} })
                    }
                  >
                    <option value="">Choose color</option>
                    {colors.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Unit cost (₱)">
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={line.unitCost}
                    onChange={(e) =>
                      lineSet(index, { unitCost: e.target.value })
                    }
                  />
                </Field>
              </div>
              {product && line.color && (
                <div className="stock-size-order-grid">
                  {sizesForProduct(product).map((size) => (
                    <label key={size}>
                      <span>EU {size}</span>
                      <input
                        aria-label={`EU ${size} quantity`}
                        min="0"
                        type="number"
                        value={line.quantities[size] || ""}
                        onChange={(e) =>
                          lineSet(index, {
                            quantities: {
                              ...line.quantities,
                              [size]: e.target.value,
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )
        })}
        <button
          type="button"
          className="btn"
          onClick={() =>
            setForm({
              ...form,
              lines: [
                ...form.lines,
                { productId: "", color: "", quantities: {} },
              ],
            })
          }
        >
          <Plus size={15} /> Add another product
        </button>
        <button className="btn primary modal-submit">Save stock order</button>
      </form>
    </Modal>
  )
}
function StockOrderDetails({ order, close }) {
  const { data, user, run } = useApp()
  const current = data.stockOrders.find((item) => item.id === order.id) || order
  const items = data.stockOrderItems.filter(
    (item) => item.stockOrderId === order.id,
  )
  const history = data.stockOrderHistory
    .filter((item) => item.stockOrderId === order.id)
    .sort((a, b) => new Date(a.date) - new Date(b.date))
  const [mode, setMode] = useState("")
  const [shipping, setShipping] = useState({
    shippedBy: "Third-party courier",
    dateShipped: "",
    courier: current.courier,
    trackingNumber: "",
  })
  const [received, setReceived] = useState(
    Object.fromEntries(items.map((item) => [item.id, item.orderedQty])),
  )
  const [showLink, setShowLink] = useState(false)
  const today = new Date().toISOString().slice(0, 10)
  const delayed =
    current.expectedArrival < today && current.status !== "Received"
  const transit = async (event) => {
    event.preventDefault()
    const result = await run(
      () => db.updateStockOrderStatus(current.id, "In transit", shipping, user),
      "Stock order is in transit.",
    )
    if (result) setMode("")
  }
  const receive = async () => {
    const result = await run(
      () =>
        db.updateStockOrderStatus(
          current.id,
          "Received",
          {
            received,
            courier: current.courier,
            trackingNumber: current.trackingNumber,
          },
          user,
        ),
      "Stock received and inventory updated.",
    )
    if (result) setMode("")
  }
  return (
    <Modal wide title={`${current.poNumber} · Stock order`} onClose={close}>
      <div className="stock-order-stepper">
        {["Ordered", "In transit", "Received"].map((item) => (
          <span className={item === current.status ? "current" : ""} key={item}>
            {item}
          </span>
        ))}
      </div>
      {delayed && <Status value="Delayed" />}
      <p className="muted">
        {data.suppliers.find((item) => item.id === current.supplierId)?.name} ·
        Expected {date(current.expectedArrival)}
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>EU size</th>
              <th>Color</th>
              <th>Ordered</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const variant = data.productVariants.find(
                (row) => row.id === item.variantId,
              )
              const product = data.products.find(
                (row) => row.id === variant?.productId,
              )
              return (
                <tr key={item.id}>
                  <td>{product?.name}</td>
                  <td>EU {variant?.size}</td>
                  <td>{variant?.color}</td>
                  <td>{item.orderedQty}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {current.trackingNumber && (
        <div className="card tracking-card">
          <label>
            <input
              type="checkbox"
              checked={current.autoUpdate !== false}
              disabled={user.role !== "owner"}
              onChange={(event) =>
                run(
                  () =>
                    db.update("stockOrders", current.id, {
                      autoUpdate: event.target.checked,
                    }),
                  "Auto-update preference saved.",
                )
              }
            />{" "}
            Auto-update status from courier
          </label>
          <p>
            Latest courier status:{" "}
            <strong>{current.courierStatus || "In transit"}</strong>
            <br />
            <span className="muted">
              Last updated{" "}
              {current.courierUpdatedAt
                ? datetime(current.courierUpdatedAt)
                : "Not yet"}
            </span>
          </p>
          {user.role === "owner" && (
            <button
              className="btn small"
              onClick={() =>
                run(
                  () => db.refreshStockOrderTracking(current.id, user),
                  "Courier status refreshed.",
                )
              }
            >
              Refresh
            </button>
          )}{" "}
          <a
            className="btn small"
            href="https://www.jtexpress.ph/trajectoryQuery?waybillNo="
            target="_blank"
            rel="noreferrer"
          >
            Track
          </a>
        </div>
      )}
      {current.courierStatus === "Delivered" &&
        current.status !== "Received" && (
          <div className="inventory-banner">
            Courier marked this as delivered. Please confirm the quantities
            received.{" "}
            {user.role === "owner" && (
              <button
                className="btn primary small"
                onClick={() => setMode("receive")}
              >
                Confirm received
              </button>
            )}
          </div>
        )}
      {user.role === "owner" && current.status !== "Received" && (
        <div className="modal-actions">
          <button className="btn" onClick={() => setMode("transit")}>
            Mark in transit
          </button>
          <button className="btn primary" onClick={() => setMode("receive")}>
            Receive all
          </button>
          <button className="btn" onClick={() => setShowLink(!showLink)}>
            Send update link to supplier
          </button>
        </div>
      )}
      {showLink && (
        <div className="card supplier-link">
          <p>
            Sample message: Please update shipping details for{" "}
            {current.poNumber}.
          </p>
          <code>
            {location.origin}/supplier-update/{current.supplierToken}
          </code>
          <button
            className="btn small"
            onClick={() =>
              navigator.clipboard?.writeText(
                `${location.origin}/supplier-update/${current.supplierToken}`,
              )
            }
          >
            Copy link
          </button>
          <small className="muted">
            Suppliers are contacted outside the system.
          </small>
        </div>
      )}
      {mode === "transit" && (
        <form className="card inline-stock-form" onSubmit={transit}>
          <Field label="Shipped by">
            <select
              value={shipping.shippedBy}
              onChange={(e) =>
                setShipping({ ...shipping, shippedBy: e.target.value })
              }
            >
              <option>Supplier's own delivery</option>
              <option>Third-party courier</option>
            </select>
          </Field>
          <Field label="Date shipped">
            <input
              required
              type="date"
              value={shipping.dateShipped}
              onChange={(e) =>
                setShipping({ ...shipping, dateShipped: e.target.value })
              }
            />
          </Field>
          <Field label="Inbound courier">
            <select
              value={shipping.courier}
              onChange={(e) =>
                setShipping({ ...shipping, courier: e.target.value })
              }
            >
              {["J&T Express", "LBC Express", "Supplier's own delivery", "Other"].map(
                (item) => (
                  <option key={item}>{item}</option>
                ),
              )}
            </select>
          </Field>
          <Field label="Tracking number (optional)">
            <input
              value={shipping.trackingNumber}
              onChange={(e) =>
                setShipping({ ...shipping, trackingNumber: e.target.value })
              }
            />
          </Field>
          <button className="btn primary">Save</button>
        </form>
      )}
      {mode === "receive" && (
        <div className="card inline-stock-form">
          <h3>Confirm quantities received</h3>
          {items.map((item) => {
            const variant = data.productVariants.find(
              (row) => row.id === item.variantId,
            )
            return (
              <Field
                key={item.id}
                label={`${variant?.sku} · EU ${variant?.size}`}
              >
                <input
                  min="0"
                  type="number"
                  value={received[item.id]}
                  onChange={(e) =>
                    setReceived({ ...received, [item.id]: +e.target.value })
                  }
                />
              </Field>
            )
          })}
          <button className="btn primary" onClick={receive}>
            Confirm received
          </button>
        </div>
      )}
      <h3>Status history</h3>
      {history.map((item) => (
        <div className="progress-line" key={item.id}>
          <strong>{item.status}</strong>
          <span className="muted">
            {" "}
            · {datetime(item.date)} · {item.actor}
          </span>
          <div className="muted">{item.note}</div>
        </div>
      ))}
    </Modal>
  )
}
function StockReceivedPanel({ onSelect }) {
  const { data } = useApp()
  const [filters, setFilters] = useState({
    search: "",
    supplier: "",
    from: "",
    to: "",
    size: "",
  })
  const rows = data.stockReceived
    .filter((row) => {
      const variant = data.productVariants.find(
        (item) => item.id === row.variantId,
      )
      const product = data.products.find((item) => item.id === variant?.productId)
      const day = (row.dateReceived || "").slice(0, 10)
      return (
        (product?.name + " " + variant?.sku)
          .toLowerCase()
          .includes(filters.search.toLowerCase()) &&
        (!filters.supplier || row.supplierId === filters.supplier) &&
        (!filters.from || day >= filters.from) &&
        (!filters.to || day <= filters.to) &&
        (!filters.size || variant?.size === +filters.size)
      )
    })
    .sort((a, b) => {
      const ta = a.dateReceived ? new Date(a.dateReceived).getTime() : 0
      const tb = b.dateReceived ? new Date(b.dateReceived).getTime() : 0
      if (tb !== ta) return tb - ta
      return String(b.id || "").localeCompare(String(a.id || ""))
    })
  return (
    <>
      <div className="toolbar">
        <input
          placeholder="Search product or SKU"
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
        />
        <select
          value={filters.supplier}
          onChange={(e) => setFilters({ ...filters, supplier: e.target.value })}
        >
          <option value="">All suppliers</option>
          {data.suppliers.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={filters.from}
          onChange={(e) => setFilters({ ...filters, from: e.target.value })}
        />
        <input
          type="date"
          value={filters.to}
          onChange={(e) => setFilters({ ...filters, to: e.target.value })}
        />
        <select
          value={filters.size}
          onChange={(e) => setFilters({ ...filters, size: e.target.value })}
        >
          <option value="">All sizes</option>
          {numberRange(16, 47).map((item) => (
            <option key={item} value={item}>
              EU {item}
            </option>
          ))}
        </select>
      </div>
      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th style={{ width: "18%" }}>Date received</th>
              <th style={{ width: "30%" }}>Product</th>
              <th style={{ width: "26%" }}>Supplier</th>
              <th style={{ width: "11%" }}>Quantity</th>
              <th style={{ width: "15%" }}>Reference</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const variant = data.productVariants.find(
                (item) => item.id === row.variantId,
              )
              const product = data.products.find(
                (item) => item.id === variant?.productId,
              )
              const order = data.stockOrders.find(
                (item) => item.id === row.stockOrderId,
              )
              const supName = data.suppliers.find(
                (item) => item.id === row.supplierId,
              )?.name
              return (
                <tr key={row.id}>
                  <td>{datetime(row.dateReceived)}</td>
                  <td>
                    {product?.name}
                    <div className="muted" style={{ fontSize: 12 }}>
                      {variant?.sku} · EU {variant?.size} · {variant?.color}
                    </div>
                  </td>
                  <td>
                    {supName || blank}
                    <div className="muted" style={{ fontSize: 12 }}>
                      {row.courier}
                      {row.trackingNumber ? ` · ${row.trackingNumber}` : ""}
                    </div>
                  </td>
                  <td>{row.quantityReceived}</td>
                  <td>
                    <button
                      className="text-link"
                      onClick={() => onSelect(order)}
                    >
                      {row.reference}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
function exportCSV(rows, name) {
  if (!rows.length) {
    window.alert("No rows to export for this selection.")
    return
  }
  let keys = Object.keys(rows[0])
  let csv = [
    keys.join(","),
    ...rows.map((r) =>
      keys
        .map((k) => '"' + String(r[k] ?? "").replaceAll('"', '""') + '"')
        .join(","),
    ),
  ].join("\r\n")
  let a = document.createElement("a")
  a.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  )
  a.download = name + ".csv"
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function normalizeReportPaymentMethod(pm) {
  const s = String(pm || "").trim()
  if (!s) return "Cash"
  if (s.toLowerCase() === "cod" || s.toLowerCase() === "cash on delivery") {
    return "Cash on Delivery"
  }
  return s
}

function Reports() {
  const { data, user, orderDataLoading, orderDataError, retryOrderData } = useApp()
  const [reportTab, setReportTab] = useSessionState("jacoh-rep-tab", "olap")
  const [granularity, setGranularity] = useSessionState("jacoh-rep-granularity", "monthly")
  const [drillYear, setDrillYear] = useSessionState("jacoh-rep-drillYear", null)
  const [drillQuarter, setDrillQuarter] = useSessionState("jacoh-rep-drillQuarter", null)
  const [channel, setChannel] = useSessionState("jacoh-rep-channel", "")
  const [paymentMethod, setPaymentMethod] = useSessionState("jacoh-rep-paymentMethod", "")
  const [categoryId, setCategoryId] = useSessionState("jacoh-rep-categoryId", "")
  const [brandId, setBrandId] = useSessionState("jacoh-rep-brandId", "")
  const [statusFilter, setStatusFilter] = useSessionState("jacoh-rep-statusFilter", "")
  const [rowDim, setRowDim] = useSessionState("jacoh-rep-rowDim", "period")
  const [colDim, setColDim] = useSessionState("jacoh-rep-colDim", "channel")
  const [metric, setMetric] = useSessionState("jacoh-rep-metric", "net")
  const [page, setPage] = useState(1)
  const [liveRefunds, setLiveRefunds] = useState(data.refunds || [])

  useEffect(() => {
    let active = true
    db.getRefunds().then((rows) => {
      if (active && rows.length) setLiveRefunds(rows)
    })
    return () => {
      active = false
    }
  }, [data.transactions.length, data.refunds])

  const refundsList = liveRefunds.length ? liveRefunds : data.refunds || []
  const refundByTx = useMemo(() => {
    const map = {}
    refundsList.forEach((r) => {
      if (r.status === "Approved") {
        map[r.transactionId] = (map[r.transactionId] || 0) + Number(r.amount || 0)
      }
    })
    return map
  }, [refundsList])

  const txMeta = useMemo(() => {
    const varMap = new Map((data.productVariants || []).map((v) => [v.id, v]))
    const prodMap = new Map((data.products || []).map((p) => [p.id, p]))
    const catMap = new Map((data.categories || []).map((c) => [c.id, c.name]))
    const brandMap = new Map((data.brands || []).map((b) => [b.id, b.name]))
    const txCats = new Map()
    const txBrands = new Map()
    ;(data.transactionItems || []).forEach((it) => {
      const v = varMap.get(it.variantId)
      const p = prodMap.get(v?.productId)
      if (!p) return
      if (!txCats.has(it.transactionId)) txCats.set(it.transactionId, new Set())
      if (!txBrands.has(it.transactionId)) txBrands.set(it.transactionId, new Set())
      if (p.categoryId) txCats.get(it.transactionId).add(p.categoryId)
      if (p.brandId) txBrands.get(it.transactionId).add(p.brandId)
    })
    return { txCats, txBrands, catMap, brandMap }
  }, [data.productVariants, data.products, data.categories, data.brands, data.transactionItems])

  const filteredTx = useMemo(() => {
    return (data.transactions || []).filter((t) => {
      if (channel && t.channel !== channel) return false
      if (paymentMethod && normalizeReportPaymentMethod(t.paymentMethod) !== paymentMethod) return false
      if (statusFilter && t.status !== statusFilter) return false
      if (categoryId && !txMeta.txCats.get(t.id)?.has(categoryId)) return false
      if (brandId && !txMeta.txBrands.get(t.id)?.has(brandId)) return false
      const dk = manilaDateKey(t.date)
      if (drillYear && !dk.startsWith(String(drillYear))) return false
      if (drillQuarter) {
        const m = Number(dk.slice(5, 7))
        const q = `${dk.slice(0, 4)}-Q${Math.ceil(m / 3)}`
        if (q !== drillQuarter) return false
      }
      return true
    })
  }, [data.transactions, channel, paymentMethod, statusFilter, categoryId, brandId, drillYear, drillQuarter, txMeta])

  const kpi = useMemo(() => {
    let completed = 0, pending = 0, processing = 0, cancelled = 0, refunded = 0
    let gross = 0, refundsAmt = 0, refundsCnt = 0
    filteredTx.forEach((t) => {
      if (t.status === "Completed") completed++
      else if (t.status === "Pending") pending++
      else if (t.status === "Processing") processing++
      else if (t.status === "Cancelled") cancelled++
      else if (t.status === "Refunded") refunded++
      if (t.status === "Completed" || t.status === "Refunded") {
        gross += Number(t.total || 0)
      }
      if (refundByTx[t.id]) {
        refundsAmt += refundByTx[t.id]
        refundsCnt++
      }
    })
    return {
      totalOrders: filteredTx.length,
      completed,
      pending,
      processing,
      cancelled,
      refunded,
      gross,
      refundsAmt,
      refundsCnt,
      net: gross - refundsAmt,
    }
  }, [filteredTx, refundByTx])

  const getPeriodInfo = (dateStr) => {
    const dk = manilaDateKey(dateStr)
    const yr = dk.slice(0, 4)
    const mo = Number(dk.slice(5, 7))
    if (granularity === "yearly") return { key: yr, label: yr }
    if (granularity === "quarterly") {
      const q = Math.ceil(mo / 3)
      return { key: `${yr}-Q${q}`, label: `Q${q} ${yr}` }
    }
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    return { key: dk.slice(0, 7), label: `${months[mo - 1] || dk.slice(5, 7)} '${yr.slice(2)}` }
  }

  const periodSeries = useMemo(() => {
    const map = {}
    filteredTx.forEach((t) => {
      const { key, label } = getPeriodInfo(t.date)
      if (!map[key]) map[key] = { key, label, gross: 0, refunds: 0, net: 0, orders: 0 }
      map[key].orders++
      if (t.status === "Completed" || t.status === "Refunded") {
        map[key].gross += Number(t.total || 0)
      }
      map[key].refunds += refundByTx[t.id] || 0
      map[key].net = map[key].gross - map[key].refunds
    })
    return Object.values(map).sort((a, b) => a.key.localeCompare(b.key))
  }, [filteredTx, granularity, refundByTx])

  const paymentBreakdown = useMemo(() => {
    const methods = ["GCash", "Maya", "QR Ph", "Cash", "Cash on Delivery"]
    const map = Object.fromEntries(methods.map((m) => [m, { method: m, count: 0, rev: 0 }]))
    let totalRev = 0
    filteredTx.forEach((t) => {
      if (t.status !== "Completed" && t.status !== "Refunded") return
      const pm = normalizeReportPaymentMethod(t.paymentMethod)
      if (!map[pm]) map[pm] = { method: pm, count: 0, rev: 0 }
      map[pm].count++
      map[pm].rev += Number(t.total || 0)
      totalRev += Number(t.total || 0)
    })
    return Object.values(map)
      .map((x) => ({ ...x, share: totalRev > 0 ? Math.round((x.rev / totalRev) * 1000) / 10 : 0 }))
      .sort((a, b) => b.rev - a.rev)
  }, [filteredTx])

  const crossTab = useMemo(() => {
    const colKeys =
      colDim === "channel"
        ? ["walk-in-sale", "online-order"]
        : colDim === "payment"
          ? ["GCash", "Maya", "QR Ph", "Cash", "Cash on Delivery"]
          : ["Completed", "Pending", "Processing", "Cancelled", "Refunded"]
    const colLabels = {
      "walk-in-sale": "Walk-in Sales",
      "online-order": "Online Orders",
    }
    const rowsMap = {}
    filteredTx.forEach((t) => {
      let rKey = ""
      let rLabel = ""
      if (rowDim === "period") {
        const info = getPeriodInfo(t.date)
        rKey = info.key
        rLabel = info.label
      } else if (rowDim === "category") {
        const firstCat = [...(txMeta.txCats.get(t.id) || [])][0]
        rKey = firstCat || "uncat"
        rLabel = txMeta.catMap.get(firstCat) || "Uncategorized"
      } else {
        const firstBrand = [...(txMeta.txBrands.get(t.id) || [])][0]
        rKey = firstBrand || "unbranded"
        rLabel = txMeta.brandMap.get(firstBrand) || "Unbranded"
      }
      if (!rowsMap[rKey]) {
        rowsMap[rKey] = {
          key: rKey,
          label: rLabel,
          cols: Object.fromEntries(colKeys.map((ck) => [ck, 0])),
          total: 0,
        }
      }
      const cKey =
        colDim === "channel"
          ? t.channel
          : colDim === "payment"
            ? normalizeReportPaymentMethod(t.paymentMethod)
            : t.status
      const isRevTx = t.status === "Completed" || t.status === "Refunded"
      const val =
        metric === "count"
          ? 1
          : metric === "gross"
            ? isRevTx
              ? Number(t.total || 0)
              : 0
            : (isRevTx ? Number(t.total || 0) : 0) - (refundByTx[t.id] || 0)
      if (rowsMap[rKey].cols[cKey] !== undefined) {
        rowsMap[rKey].cols[cKey] += val
      }
      rowsMap[rKey].total += val
    })
    const rows = Object.values(rowsMap).sort((a, b) =>
      rowDim === "period" ? a.key.localeCompare(b.key) : b.total - a.total,
    )
    const colTotals = Object.fromEntries(colKeys.map((ck) => [ck, 0]))
    let grandTotal = 0
    rows.forEach((r) => {
      colKeys.forEach((ck) => {
        colTotals[ck] += r.cols[ck] || 0
      })
      grandTotal += r.total
    })
    return { colKeys, colLabels, rows, colTotals, grandTotal }
  }, [filteredTx, rowDim, colDim, metric, granularity, txMeta, refundByTx])

  const pageSize = 8
  const totalPages = Math.max(1, Math.ceil(crossTab.rows.length / pageSize))
  const pagedRows = crossTab.rows.slice((page - 1) * pageSize, page * pageSize)
  const startItem = crossTab.rows.length ? (page - 1) * pageSize + 1 : 0
  const endItem = Math.min(page * pageSize, crossTab.rows.length)

  const hasFilters = Boolean(
    channel || paymentMethod || categoryId || brandId || statusFilter || drillYear || drillQuarter,
  )
  const resetFilters = () => {
    setChannel("")
    setPaymentMethod("")
    setCategoryId("")
    setBrandId("")
    setStatusFilter("")
    setDrillYear(null)
    setDrillQuarter(null)
    setPage(1)
  }

  const handleDrill = (key) => {
    if (granularity === "yearly") {
      setDrillYear(key)
      setDrillQuarter(null)
      setGranularity("quarterly")
      setPage(1)
    } else if (granularity === "quarterly") {
      setDrillQuarter(key)
      setGranularity("monthly")
      setPage(1)
    }
  }

  const handleRollUp = () => {
    if (drillQuarter) {
      setDrillQuarter(null)
      setGranularity("quarterly")
    } else if (drillYear) {
      setDrillYear(null)
      setGranularity("yearly")
    } else if (granularity === "monthly") {
      setGranularity("quarterly")
    } else if (granularity === "quarterly") {
      setGranularity("yearly")
    }
    setPage(1)
  }

  const formatMetric = (v) =>
    metric === "count" ? Number(v || 0).toLocaleString() : money(Number(v || 0))

  const handleExport = async () => {
    const csvRows = crossTab.rows.map((r) => {
      const obj = { [rowDim.toUpperCase()]: r.label }
      crossTab.colKeys.forEach((ck) => {
        obj[crossTab.colLabels[ck] || ck] =
          metric === "count" ? r.cols[ck] : Number(r.cols[ck] || 0).toFixed(2)
      })
      obj["SUMMARY TOTAL"] =
        metric === "count" ? r.total : Number(r.total || 0).toFixed(2)
      return obj
    })
    exportCSV(csvRows, `jacoh-step-analytics-${rowDim}-${colDim}-${metric}`)
    try {
      await db.log(
        user,
        `Exported ${granularity} Sales & Revenue Analytics (${rowDim} x ${colDim})`,
        "Reports",
      )
    } catch (_) {}
  }

  const maxNet = Math.max(1, ...periodSeries.map((p) => Number(p.net || 0)))
  const chartTitle =
    granularity === "quarterly"
      ? "QUARTERLY REVENUE TREND"
      : granularity === "yearly"
        ? "YEARLY REVENUE TREND"
        : "12-MONTH REVENUE TREND"
  const tableTitle =
    granularity === "quarterly"
      ? "QUARTERLY REVENUE & CHANNEL SUMMARY"
      : granularity === "yearly"
        ? "YEARLY REVENUE & CHANNEL SUMMARY"
        : "MONTHLY REVENUE & CHANNEL SUMMARY"

  // SVG Combo Chart geometry
  const svgW = 560
  const svgH = 150
  const padX = 16
  const padTop = 14
  const padBot = 24
  const plotH = svgH - padTop - padBot
  const stepX = periodSeries.length > 0 ? (svgW - padX * 2) / periodSeries.length : svgW
  const barW = Math.min(28, Math.max(10, stepX * 0.52))
  const points = periodSeries.map((p, idx) => {
    const cx = padX + idx * stepX + stepX / 2
    const h = Math.max(4, Math.round((Math.max(0, p.net) / maxNet) * plotH))
    const y = padTop + (plotH - h)
    return { ...p, cx, y, h }
  })
  const polyPoints = points.map((pt) => `${pt.cx},${pt.y}`).join(" ")

  if (orderDataError && data.transactions.length === 0)
    return (
      <div className="empty">
        <p>{orderDataError}</p>
        <button className="btn" onClick={() => retryOrderData()}>
          Retry
        </button>
      </div>
    )
  if (orderDataLoading && data.transactions.length === 0)
    return (
      <div className="empty">
        <p className="muted">Loading reports data...</p>
      </div>
    )

  const labelStep = Math.max(1, Math.ceil(points.length / 10))

  return (
    <div className="space-y-4">
      <Heading
        title={
          <>
            SALES &amp; REVENUE <span className="maroon">ANALYTICS.</span>
          </>
        }
        description="Track store revenue, channel performance, payment trends, and multi-dimensional ROLAP analytics."
        action={
          <div className="toggle">
            <button
              className={reportTab === "olap" ? "selected" : ""}
              onClick={() => setReportTab("olap")}
            >
              OLAP Cube Explorer
            </button>
            <button
              className={reportTab === "classic" ? "selected" : ""}
              onClick={() => setReportTab("classic")}
            >
              Classic Analytics
            </button>
          </div>
        }
      />

      {reportTab === "olap" ? (
        <OlapCubeExplorer
          organizationId={user?.organizationId || data.organization?.[0]?.id}
          user={user}
          money={money}
          onExportCsv={exportCSV}
        />
      ) : (
        <>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="toggle">
            {[
              ["monthly", "Monthly"],
              ["quarterly", "Quarterly"],
              ["yearly", "Yearly"],
            ].map(([val, lbl]) => (
              <button
                key={val}
                className={granularity === val ? "active" : ""}
                onClick={() => {
                  setGranularity(val)
                  setPage(1)
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          <select
            className="bg-[#121215] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-zinc-200"
            value={channel}
            onChange={(e) => { setChannel(e.target.value); setPage(1) }}
            aria-label="Channel"
          >
            <option value="">All Channels</option>
            <option value="walk-in-sale">Walk-in Sales</option>
            <option value="online-order">Online Orders</option>
          </select>

          <select
            className="bg-[#121215] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-zinc-200"
            value={paymentMethod}
            onChange={(e) => { setPaymentMethod(e.target.value); setPage(1) }}
            aria-label="Payment"
          >
            <option value="">All Payments</option>
            {["GCash", "Maya", "QR Ph", "Cash", "Cash on Delivery"].map((pm) => (
              <option key={pm} value={pm}>{pm}</option>
            ))}
          </select>

          <select
            className="bg-[#121215] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-zinc-200"
            value={categoryId}
            onChange={(e) => { setCategoryId(e.target.value); setPage(1) }}
            aria-label="Category"
          >
            <option value="">All Categories</option>
            {(data.categories || []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <select
            className="bg-[#121215] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-zinc-200"
            value={brandId}
            onChange={(e) => { setBrandId(e.target.value); setPage(1) }}
            aria-label="Brand"
          >
            <option value="">All Brands</option>
            {(data.brands || []).map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>

          <select
            className="bg-[#121215] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-zinc-200"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
            aria-label="Order Status"
          >
            <option value="">All Status</option>
            {["Completed", "Pending", "Processing", "Cancelled", "Refunded"].map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          {hasFilters && (
            <button
              className="border border-white/10 bg-[#121215] hover:bg-white/5 rounded-lg px-3 py-1.5 text-xs text-zinc-300"
              onClick={resetFilters}
            >
              Reset
            </button>
          )}
        </div>

        <button
          className="inline-flex items-center gap-1.5 border border-white/10 bg-[#121215] hover:bg-white/5 rounded-lg px-3.5 py-1.5 text-xs text-zinc-200 disabled:opacity-40"
          onClick={handleExport}
          disabled={!crossTab.rows.length}
        >
          <Download size={14} /> Export CSV
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card metric">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">TOTAL ORDERS</div>
          <div className="text-2xl font-bold text-white mt-1 tabular-nums">{kpi.totalOrders.toLocaleString()}</div>
          <div className="text-[11px] text-zinc-400 mt-1 truncate">
            {kpi.completed} Completed · {kpi.pending} Pending · {kpi.processing} Processing
          </div>
        </div>
        <div className="card metric">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">GROSS REVENUE</div>
          <div className="text-2xl font-bold text-white mt-1 tabular-nums">{money(kpi.gross)}</div>
          <div className="text-[11px] text-zinc-400 mt-1 truncate">Completed + Refunded orders</div>
        </div>
        <div className="card metric">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">APPROVED REFUNDS</div>
          <div className="text-2xl font-bold text-white mt-1 tabular-nums">{money(kpi.refundsAmt)}</div>
          <div className="text-[11px] text-zinc-400 mt-1 truncate">{kpi.refundsCnt} approved refunds</div>
        </div>
        <div className="card metric">
          <div className="text-[11px] uppercase tracking-wider muted">NET REVENUE</div>
          <div className="text-2xl font-bold text-white mt-1 tabular-nums">{money(kpi.net)}</div>
          <div className="text-[11px] muted mt-1 truncate">Gross minus Approved Refunds</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="card metric">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">{chartTitle}</h3>
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <span>
                All Years
                {drillYear ? ` > ${drillYear}` : ""}
                {drillQuarter ? ` > ${drillQuarter}` : ""}
              </span>
              {(granularity !== "yearly" || drillYear || drillQuarter) && (
                <button
                  className="border border-white/10 bg-white/5 hover:bg-white/10 rounded px-2 py-0.5 text-[11px] text-zinc-200"
                  onClick={handleRollUp}
                >
                  ↑ Roll Up
                </button>
              )}
            </div>
          </div>

          {points.length === 0 ? (
            <div className="h-[150px] flex items-center justify-center text-xs text-zinc-500">
              No period data available.
            </div>
          ) : (
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-[150px] overflow-visible">
              {points.map((pt, idx) => {
                const clickable = granularity === "yearly" || granularity === "quarterly"
                const showLabel = idx % labelStep === 0 || idx === points.length - 1
                return (
                  <g
                    key={pt.key}
                    onClick={() => clickable && handleDrill(pt.key)}
                    style={{ cursor: clickable ? "pointer" : "default" }}
                  >
                    <title>{`${pt.label}: ${money(pt.net)} (${pt.orders} orders)`}</title>
                    <rect
                      x={pt.cx - barW / 2}
                      y={pt.y}
                      width={barW}
                      height={pt.h}
                      rx={3}
                      fill="#9E2F54"
                    />
                    {showLabel && (
                      <text
                        x={pt.cx}
                        y={svgH - 6}
                        textAnchor="middle"
                        fill="#D4D4D8"
                        fontSize="9"
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                )
              })}
              {points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#d4a24c"
                  strokeWidth="2"
                  points={polyPoints}
                />
              )}
              {points.map((pt) => (
                <circle
                  key={pt.key + "-dot"}
                  cx={pt.cx}
                  cy={pt.y}
                  r="3"
                  fill="#d4a24c"
                >
                  <title>{`${pt.label}: ${money(pt.net)}`}</title>
                </circle>
              ))}
            </svg>
          )}
        </div>

        <div className="card metric">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200 mb-3">
            PAYMENT METHOD BREAKDOWN
          </h3>
          <div className="divide-y divide-white/5">
            {paymentBreakdown.map((pm) => (
              <div key={pm.method} className="flex items-center gap-3 py-1.5">
                <span className="w-14 text-xs text-zinc-300 shrink-0">{pm.method}</span>
                <div className="flex-1 h-2 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full bg-[var(--maroon)] rounded-full"
                    style={{ width: `${Math.min(100, pm.share)}%` }}
                  />
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xs font-semibold text-white tabular-nums">{money(pm.rev)}</span>
                  <span className="text-[11px] text-zinc-400 ml-1.5">
                    {pm.count} orders • {pm.share}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">{tableTitle}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="bg-[#121215] border border-white/10 rounded-lg px-2.5 py-1 text-xs text-zinc-200"
              value={rowDim}
              onChange={(e) => { setRowDim(e.target.value); setPage(1) }}
              aria-label="Rows"
            >
              <option value="period">Rows: Period</option>
              <option value="category">Rows: Category</option>
              <option value="brand">Rows: Brand</option>
            </select>
            <select
              className="bg-[#121215] border border-white/10 rounded-lg px-2.5 py-1 text-xs text-zinc-200"
              value={colDim}
              onChange={(e) => setColDim(e.target.value)}
              aria-label="Columns"
            >
              <option value="channel">Cols: Channel</option>
              <option value="payment">Cols: Payment Method</option>
              <option value="status">Cols: Order Status</option>
            </select>
            <select
              className="bg-[#121215] border border-white/10 rounded-lg px-2.5 py-1 text-xs text-zinc-200"
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              aria-label="Metric"
            >
              <option value="net">Metric: Net Revenue (₱)</option>
              <option value="gross">Metric: Gross Revenue (₱)</option>
              <option value="count">Metric: Order Count</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10">
                <th className="py-2 px-4 text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                  {nice(rowDim)}
                </th>
                {crossTab.colKeys.map((ck) => (
                  <th
                    key={ck}
                    className="py-2 px-4 text-[11px] uppercase tracking-wider text-zinc-400 font-semibold text-right"
                  >
                    {crossTab.colLabels[ck] || ck}
                  </th>
                ))}
                <th className="py-2 px-4 text-[11px] uppercase tracking-wider text-zinc-400 font-semibold text-right">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {pagedRows.map((r) => {
                const clickable = rowDim === "period" && (granularity === "yearly" || granularity === "quarterly")
                return (
                  <tr
                    key={r.key}
                    onClick={() => clickable && handleDrill(r.key)}
                    className="border-b border-white/5 hover:bg-white/[0.02]"
                    style={{ cursor: clickable ? "pointer" : "default" }}
                  >
                    <td className="py-2 px-4 text-xs font-medium text-white">{r.label}</td>
                    {crossTab.colKeys.map((ck) => (
                      <td key={ck} className="py-2 px-4 text-xs text-zinc-300 text-right tabular-nums">
                        {formatMetric(r.cols[ck])}
                      </td>
                    ))}
                    <td className="py-2 px-4 text-xs font-semibold text-white text-right tabular-nums">
                      {formatMetric(r.total)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-white/15 bg-white/[0.03] font-semibold text-white">
                <td className="py-2.5 px-4 text-xs maroon uppercase tracking-wider">SUMMARY TOTAL</td>
                {crossTab.colKeys.map((ck) => (
                  <td key={ck} className="py-2.5 px-4 text-xs text-right tabular-nums">
                    {formatMetric(crossTab.colTotals[ck])}
                  </td>
                ))}
                <td className="py-2.5 px-4 text-xs text-right tabular-nums">
                  {formatMetric(crossTab.grandTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-white/10 text-xs text-zinc-400">
          <span>
            Showing {startItem}–{endItem} of {crossTab.rows.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              className="px-2.5 py-1 rounded border border-white/10 bg-[#121215] hover:bg-white/5 disabled:opacity-40"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                className={
                  n === page
                    ? "px-2.5 py-1 rounded bg-[var(--maroon)] text-white font-medium"
                    : "px-2.5 py-1 rounded border border-white/10 bg-[#121215] hover:bg-white/5 text-zinc-300"
                }
                onClick={() => setPage(n)}
              >
                {n}
              </button>
            ))}
            <button
              className="px-2.5 py-1 rounded border border-white/10 bg-[#121215] hover:bg-white/5 disabled:opacity-40"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  )
}
function UsersPage() {
  const { data, user, run, notify, navigate } = useApp()
  const [editing, setEditing] = useSessionState("jacoh-user-editing", null)
  const [form, setForm] = useSessionState(`jacoh-draft-user-${editing?.id || "new"}`, { name: "", email: "", phone: "" })
  const [inviting, setInviting] = useState(false)
  const save = async (e) => {
    e.preventDefault()
    if (inviting) return
    if (!form.name.trim()) return notify("Full name is required.")
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      return notify("Enter a valid email.")
    if (!/^(\+63|09)/.test(form.phone))
      return notify("Phone must begin with +63 or 09.")
    if (
      [...data.staff, ...data.customers].some(
        (a) => a.email.toLowerCase() === form.email.toLowerCase(),
      )
    )
      return notify("Email already in use.")
    setInviting(true)
    try {
      const row = await run(
        () =>
          db.inviteStaff({
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            organizationId: user?.organizationId,
          }),
        null,
      )
      if (row) {
        await db.log(user, `Invited staff ${form.name.trim()}`, "Users")
        setEditing(null)
        notify(
          `Staff added. A link to set their password was sent to ${form.email.trim()}.`,
        )
      }
    } finally {
      setInviting(false)
    }
  }
  const changeStatus = async (member) => {
    if (member.id === user.id)
      return notify("You cannot change your own account.")
    const isActive = member.status === "active"
    if (
      isActive &&
      !window.confirm(`Deactivate ${member.name}? They will no longer be able to log in.`)
    ) {
      return
    }
    const res = await run(
      () => db.manageStaff(member.id, "toggle_status"),
      isActive ? "Staff deactivated." : "Staff activated.",
    )
    if (res) {
      await db.log(
        user,
        `${isActive ? "Deactivated" : "Activated"} staff ${member.name}`,
        "Users",
      )
    }
  }
  const cancel = (member) =>
    run(
      () => db.remove("staff", member.id),
      "Pending staff invitation cancelled.",
    )
  return (
    <>
      <Heading
        title={
          <>
            PORTAL <span className="maroon">USERS.</span>
          </>
        }
        description="Owner and Staff access to the JACOH STEP Portal."
        action={
          <button
            className="btn primary"
            onClick={() => {
              setForm({ name: "", email: "", phone: "" })
              setEditing({})
            }}
          >
            <Plus size={16} /> Add staff
          </button>
        }
      />
      <div className="toggle staff-single-tab">
        <button className="selected">All staff</button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email / Phone</th>
              <th>Role</th>
              <th>Status</th>
              <th>Joined</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.staff.map((member) => (
              <tr key={member.id}>
                <td>
                  <strong>{member.name}</strong>
                  {member.id === user.id && (
                    <span className="amber"> · You</span>
                  )}
                </td>
                <td>
                  {member.email}
                  <div className="muted">{member.phone}</div>
                </td>
                <td>
                  <Status value={roleLabel(member.role)} />
                </td>
                <td>
                  <Status value={member.status} />
                </td>
                <td>{date(member.createdAt)}</td>
                <td>
                  <div className="row-actions">
                    <button
                      className="btn small"
                      disabled={member.id === user.id}
                      onClick={() => {
                        setForm(member)
                        setEditing(member)
                      }}
                    >
                      Edit
                    </button>
                    {member.status === "pending-setup" ? (
                      <>
                        <button
                          className="btn small"
                          onClick={() =>
                            notify(
                              `Password setup link resent to ${member.email}.`,
                            )
                          }
                        >
                          Resend link
                        </button>
                        <button
                          className="btn small danger"
                          onClick={() => cancel(member)}
                        >
                          Cancel
                        </button>
                        <button
                          className="btn small"
                          onClick={() =>
                            navigate(`/set-password/${member.setupToken}`)
                          }
                        >
                          Preview password link
                        </button>
                      </>
                    ) : member.id !== user.id ? (
                      <button
                        className={`btn small ${member.status === "active" ? "danger" : ""}`}
                        onClick={() => changeStatus(member)}
                      >
                        {member.status === "active"
                          ? "Deactivate"
                          : "Activate"}
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <Modal
          title={editing.id ? "EDIT STAFF" : "ADD STAFF"}
          onClose={() => setEditing(null)}
        >
          <form
            onSubmit={
              editing.id
                ? async (e) => {
                    e.preventDefault()
                    const res = await run(
                      () =>
                        db.manageStaff(editing.id, "update", {
                          name: form.name,
                          phone: form.phone,
                          role: editing.id !== user.id ? form.role : undefined,
                        }),
                      "Staff updated.",
                    )
                    if (res) {
                      await db.log(user, `Updated staff ${form.name}`, "Users")
                      setEditing(null)
                    }
                  }
                : save
            }
          >
            {[
              ["name", "Full name"],
              ["email", "Email"],
              ["phone", "Phone number"],
            ].map(([key, label]) => (
              <Field key={key} label={label}>
                <input
                  required
                  type={key === "email" ? "email" : "text"}
                  disabled={Boolean(editing.id) && key === "email"}
                  value={form[key] || ""}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </Field>
            ))}
            {editing.id && editing.id !== user.id ? (
              <Field label="Role">
                <select
                  value={form.role || "staff"}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  <option value="staff">Staff</option>
                  <option value="owner">Owner</option>
                </select>
              </Field>
            ) : (
              <div className="fixed-role">
                <strong>Role: {editing.id ? roleLabel(form.role || "staff") : "Staff"}</strong>
                <span className="muted">
                  Can handle sales and orders. View-only access to products and
                  inventory.
                </span>
              </div>
            )}
            <button className="btn primary modal-submit" disabled={!editing.id && inviting}>
              {editing.id ? "Save changes" : inviting ? "Sending invite..." : "Add staff"}
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
function Feedback() {
  const { data, user, run } = useApp()
  const [tab, setTab] = useSessionState("jacoh-feedback-tab", "Inquiries")
  const [selected, setSelected] = useState(null)
  const [lotsVariant, setLotsVariant] = useState(null)
  const [lotsRows, setLotsRows] = useState([])
  const [reply, setReply] = useState("")
  const rows = tab === "Inquiries" ? data.inquiries : data.reviews
  const submit = async (e) => {
    e.preventDefault()
    let table = tab === "Inquiries" ? "inquiries" : "reviews"
    await run(
      () => db.saveFeedbackReply(table, selected.id, reply, user),
      "Reply saved.",
    )
    setSelected(null)
    setReply("")
  }
  return (
    <>
      <Heading
        title={
          <>
            HEAR THEM <span className="maroon">OUT.</span>
          </>
        }
        description="Questions and honest reviews deserve thoughtful replies."
      />
      <div className="toggle" style={{ maxWidth: 320, marginBottom: 20 }}>
        {["Inquiries", "Reviews"].map((x) => (
          <button
            className={tab === x ? "selected" : ""}
            onClick={() => setTab(x)}
          >
            {x} (
            {x === "Inquiries" ? data.inquiries.length : data.reviews.length})
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        {rows.map((row) => (
          <div
            className="card"
            style={{
              padding: 18,
              display: "flex",
              justifyContent: "space-between",
              gap: 18,
              alignItems: "center",
            }}
            key={row.id}
          >
            <div>
              <span className="amber" style={{ fontSize: 11 }}>
                {customerName(
                  data.customers.find((c) => c.id === row.customerId),
                )}{" "}
                · {date(row.date)}
              </span>
              <h3 style={{ margin: "7px 0" }}>
                {tab === "Inquiries"
                  ? row.subject
                  : data.products.find((p) => p.id === row.productId)?.name}
              </h3>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {row.message || row.comment}
              </p>
              {row.reply && (
                <p
                  style={{
                    fontSize: 12,
                    margin: "10px 0 0",
                    borderLeft: "2px solid #641B33",
                    paddingLeft: 10,
                  }}
                >
                  Reply by{" "}
                  {data.staff.find((s) => s.id === row.repliedByStaffId)?.name}{" "}
                  ({data.staff.find((s) => s.id === row.repliedByStaffId)?.role}
                  ) · {date(row.repliedAt)}
                  <br />
                  {row.reply}
                </p>
              )}
            </div>
            <div style={{ textAlign: "right" }}>
              {tab === "Inquiries" ? (
                <Status value={row.status} />
              ) : (
                <span className="amber">{"★".repeat(row.rating)}</span>
              )}
              <div style={{ marginTop: 10 }}>
                {tab === "Inquiries" && (
                  <button
                    className="btn small"
                    onClick={() =>
                      run(
                        () =>
                          db.setInquiryStatus(
                            row.id,
                            row.status === "Open" ? "Resolved" : "Open",
                            user,
                          ),
                        `Inquiry marked ${
                          row.status === "Open" ? "resolved" : "open"
                        }.`,
                      )
                    }
                  >
                    Mark {row.status === "Open" ? "Resolved" : "Open"}
                  </button>
                )}
                <button
                  className="btn small"
                  style={{ marginLeft: 6 }}
                  onClick={() => {
                    setSelected(row)
                    setReply(row.reply || "")
                  }}
                >
                  {row.reply ? "Edit reply" : "Reply"} <Send size={13} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {selected && (
        <Modal
          title={tab === "Inquiries" ? "Reply to inquiry" : "Reply to review"}
          onClose={() => setSelected(null)}
        >
          <p className="muted">{selected.message || selected.comment}</p>
          <form onSubmit={submit}>
            <Field label="Your response">
              <textarea
                required
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
            </Field>
            <button
              className="btn primary"
              style={{ width: "100%", marginTop: 16 }}
            >
              Send reply
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
function Activity() {
  const { data } = useApp()
  const [search, setSearch] = useSessionState("jacoh-act-search", "")
  const [module, setModule] = useSessionState("jacoh-act-module", "")
  const [type, setType] = useSessionState("jacoh-act-type", "All")
  const [page, setPage] = useSessionState("jacoh-act-page", 1)
  let rows = data.activityLogs
    .filter(
      (l) =>
        (
          l.action +
          " " +
          l.role +
          " " +
          (data.staff.find((s) => s.id === l.staffId)?.name || "")
        )
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!module || l.module === module) &&
        (type === "All" ||
          (type === "System"
            ? l.role === "system"
            : ["owner", "staff"].includes(l.role))),
    )
    .sort((a, b) => new Date(b.date) - new Date(a.date))
  return (
    <>
      <Heading
        title={
          <>
            EVERY MOVE, <span className="maroon">ON RECORD.</span>
          </>
        }
        description="Searchable activity across the footwear organization."
      />
      <div className="toolbar">
        <input
          value={search}
          placeholder="Search actions or staff"
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
        <select
          value={module}
          onChange={(e) => {
            setModule(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All modules</option>
          {[...new Set(data.activityLogs.map((x) => x.module))].map((x) => (
            <option>{x}</option>
          ))}
        </select>
        <select
          value={type}
          onChange={(event) => {
            setType(event.target.value)
            setPage(1)
          }}
        >
          <option>All</option>
          <option>Staff actions</option>
          <option>System</option>
        </select>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Person</th>
              <th>Role</th>
              <th>Action</th>
              <th>Covered period / result</th>
              <th>Module</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice((page - 1) * 15, page * 15).map((l) => (
              <tr key={l.id}>
                <td>{datetime(l.date)}</td>
                <td>
                  {data.staff.find((s) => s.id === l.staffId)?.name ||
                    customerName(
                      data.customers.find((c) => c.id === l.customerId),
                    ) ||
                    "System"}
                </td>
                <td>{roleLabel(l.role)}</td>
                <td>{l.action}</td>
                <td>{l.detail || blank}</td>
                <td>{l.module}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} setPage={setPage} total={rows.length} limit={15} />
    </>
  )
}
function MyInquiries() {
  const { data, user, run } = useApp()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const params = new URLSearchParams(location.search)
  const productId = params.get("productId") || ""
  const [showForm, setShowForm] = useSessionState(
    "jacoh-draft-inquiry-open",
    params.get("ask") === "1" || !!productId,
  )
  const clearInquiryParams = () => {
    if (searchParams.has("ask") || searchParams.has("productId")) {
      const next = new URLSearchParams(searchParams)
      next.delete("ask")
      next.delete("productId")
      setSearchParams(next, { replace: true })
    }
  }
  const closeForm = () => {
    setShowForm(false)
    clearInquiryParams()
  }
  const [form, setForm] = useSessionState("jacoh-draft-inquiry", {
    subject: productId ? "Product question" : "Sizing help",
    orderId: "",
    productId,
    message: "",
  })
  const rows = data.inquiries
    .filter((inquiry) => inquiry.customerId === user.id)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
  const orders = data.transactions
    .filter(
      (transaction) =>
        transaction.customerId === user.id &&
        transaction.channel === "online-order",
    )
    .sort((a, b) => new Date(b.date) - new Date(a.date))
  useEffect(() => {
    localStorage.setItem(
      `jacoh-inquiry-replies-seen-${user.id}`,
      new Date().toISOString(),
    )
  }, [user.id])
  const submit = async (event) => {
    event.preventDefault()
    const result = await run(
      () => db.saveInquiry({ ...form, customerId: user.id }, user),
      "Your inquiry was sent and is now Open.",
    )
    if (result) {
      setForm({
        subject: "Sizing help",
        orderId: "",
        productId: "",
        message: "",
      })
      closeForm()
    }
  }
  return (
    <>
      <Heading
        eyebrow="WE'RE HERE TO HELP"
        title={
          <>
            MY <span className="maroon">INQUIRIES.</span>
          </>
        }
        description="Ask about sizing, delivery, products, or an existing order."
        action={
          <button className="btn primary" onClick={() => setShowForm(true)}>
            <Send size={15} /> New inquiry
          </button>
        }
      />
      <div style={{ display: "grid", gap: 12 }}>
        {rows.map((inquiry) => {
          const staff = data.staff.find(
            (member) => member.id === inquiry.repliedByStaffId,
          )
          return (
            <div className="card" style={{ padding: 20 }} key={inquiry.id}>
              <div className="selection-heading">
                <div>
                  <span className="amber" style={{ fontSize: 11 }}>
                    {date(inquiry.date)}
                  </span>
                  <h3 style={{ margin: "6px 0" }}>{inquiry.subject}</h3>
                </div>
                <Status value={inquiry.status} />
              </div>
              <p className="muted">{inquiry.message}</p>
              {inquiry.reply && (
                <div className="inquiry-reply">
                  <strong>
                    {staff?.name || "JACOH STEP Support"} ·{" "}
                    {roleLabel(staff?.role || "owner")}
                  </strong>
                  <small>{date(inquiry.repliedAt)}</small>
                  <p>{inquiry.reply}</p>
                </div>
              )}
            </div>
          )
        })}
        {!rows.length && (
          <Empty text="You have no inquiries yet. Ask us anything about your next pair." />
        )}
      </div>
      {showForm && (
        <Modal
          title="New inquiry / Ask a question"
          onClose={closeForm}
        >
          <form onSubmit={submit}>
            <Field label="Subject">
              <select
                required
                value={form.subject}
                onChange={(event) =>
                  setForm({ ...form, subject: event.target.value })
                }
              >
                {[
                  "Sizing help",
                  "Delivery question",
                  "Order issue",
                  "Product question",
                  "Other",
                ].map((subject) => (
                  <option key={subject}>{subject}</option>
                ))}
              </select>
            </Field>
            <Field label="Order (optional)">
              <select
                value={form.orderId}
                onChange={(event) =>
                  setForm({ ...form, orderId: event.target.value })
                }
              >
                <option value="">No order selected</option>
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    #{order.id.slice(0, 8)} · {date(order.date)} ·{" "}
                    {order.status}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Message">
              <textarea
                required
                value={form.message}
                onChange={(event) =>
                  setForm({ ...form, message: event.target.value })
                }
              />
            </Field>
            <button
              className="btn primary"
              style={{ width: "100%", marginTop: 16 }}
            >
              Send inquiry
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
function Profile() {
  const { user, run, data, refresh } = useApp()
  const [form, setForm] = useState({ ...user })
  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(user?.avatarUrl || "")
  const [pass, setPass] = useState({ old: "", next: "", confirm: "" })
  const table = user.role === "customer" ? "customers" : "staff"
  const initials =
    (user?.name || user?.email || "S")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "S"
  return (
    <>
      <Heading
        title={
          <>
            MY <span className="maroon">PROFILE.</span>
          </>
        }
        description="Manage your personal account details and password."
      />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))",
          gap: 18,
        }}
      >
        <div className="card" style={{ padding: 24 }}>
          <h3>
            Personal details <Status value={roleLabel(user.role)} />
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              await run(async () => {
                if (user.role === "customer") {
                  if (form.phone && !/^\+639\d{9}$/.test(form.phone))
                    throw Error("Enter a valid Philippine mobile number (+639XXXXXXXXX).")
                  if (
                    [...data.customers, ...data.staff].some(
                      (account) =>
                        account.id !== user.id &&
                        account.email.toLowerCase() ===
                          form.email.toLowerCase(),
                    )
                  )
                    throw Error("This email is already registered.")
                }
                if (user.role === "customer") {
                  await db.saveCustomerProfile(user.id, {
                    firstName: form.firstName,
                    lastName: form.lastName,
                    phone: form.phone || "",
                    address: form.address || "",
                    city: form.city || "",
                    province: form.province || "",
                  })
                  await refresh()
                } else {
                  let avatarUrl = user?.avatarUrl || ""
                  if (photoFile) {
                    avatarUrl = await db.uploadStaffAvatar(photoFile)
                  }
                  const updatedUser = await db.saveStaffProfile({
                    name: form.name,
                    phone: form.phone || "",
                    avatarUrl: photoFile ? avatarUrl : undefined,
                  })
                  setPhotoFile(null)
                  setPhotoPreview(updatedUser.avatarUrl || avatarUrl || "")
                  await refresh(false, updatedUser)
                }
                await db.log(user, "Updated profile", "Profile")
              }, "Profile updated.")
            }}
          >
            {user.role === "customer" ? (
              <>
                <Field label="First name">
                  <input
                    required
                    value={form.firstName || ""}
                    onChange={(e) =>
                      setForm({ ...form, firstName: e.target.value })
                    }
                  />
                </Field>
                <Field label="Last name">
                  <input
                    required
                    value={form.lastName || ""}
                    onChange={(e) =>
                      setForm({ ...form, lastName: e.target.value })
                    }
                  />
                </Field>
              </>
            ) : (
              <>
                <Field label="Photo">
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
                    {photoPreview ? (
                      <img
                        src={photoPreview}
                        alt={user?.name || "Profile"}
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: "50%",
                          objectFit: "cover",
                          border: "1px solid #333",
                        }}
                      />
                    ) : (
                      <span
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: "50%",
                          background: "#641B33",
                          color: "#fff",
                          fontSize: 16,
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {initials}
                      </span>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (!file) return
                        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                          run(() => {
                            throw Error("Only JPEG, PNG, or WebP images are allowed.")
                          })
                          event.target.value = ""
                          return
                        }
                        if (file.size > 2 * 1024 * 1024) {
                          run(() => {
                            throw Error("Photo must be 2 MB or smaller.")
                          })
                          event.target.value = ""
                          return
                        }
                        setPhotoFile(file)
                        setPhotoPreview(URL.createObjectURL(file))
                      }}
                    />
                  </div>
                  <small className="muted">JPEG, PNG, or WebP up to 2 MB.</small>
                </Field>
                <Field label="Full name">
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </Field>
              </>
            )}
            <Field label="Email (contact admin to change)">
              <input
                type="email"
                required
                value={form.email}
                disabled={user.role !== "customer"}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field label={user.role === "customer" ? "Phone (optional)" : "Phone"}>
              <input
                required={user.role !== "customer"}
                value={form.phone || ""}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            {user.role === "customer" && (
              <>
                <div className="muted" style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", marginTop: 8 }}>
                  Delivery details (optional)
                </div>
                {["address", "city", "province"].map((k) => (
                  <Field key={k} label={nice(k)}>
                    <input
                      value={form[k] || ""}
                      onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                    />
                  </Field>
                ))}
              </>
            )}
            <button className="btn primary" style={{ marginTop: 18 }}>
              Save profile
            </button>
          </form>
        </div>
        <div className="card" style={{ padding: 24 }}>
          <h3>Change password</h3>
          <p className="muted" style={{ fontSize: 12 }}>
            Use at least 8 characters with a letter and a number.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              await run(async () => {
                if (pass.next !== pass.confirm)
                  throw Error("New passwords do not match.")
                if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(pass.next))
                  throw Error(
                    "New password must have 8+ characters with a letter and a number.",
                  )
                await db.verifyAndChangePassword(user.email, pass.old, pass.next)
                await db.log(user, "Changed password", "Profile")
              }, "Password changed.")
              setPass({ old: "", next: "", confirm: "" })
            }}
          >
            {[
              ["old", "Current password"],
              ["next", "New password"],
              ["confirm", "Confirm password"],
            ].map(([k, label]) => (
              <Field label={label}>
                <input
                  required
                  type="password"
                  value={pass[k]}
                  onChange={(e) => setPass({ ...pass, [k]: e.target.value })}
                />
              </Field>
            ))}
            <button className="btn primary" style={{ marginTop: 18 }}>
              Change password
            </button>
          </form>
        </div>
      </div>
    </>
  )
}
const customerNotifications = []
function useCustomerNotifications(user) {
  const storageKey = `jacoh-customer-notifications-read-${user?.id || "guest"}`
  const [readIds, setReadIds] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(storageKey) || "[]"))
    } catch {
      return new Set()
    }
  })
  useEffect(() => {
    try {
      setReadIds(new Set(JSON.parse(localStorage.getItem(storageKey) || "[]")))
    } catch {
      setReadIds(new Set())
    }
  }, [storageKey])
  const save = (next) => {
    setReadIds(next)
    localStorage.setItem(storageKey, JSON.stringify([...next]))
  }
  const markRead = (id) => {
    const next = new Set(readIds)
    next.add(id)
    save(next)
  }
  const markAllRead = () =>
    save(new Set(customerNotifications.map((item) => item.id)))
  const notifications = customerNotifications.map((item) => ({
    ...item,
    read: !item.unread || readIds.has(item.id),
  }))
  return {
    notifications,
    unreadCount: notifications.filter((item) => !item.read).length,
    markRead,
    markAllRead,
  }
}
function NotificationItem({ notification, onRead }) {
  const Icon = notification.icon
  return (
    <button
      className={
        "customer-notification-item " + (notification.read ? "read" : "unread")
      }
      onClick={() => onRead(notification.id)}
    >
      <span className="customer-notification-icon">
        <Icon size={17} />
      </span>
      <span className="customer-notification-copy">
        <strong>{notification.title}</strong>
        <span>{notification.description}</span>
        <small>{notification.time}</small>
      </span>
      {!notification.read && (
        <span className="customer-notification-unread" aria-label="Unread" />
      )}
    </button>
  )
}
function NotificationList({ notifications, onRead }) {
  if (!notifications.length)
    return (
      <div className="customer-notification-empty">
        <BellOff size={27} />
        <strong>No notifications yet</strong>
        <span>
          We'll let you know about your orders, deals, and restocks here.
        </span>
      </div>
    )
  return (
    <div className="customer-notification-list">
      {["Today", "Earlier"].map((group) => {
        const items = notifications.filter((item) => item.group === group)
        return items.length ? (
          <div key={group}>
            <div className="customer-notification-group">{group}</div>
            {items.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                onRead={onRead}
              />
            ))}
          </div>
        ) : null
      })}
    </div>
  )
}
function NotificationBell({
  notifications = [],
  unreadCount = 0,
  markRead = () => {},
  markAllRead = () => {},
}) {
  const { user } = useApp()
  if (!user) return null
  const navigate = useNavigate()
  const root = useRef(null)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState("All")
  useEffect(() => {
    if (!open) return
    const close = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false)
    }
    const escape = (event) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", close)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("mousedown", close)
      document.removeEventListener("keydown", escape)
    }
  }, [open])
  const visible =
    tab === "Unread"
      ? notifications.filter((notification) => !notification.read)
      : notifications
  return (
    <div className="customer-notification-root" ref={root}>
      <button
        className={
          "btn ghost small notification-bell " + (open ? "active" : "")
        }
        onClick={() => setOpen(!open)}
        aria-label="Notifications"
        aria-expanded={open}
      >
        <Bell size={21} />
        {unreadCount > 0 && (
          <span className="customer-notification-count">{unreadCount}</span>
        )}
      </button>
      {open && (
        <div className="card customer-notification-panel">
          <div className="customer-notification-header">
            <h3>Notifications</h3>
            <button
              className="text-link"
              onClick={markAllRead}
              disabled={!unreadCount}
            >
              Mark all as read
            </button>
          </div>
          <div className="customer-notification-tabs">
            {["All", "Unread"].map((name) => (
              <button
                key={name}
                className={tab === name ? "active" : ""}
                onClick={() => setTab(name)}
              >
                {name}
                {name === "Unread" ? ` (${unreadCount})` : ""}
              </button>
            ))}
          </div>
          <NotificationList notifications={visible} onRead={markRead} />
          <button
            className="text-link customer-notification-footer"
            onClick={() => {
              setOpen(false)
              navigate("/shop/notifications")
            }}
          >
            View all notifications <ArrowRight size={13} />
          </button>
        </div>
      )}
    </div>
  )
}
function NotificationsPage({ notifications, markRead, markAllRead }) {
  return (
    <>
      <Heading
        eyebrow="YOUR ACCOUNT"
        title={
          <>
            YOUR <span className="maroon">NOTIFICATIONS.</span>
          </>
        }
        action={
          <button className="text-link" onClick={markAllRead}>
            Mark all as read
          </button>
        }
      />
      <div className="card customer-notifications-page">
        <NotificationList notifications={notifications} onRead={markRead} />
      </div>
    </>
  )
}
function StoreShell({ productRoute = false, publicSection = "" }) {
  const { data, user, cart, logout, navigate, requestAuth } = useApp()
  const { section: routeSection } = useParams()
  const section = publicSection || routeSection
  const location = useLocation()
  const [search, setSearch] = useState("")
  const [focus, setFocus] = useState(false)
  const [menu, setMenu] = useState(false)
  const [account, setAccount] = useState(false)
  const [brandsOpen, setBrandsOpen] = useState(false)
  const notificationState = useCustomerNotifications(user)
  const [replySeenAt, setReplySeenAt] = useState(() =>
    user
      ? localStorage.getItem(`jacoh-inquiry-replies-seen-${user.id}`) || ""
      : "",
  )
  const unreadReplies = user
    ? data.inquiries.filter(
        (inquiry) =>
          inquiry.customerId === user.id &&
          inquiry.reply &&
          (!replySeenAt || new Date(inquiry.repliedAt) > new Date(replySeenAt)),
      ).length
    : 0
  const kidsCategory = data.categories.find(
    (category) => category.name === "Kids",
  )
  const matches = data.products
    .filter((product) => {
      const brand = data.brands.find((item) => item.id === product.brandId)
      const query = search.toLowerCase()
      return (
        product.status === "active" &&
        (product.name.toLowerCase().includes(query) ||
          brand?.name.toLowerCase().includes(query))
      )
    })
    .slice(0, 5)
  const submitSearch = (event) => {
    event.preventDefault()
    navigate(search ? "/shop?q=" + encodeURIComponent(search) : "/shop")
    setFocus(false)
    setMenu(false)
  }
  return (
    <div>
      <header className="store-header">
        <div className="store-container">
          <div className="store-nav">
            <button
              className="btn small mobile-menu"
              onClick={() => setMenu(!menu)}
              aria-label="Toggle catalog navigation"
            >
              <Menu size={18} />
            </button>
            <Link to="/" aria-label="Go to home">
              <Logo />
            </Link>
            <div className="store-search">
              <form className="store-search-form" onSubmit={submitSearch}>
                <div className="icon-field">
                  <Search size={18} />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    onFocus={() => setFocus(true)}
                    onBlur={() => setTimeout(() => setFocus(false), 200)}
                    placeholder="Search shoes..."
                    aria-label="Search catalog"
                  />
                </div>
                <button className="btn primary store-search-button">
                  <Search size={17} />
                  <span>Search</span>
                </button>
              </form>
              {focus && search && (
                <div className="card store-search-results">
                  {matches.length ? (
                    matches.map((product) => (
                      <Link
                        key={product.id}
                        to={"/shop/product/" + product.id}
                        onClick={() => {
                          setSearch("")
                          setFocus(false)
                        }}
                        className="store-search-result"
                      >
                        <img src={product.images[0]} alt="" />
                        <span>{product.name}</span>
                        <strong className="amber">
                          {money(productPrice(product))}
                        </strong>
                      </Link>
                    ))
                  ) : (
                    <div className="muted store-search-empty">
                      No products found
                    </div>
                  )}
                  <button
                    className="text-link store-search-all"
                    onMouseDown={submitSearch}
                  >
                    See all results <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>
            <NotificationBell {...notificationState} />
            <div className="store-account" style={{ position: "relative" }}>
              <button
                className="btn ghost small"
                onClick={() => setAccount(!account)}
                aria-label="Account menu"
              >
                <CircleUserRound size={22} />
                <span className="hide-mobile">
                  {user ? "Account" : "Sign in"}
                </span>
              </button>
              {account && (
                <div className="card account-menu">
                  {user ? (
                    <>
                      {["owner", "staff", "super_admin"].includes(user.role) ? (
                        <>
                          <Link
                            to="/admin/dashboard"
                            onClick={() => setAccount(false)}
                            className="nav-link"
                          >
                            Go to Dashboard
                          </Link>
                          <Link
                            to="/staff/profile"
                            onClick={() => setAccount(false)}
                            className="nav-link"
                          >
                            My Account
                          </Link>
                        </>
                      ) : (
                        [
                          ["My Orders", "orders"],
                          ["My Inquiries", "inquiries"],
                          ["Profile", "profile"],
                        ].map(([label, path]) => (
                        <Link
                          key={path}
                          to={"/shop/" + path}
                          onClick={() => {
                            setAccount(false)
                            if (path === "inquiries") {
                              const seen = new Date().toISOString()
                              localStorage.setItem(
                                `jacoh-inquiry-replies-seen-${user.id}`,
                                seen,
                              )
                              setReplySeenAt(seen)
                            }
                          }}
                          className="nav-link"
                        >
                          {label}
                          {label === "My Inquiries" && unreadReplies > 0 && (
                            <span className="badge">{unreadReplies}</span>
                          )}
                        </Link>
                      )))}
                      <button
                        onClick={() => {
                          setAccount(false)
                          logout()
                        }}
                        className="nav-link account-menu-button"
                      >
                        Log out
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="nav-link account-menu-button"
                        onClick={() => {
                          setAccount(false)
                          requestAuth(location.pathname + location.search)
                        }}
                      >
                        Log in
                      </button>
                      <Link
                        className="nav-link"
                        to="/signup"
                        state={{ from: location.pathname + location.search }}
                        onClick={() => setAccount(false)}
                      >
                        Create account
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>
            <button
              className="btn ghost small store-cart-button"
              onClick={() =>
                user
                  ? navigate("/shop/cart")
                  : requestAuth(location.pathname + location.search)
              }
              aria-label="Shopping cart"
            >
              <ShoppingBag size={21} />
              <span className="badge">
                {cart.reduce((total, item) => total + item.qty, 0)}
              </span>
            </button>
          </div>
          <nav className={"store-links " + (menu ? "open" : "")}>
            <Link to="/shop" onClick={() => setMenu(false)}>
              Shop All
            </Link>
            <Link to="/shop?collection=new" onClick={() => setMenu(false)}>
              New Arrivals
            </Link>
            <Link to="/shop?gender=Male" onClick={() => setMenu(false)}>
              Men
            </Link>
            <Link to="/shop?gender=Female" onClick={() => setMenu(false)}>
              Women
            </Link>
            <Link to="/shop?gender=Unisex" onClick={() => setMenu(false)}>
              Unisex
            </Link>
            <Link
              to="/shop?gender=Kids"
              onClick={() => setMenu(false)}
            >
              Kids
            </Link>
            <div className="brand-navigation">
              <button
                className="store-link-button"
                onClick={() => setBrandsOpen(!brandsOpen)}
                aria-expanded={brandsOpen}
              >
                Brands <ChevronDown size={15} />
              </button>
              {brandsOpen && (
                <div
                  className="card brand-navigation-menu"
                  style={{ maxHeight: 360, overflowY: "auto" }}
                >
                  {data.brands.map((brand) => (
                    <Link
                      key={brand.id}
                      to={"/shop?brand=" + brand.id}
                      onClick={() => {
                        setBrandsOpen(false)
                        setMenu(false)
                      }}
                    >
                      <Brand compact name={brand.name} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </nav>
        </div>
      </header>
      <main className="store-container store-main">
        {productRoute ? (
          <ProductDetail />
        ) : (
          {
            shop: <Catalog />,
            cart: <Cart />,
            checkout: <Checkout />,
            success: <Success />,
            orders: <MyOrders />,
            inquiries: <MyInquiries />,
            notifications: <NotificationsPage {...notificationState} />,
            dashboard: <CustomerDashboard />,
            profile: <Profile />,
          }[section] || <Navigate to="/shop" />
        )}
      </main>
      <footer className="store-footer">
        <div className="store-container store-footer-inner">
          <div>
            <Logo />
            <p className="muted store-footer-copy">
              Premium footwear for every journey.
              <br />
              JACOH CORP · Philippines
            </p>
          </div>
          <div className="muted store-footer-meta">
            © {new Date().getFullYear()} JACOH STEP &nbsp; · &nbsp; Step into
            your style
          </div>
        </div>
      </footer>
    </div>
  )
}
function SmoothImage({
  src,
  alt = "",
  className = "product-photo",
  style = {},
  loading,
  decoding = "async",
  onLoadFirst,
  ...rest
}) {
  const [shownSrc, setShownSrc] = useState(src)
  const firstLoaded = useRef(false)
  const reqId = useRef(0)

  useEffect(() => {
    if (!src || src === shownSrc) return
    const id = ++reqId.current
    let cancelled = false
    const loader = new Image()
    loader.src = src
    const commit = () => {
      if (cancelled || reqId.current !== id) return
      setShownSrc(src)
    }
    ;(async () => {
      try {
        if (loader.decode) await loader.decode()
      } catch {
        // fallback to immediate swap if decode fails
      }
      commit()
    })()
    return () => {
      cancelled = true
    }
  }, [src, shownSrc])

  return (
    <img
      src={shownSrc}
      alt={alt}
      className={className}
      loading={loading}
      decoding={decoding}
      onLoad={() => {
        if (!firstLoaded.current) {
          firstLoaded.current = true
          onLoadFirst?.()
        }
      }}
      style={style}
      {...rest}
    />
  )
}
function ProductCard({ p }) {
  const { data, addCart, navigate, notify } = useApp()
  const location = useLocation()
  const [size, setSize] = useState("")
  const [selectedColor, setSelectedColor] = useState("")
  const filterColors = (new URLSearchParams(location.search).get("color") || "")
    .split(",")
    .filter(Boolean)
  const filteredColor = filterColors.find((c) => p.colorGalleries?.[c]?.[0]) || ""
  const activeColor = selectedColor || filteredColor
  const productUrl =
    "/shop/product/" +
    p.id +
    (activeColor ? `?color=${encodeURIComponent(activeColor)}` : "")
  const cardImage = cardThumb(
    (activeColor && p.colorGalleries?.[activeColor]?.[0]) || p.images[0],
  )
  const isNew = getNewArrivalIds(data.products).has(p.id)
  let variants = data.productVariants.filter(
    (v) => v.productId === p.id && v.stockQty > 0,
  )
  let unique = sizesForProduct(p).filter((size) =>
    variants.some((variant) => variant.size === size),
  )
  let shades = [
    ...new Set(
      data.productVariants
        .filter((v) => v.productId === p.id)
        .map((v) => v.color),
    ),
  ]
  return (
    <div className="card product-card">
      <div
        className="photo-box clickable"
        style={{ background: "#ffffff" }}
        onClick={() => navigate(productUrl)}
      >
        <SmoothImage
          className="product-photo"
          src={cardImage}
          alt={p.name}
          loading="lazy"
          decoding="async"
          onLoadFirst={() => {
            if (p.colorGalleries) {
              Object.values(p.colorGalleries).forEach((imgs) => {
                if (imgs?.[0] && imgs[0] !== cardImage) {
                  const pre = new Image()
                  pre.src = imgs[0]
                }
              })
            }
          }}
        />
        {isNew && (
          <span
            className="badge"
            style={{
              position: "absolute",
              left: 12,
              top: 12,
              background: "#641B33",
            }}
          >
            NEW
          </span>
        )}
      </div>
      <div className="info">
        <Brand
          compact
          name={data.brands.find((b) => b.id === p.brandId)?.name}
        />
        <Link to={productUrl}>
          <h3 style={{ fontSize: 19, margin: "9px 0 6px" }}>{p.name}</h3>
        </Link>
        <strong className="amber">{money(p.price)}</strong>
        <div style={{ display: "flex", gap: 4, margin: "12px 0" }}>
          {shades.map((c) => (
            <span
              key={c}
              title={c}
              className="swatch"
              onClick={() => setSelectedColor(c)}
              style={{
                background: db.colorHex[c],
                cursor: "pointer",
                outline: activeColor === c ? "2px solid #D9822B" : "none",
                outlineOffset: 1,
              }}
            />
          ))}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <select
            style={{ width: "45%", fontSize: 11, padding: 8 }}
            value={size}
            onChange={(e) => setSize(e.target.value)}
          >
            <option value="">EU size</option>
            {isKidsProduct(p) ? (
              <optgroup
                label={`${productKidsGroup(p).name} · ${productKidsGroup(p).shortAge}`}
              >
                {unique.map((s) => (
                  <option key={s} value={s}>
                    EU {s}
                  </option>
                ))}
              </optgroup>
            ) : (
              unique.map((s) => (
                <option key={s} value={s}>
                  EU {s}
                </option>
              ))
            )}
          </select>
          <button
            className="btn primary small"
            style={{ flex: 1 }}
            onClick={() => {
              if (!size) return notify("Choose a size first.")
              addCart(variants.find((v) => v.size === +size)?.id)
            }}
            disabled={!variants.length}
          >
            <Plus size={13} /> Add to bag
          </button>
        </div>
      </div>
    </div>
  )
}
function StoreRow({ title, eyebrow, products }) {
  return (
    <section style={{ margin: "50px 0" }}>
      <div className="section-head">
        <div>
          <div
            className="amber"
            style={{ fontSize: 11, letterSpacing: ".15em" }}
          >
            {eyebrow}
          </div>
          <h2 style={{ margin: 0 }}>{title}</h2>
        </div>
        <Link to="/shop" className="text-link">
          Shop all <ArrowRight size={14} />
        </Link>
      </div>
      <div className="product-grid">
        {products.map((p) => (
          <ProductCard key={p.id} p={p} />
        ))}
      </div>
    </section>
  )
}
function Catalog() {
  const { data } = useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(location.search)
  const [visible, setVisible] = useSessionState(`jacoh-cat-visible-${location.pathname}${location.search}`, 12)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [kidsSizeGroup, setKidsSizeGroup] = useSessionState(`jacoh-cat-kids-${location.pathname}${location.search}`, "Infant")
  const [priceOpen, setPriceOpen] = useState(false)
  const [priceDraft, setPriceDraft] = useState(
    () => +(params.get("max") || 20000),
  )
  const priceRef = useRef(null)
  useEffect(() => {
    setVisible(12)
    setFiltersOpen(false)
  }, [location.search])
  const get = (key) => params.get(key) || ""
  const values = (key) => get(key).split(",").filter(Boolean)
  const selected = {
    gender: values("gender"),
    category: values("category"),
    brand: values("brand"),
    size: values("size"),
    color: values("color"),
  }
  const kidsCategory = data.categories.find(
    (category) => category.name === "Kids",
  )
  const isMenPage =
    selected.gender.length === 1 && selected.gender[0] === "Male"
  const isWomenPage =
    selected.gender.length === 1 && selected.gender[0] === "Female"
  const isKidsPage =
    (selected.gender.length === 1 && selected.gender[0] === "Kids") ||
    (selected.category.length === 1 && selected.category[0] === kidsCategory?.id)
  const showGender = !isMenPage && !isWomenPage && !isKidsPage
  const max = +(get("max") || 20000)
  useEffect(() => {
    setPriceDraft(max)
    setPriceOpen(false)
  }, [max])
  useEffect(() => {
    if (!priceOpen) return
    const close = (event) => {
      if (!priceRef.current?.contains(event.target)) setPriceOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [priceOpen])
  const update = (key, value) => {
    const next = new URLSearchParams(location.search)
    value ? next.set(key, value) : next.delete(key)
    navigate(next.toString() ? "/shop?" + next : "/shop")
    setVisible(12)
  }
  const toggle = (key, value) => {
    const str = String(value)
    const current = values(key)
    const isSelected = current.includes(str) && current.length === 1
    update(key, isSelected ? "" : str)
  }
  const sold = (product) =>
    data.transactionItems
      .filter(
        (item) =>
          data.productVariants.find((variant) => variant.id === item.variantId)
            ?.productId === product.id,
      )
      .reduce((total, item) => total + item.qty, 0)
  const newArrivalIds = getNewArrivalIds(data.products)
  const matches = (product, excluded = "") => {
    const productVariants = data.productVariants.filter(
      (variant) => variant.productId === product.id,
    )
    const brand = data.brands.find((item) => item.id === product.brandId)
    const query = get("q").toLowerCase()
    return (
      product.status === "active" &&
      (get("collection") !== "new" || newArrivalIds.has(product.id)) &&
      (product.name.toLowerCase().includes(query) ||
        brand?.name.toLowerCase().includes(query)) &&
      (excluded === "gender" ||
        (isMenPage
          ? ["Male", "Unisex"].includes(product.gender)
          : isWomenPage
            ? ["Female", "Unisex"].includes(product.gender)
            : !selected.gender.length ||
              selected.gender.includes(product.gender))) &&
      (excluded === "category" ||
        !selected.category.length ||
        selected.category.includes(product.categoryId)) &&
      (excluded === "brand" ||
        !selected.brand.length ||
        selected.brand.includes(product.brandId)) &&
      (excluded === "size" ||
        !selected.size.length ||
        selected.size.some((size) =>
          productVariants.some(
            (variant) => variant.size === +size && variant.stockQty > 0,
          ),
        )) &&
      (excluded === "color" ||
        !selected.color.length ||
        selected.color.some((color) =>
          productVariants.some((variant) => variant.color === color),
        )) &&
      (excluded === "max" || productPrice(product) <= max)
    )
  }
  const countFor = (group, value) =>
    data.products.filter((product) => {
      if (!matches(product, group)) return false
      if (group === "gender") return product.gender === value
      if (group === "category") return product.categoryId === value
      if (group === "brand") return product.brandId === value
      const productVariants = data.productVariants.filter(
        (variant) => variant.productId === product.id,
      )
      if (group === "size")
        return productVariants.some(
          (variant) => variant.size === +value && variant.stockQty > 0,
        )
      return productVariants.some((variant) => variant.color === value)
    }).length
  let products = data.products.filter((product) => matches(product))
  const sort = get("sort") || "Newest Products"
  if (sort === "Price low to high")
    products.sort((a, b) => productPrice(a) - productPrice(b))
  else if (sort === "Price high to low")
    products.sort((a, b) => productPrice(b) - productPrice(a))
  else if (sort === "Best sellers") products.sort((a, b) => sold(b) - sold(a))
  else products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  const activeKidsGroup =
    KIDS_SIZE_GROUPS.find((group) => group.name === kidsSizeGroup) ||
    KIDS_SIZE_GROUPS[0]
  const activeProductIds = new Set(
    data.products.filter((p) => p.status === "active").map((p) => p.id),
  )
  const sizes = isKidsPage
    ? activeKidsGroup.sizes
    : isMenPage
      ? EU_SIZES.Men
      : isWomenPage
        ? EU_SIZES.Women
        : selected.gender.includes("Unisex")
          ? EU_SIZES.Unisex
          : [
              ...new Set(
                data.productVariants
                  .filter((v) => activeProductIds.has(v.productId))
                  .map((v) => v.size),
              ),
            ].sort((a, b) => a - b)
  const colors = [
    ...new Set(data.productVariants.map((variant) => variant.color)),
  ]
  const activeFilters = [
    ...(get("q") ? [{ key: "q", value: get("q"), label: get("q") }] : []),
    ...selected.gender.map((value) => ({
      key: "gender",
      value,
      label: value === "Male" ? "Men" : value === "Female" ? "Women" : value,
    })),
    ...selected.category.map((value) => ({
      key: "category",
      value,
      label: data.categories.find((item) => item.id === value)?.name,
    })),
    ...selected.brand.map((value) => ({
      key: "brand",
      value,
      label: data.brands.find((item) => item.id === value)?.name,
    })),
    ...selected.size.map((value) => ({
      key: "size",
      value,
      label: `EU ${value}`,
    })),
    ...selected.color.map((value) => ({ key: "color", value, label: value })),
    ...(get("max")
      ? [{ key: "max", value: get("max"), label: `Up to ${money(max)}` }]
      : []),
  ]
  const removeFilter = ({ key, value }) => {
    if (["q", "max"].includes(key)) update(key, "")
    else toggle(key, value)
  }
  const title = get("q")
    ? `Search: ${get("q")}`
    : get("collection") === "new"
      ? "New Arrivals"
      : selected.gender.length === 1
        ? selected.gender[0] === "Male"
          ? "Men"
          : selected.gender[0] === "Female"
            ? "Women"
            : selected.gender[0] === "Kids"
              ? "Kids"
              : "Unisex"
        : selected.category.length === 1
          ? data.categories.find((item) => item.id === selected.category[0])
              ?.name
          : selected.brand.length === 1
            ? data.brands.find((item) => item.id === selected.brand[0])?.name
            : "All Shoes"
  return (
    <>
      <div className="catalog-heading">
        <div className="catalog-breadcrumb">{title || "All Shoes"}</div>
        <h1>{title || "All Shoes"}</h1>
      </div>
      <div className="catalog-layout">
        {filtersOpen && (
          <div
            className="filter-backdrop"
            onClick={() => setFiltersOpen(false)}
          />
        )}
        <aside className={"catalog-filters " + (filtersOpen ? "open" : "")}>
          <div className="filter-header">
            <h3>Filters</h3>
            <button
              className="text-link"
              onClick={() => {
                navigate("/shop")
                setFiltersOpen(false)
              }}
            >
              Clear all
            </button>
            <button
              className="btn small filter-close"
              onClick={() => setFiltersOpen(false)}
              aria-label="Close filters"
            >
              <X size={16} />
            </button>
          </div>
          <div className="filter-group">
            <div className="filter-group-title">Category</div>
            <div className="filter-pill-flow">
              {data.categories
                .filter((category) => category.name !== "Kids")
                .map((category) => {
                  const label =
                    {
                      "Running & Athletic": "Running",
                      "Sandals & Slippers": "Sandals",
                    }[category.name] || category.name
                  return (
                    <button
                      key={category.id}
                      className={
                        "filter-pill " +
                        (selected.category.includes(category.id)
                          ? "selected"
                          : "")
                      }
                      onClick={() => toggle("category", category.id)}
                    >
                      {label}
                    </button>
                  )
                })}
            </div>
          </div>
          <div className="filter-group">
            <div className="filter-group-title">Brand</div>
            <div className="filter-pill-flow">
              {data.brands.map((brand) => (
                <button
                  key={brand.id}
                  className={
                    "filter-pill " +
                    (selected.brand.includes(brand.id) ? "selected" : "")
                  }
                  onClick={() => toggle("brand", brand.id)}
                >
                  <Brand compact name={brand.name} />
                </button>
              ))}
            </div>
          </div>
          <div className="filter-group">
            <div className="filter-group-title">Size (EU)</div>
            {isKidsPage && (
              <>
                <div className="kids-group-chips">
                  {KIDS_SIZE_GROUPS.map((group) => (
                    <button
                      key={group.name}
                      className={kidsSizeGroup === group.name ? "selected" : ""}
                      onClick={() => {
                        setKidsSizeGroup(group.name)
                        update("size", "")
                      }}
                      title={`${group.name} · ${group.shortAge}`}
                    >
                      {group.name}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="filter-size-grid">
              {sizes.map((size) => (
                <button
                  key={size}
                  className={
                    selected.size.includes(String(size)) ? "selected" : ""
                  }
                  onClick={() => toggle("size", size)}
                  title={`${countFor("size", size)} products`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>
          <div className="filter-group">
            <div className="filter-group-title">Color</div>
            <div className="filter-colors">
              {colors.map((color) => (
                <button
                  key={color}
                  title={`${color} (${countFor("color", color)})`}
                  aria-label={`${color}, ${countFor("color", color)} products`}
                  className={selected.color.includes(color) ? "selected" : ""}
                  onClick={() => toggle("color", color)}
                  style={{ background: db.colorHex[color] }}
                />
              ))}
            </div>
          </div>
        </aside>
        <section className="catalog-results">
          <div className="catalog-toolbar">
            <div className="catalog-result-count">
              <button
                className="btn small mobile-filter-button"
                onClick={() => setFiltersOpen(true)}
              >
                <Filter size={16} /> Filters
              </button>
              <strong>Showing {products.length} results</strong>
            </div>
            <div className="catalog-toolbar-actions">
              <div className="catalog-price" ref={priceRef}>
                <button
                  className={
                    "btn small catalog-price-button " +
                    (priceOpen ? "active" : "")
                  }
                  onClick={() => setPriceOpen(!priceOpen)}
                  aria-expanded={priceOpen}
                >
                  Price <ChevronDown size={14} />
                </button>
                {priceOpen && (
                  <div className="card catalog-price-popover">
                    <strong>Price range</strong>
                    <input
                      type="range"
                      min="0"
                      max="20000"
                      step="100"
                      value={priceDraft}
                      onChange={(event) => setPriceDraft(+event.target.value)}
                    />
                    <div className="catalog-price-values">
                      <span>{money(0)}</span>
                      <span>{money(priceDraft)}</span>
                    </div>
                    <button
                      className="btn primary small"
                      onClick={() => {
                        update(
                          "max",
                          priceDraft === 20000 ? "" : String(priceDraft),
                        )
                        setPriceOpen(false)
                      }}
                    >
                      Apply
                    </button>
                  </div>
                )}
              </div>
              <label className="catalog-sort">
                <span className="muted">Sort by</span>
                <select
                  value={sort}
                  onChange={(event) => update("sort", event.target.value)}
                >
                  {[
                    "Newest Products",
                    "Price low to high",
                    "Price high to low",
                    "Best sellers",
                  ].map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          {activeFilters.length > 0 && (
            <div className="active-filters">
              {activeFilters.map((filter) => (
                <button
                  key={filter.key + filter.value}
                  className="chip"
                  onClick={() => removeFilter(filter)}
                >
                  {filter.label} <X size={12} />
                </button>
              ))}
            </div>
          )}
          <div className="catalog-product-grid">
            {products.slice(0, visible).map((product) => (
              <ProductCard key={product.id} p={product} />
            ))}
          </div>
          {!products.length && (
            <Empty text="No matches. Try changing your filters." />
          )}
          {visible < products.length && (
            <div className="load-more">
              <button
                className="btn primary"
                onClick={() => setVisible(visible + 12)}
              >
                Load more
              </button>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
function ProductDetail() {
  const { id } = useParams()
  const location = useLocation()
  const { data, user, addCart, navigate, notify, requestAuth, run } = useApp()
  const p = data.products.find((p) => p.id === id && p.status === "active")
  const [imageIndex, setImageIndex] = useState(0)
  const [size, setSize] = useSessionState(`jacoh-pdp-${id}-size`, "")
  const [color, setColor] = useSessionState(`jacoh-pdp-${id}-color`, "")
  const [qty, setQty] = useState(1)
  const [accordion, setAccordion] = useState("Description")
  const [sizeGuide, setSizeGuide] = useState(false)
  const [reviewScore, setReviewScore] = useState(5)
  const [reviewComment, setReviewComment] = useState("")
  const [zoomed, setZoomed] = useState(false)
  const [zoomOrigin, setZoomOrigin] = useState("50% 50%")
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxScale, setLightboxScale] = useState(1)
  const [lightboxPan, setLightboxPan] = useState({ x: 0, y: 0 })
  const touchStartX = useRef(null)
  const pinchStartDist = useRef(null)
  const pinchStartScale = useRef(1)
  const panStart = useRef(null)
  useEffect(() => {
    const paramColor = new URLSearchParams(location.search).get("color") || ""
    const productVariants = data.productVariants.filter(
      (v) => v.productId === id,
    )
    const productShades = [...new Set(productVariants.map((v) => v.color))]
    const matchedColor =
      productShades.find(
        (s) => s.toLowerCase() === paramColor.toLowerCase(),
      ) || ""
    setImageIndex(0)
    if (matchedColor) setColor(matchedColor)
    setQty(1)
  }, [id, location.search])
  useEffect(() => {
    setImageIndex(0)
    setZoomed(false)
    setZoomOrigin("50% 50%")
  }, [color])
  useEffect(() => {
    setZoomed(false)
    setZoomOrigin("50% 50%")
    setLightboxScale(1)
    setLightboxPan({ x: 0, y: 0 })
  }, [id, imageIndex])
  useEffect(() => {
    if (!lightboxOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onPop = () => {
      setLightboxOpen(false)
      setLightboxScale(1)
      setLightboxPan({ x: 0, y: 0 })
    }
    window.addEventListener("popstate", onPop)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener("popstate", onPop)
    }
  }, [lightboxOpen])
  useEffect(() => {
    if (!p) return
    galleryImages.forEach((src) => {
      if (src) {
        const pre = new Image()
        pre.src = src
      }
    })
    if (p.colorGalleries) {
      Object.values(p.colorGalleries).forEach((imgs) => {
        if (imgs?.[0]) {
          const pre = new Image()
          pre.src = imgs[0]
        }
      })
    }
  }, [p?.id, color])
  useEffect(() => {
    if (!lightboxOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [lightboxOpen])
  if (!p) return <Empty text="This product is unavailable." />
  let variants = data.productVariants.filter((v) => v.productId === p.id)
  let shades = [...new Set(variants.map((v) => v.color))]
  const colorAssignedImage =
    (color &&
      (p.colorImages?.[color] ||
        variants.find((v) => v.color === color && v.image)?.image)) ||
    ""
  const baseImages = Array.isArray(p.images) ? p.images.filter(Boolean) : []
  const colorGallery = color && p.colorGalleries?.[color]
  const galleryImages =
    Array.isArray(colorGallery) && colorGallery.length
      ? colorGallery
      : colorAssignedImage
        ? [
            colorAssignedImage,
            ...baseImages.filter((src) => src !== colorAssignedImage),
          ]
        : baseImages
  const safeImageIndex =
    galleryImages.length > 0 ? imageIndex % galleryImages.length : 0
  let sizes = sizesForProduct(p)
  let selected = variants.find((v) => v.size === +size && v.color === color)
  let reviews = data.reviews.filter((r) => r.productId === p.id)
  const productVariantIds = new Set(variants.map((v) => v.id))
  const hasDeliveredOrderForProduct =
    user?.role === "customer" &&
    data.transactions.some(
      (t) =>
        t.customerId === user.id &&
        !["Cancelled", "Refunded", "Voided"].includes(t.status) &&
        (adminOrderLabel(t) === "Delivered" ||
          ["Delivered", "Completed"].includes(t.status)) &&
        data.transactionItems.some(
          (it) => it.transactionId === t.id && productVariantIds.has(it.variantId),
        ),
    )
  const hasReviewedProduct =
    user?.role === "customer" &&
    reviews.some((r) => r.customerId === user.id)
  const averageRating = reviews.length
    ? reviews.reduce((total, review) => total + review.rating, 0) /
      reviews.length
    : 0
  const sizeAudience = productSizeAudience(p)
  const kidsGroup = isKidsProduct(p) ? productKidsGroup(p) : null
  const materials = p.materials || {}
  const hasMaterials = Object.values(materials).some((value) => value?.trim())
  const openReviews = () => {
    setAccordion("Reviews")
    requestAnimationFrame(() =>
      document
        .getElementById("product-reviews")
        ?.scrollIntoView({ behavior: "smooth", block: "start" }),
    )
  }
  const is1461 = p.name === "1461 Smooth Leather Oxford"
  const is2976 = p.name === "2976 Chelsea Boot"
  const isTimbMen = p.name === "Men's Premium 6-Inch Waterproof Boot"
  const isTimbWomen = p.name === "Women's Premium 6-Inch Waterproof Boot"
  const isNovablast = p.name === "Novablast 6 Women's"
  const objectPos1461 = (src) =>
    p.imagePositions?.[src] ||
    ((is1461 &&
      (src?.includes("img-1461-black-1") ||
        src?.includes("img-1461-black-4"))) ||
    (is2976 &&
      (src?.includes("img-2976-black-1") ||
        src?.includes("img-2976-black-4") ||
        src?.includes("img-2976-brown-1") ||
        src?.includes("img-2976-brown-4")))
      ? "50% 90%"
      : (isTimbMen &&
            (src?.includes("img-timberland-men-tan-1") ||
              src?.includes("img-timberland-men-tan-4"))) ||
          (isTimbWomen &&
            (src?.includes("img-timberland-women-tan-1") ||
              src?.includes("img-timberland-women-tan-4")))
        ? "50% 85%"
        : undefined)
  const add = async (buy = false) => {
    if (!selected) return notify("Choose a color and EU size.")
    await addCart(selected.id, qty)
    if (buy) navigate("/shop/cart")
  }
  return (
    <>
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product image viewer"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(10,10,11,0.96)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            touchAction: "none",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setLightboxOpen(false)
              setLightboxScale(1)
              setLightboxPan({ x: 0, y: 0 })
            }
          }}
          onTouchStart={(e) => {
            if (e.touches.length === 2) {
              const dx = e.touches[0].clientX - e.touches[1].clientX
              const dy = e.touches[0].clientY - e.touches[1].clientY
              pinchStartDist.current = Math.hypot(dx, dy)
              pinchStartScale.current = lightboxScale
            } else if (e.touches.length === 1) {
              if (lightboxScale > 1) {
                panStart.current = {
                  x: e.touches[0].clientX - lightboxPan.x,
                  y: e.touches[0].clientY - lightboxPan.y,
                }
              } else {
                touchStartX.current = e.touches[0]?.clientX ?? null
              }
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 2 && pinchStartDist.current) {
              const dx = e.touches[0].clientX - e.touches[1].clientX
              const dy = e.touches[0].clientY - e.touches[1].clientY
              const dist = Math.hypot(dx, dy)
              const next = Math.max(
                1,
                Math.min(3, pinchStartScale.current * (dist / pinchStartDist.current)),
              )
              setLightboxScale(next)
              if (next <= 1) setLightboxPan({ x: 0, y: 0 })
            } else if (e.touches.length === 1 && lightboxScale > 1 && panStart.current) {
              setLightboxPan({
                x: e.touches[0].clientX - panStart.current.x,
                y: e.touches[0].clientY - panStart.current.y,
              })
            }
          }}
          onTouchEnd={(e) => {
            pinchStartDist.current = null
            panStart.current = null
            if (lightboxScale > 1 || touchStartX.current == null || galleryImages.length <= 1) {
              touchStartX.current = null
              return
            }
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current
            const delta = endX - touchStartX.current
            touchStartX.current = null
            if (Math.abs(delta) > 40) {
              setLightboxScale(1)
              setLightboxPan({ x: 0, y: 0 })
              setImageIndex((prev) =>
                delta < 0
                  ? (prev + 1) % galleryImages.length
                  : (prev - 1 + galleryImages.length) % galleryImages.length,
              )
            }
          }}
        >
          <button
            type="button"
            aria-label="Close lightbox"
            onClick={() => {
              setLightboxOpen(false)
              setLightboxScale(1)
              setLightboxPan({ x: 0, y: 0 })
            }}
            style={{
              position: "absolute",
              top: "max(16px, env(safe-area-inset-top))",
              right: 16,
              width: 44,
              height: 44,
              borderRadius: "50%",
              border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(25,25,27,0.85)",
              color: "#F5EDE1",
              fontSize: 22,
              cursor: "pointer",
              zIndex: 2,
            }}
          >
            ×
          </button>
          <img
            src={galleryImages[safeImageIndex]}
            alt={p.name}
            onDoubleClick={() => {
              if (lightboxScale > 1) {
                setLightboxScale(1)
                setLightboxPan({ x: 0, y: 0 })
              } else {
                setLightboxScale(2)
              }
            }}
            style={{
              maxWidth: "100%",
              maxHeight: "85dvh",
              objectFit: "contain",
              transform: `translate(${lightboxPan.x}px, ${lightboxPan.y}px) scale(${lightboxScale})`,
              transition: pinchStartDist.current || panStart.current ? "none" : "transform 0.2s ease",
              touchAction: "none",
            }}
          />
          {galleryImages.length > 1 && (
            <div
              style={{
                position: "absolute",
                bottom: "max(18px, env(safe-area-inset-bottom))",
                left: "50%",
                transform: "translateX(-50%)",
                background: "rgba(25,25,27,0.8)",
                color: "#F5EDE1",
                padding: "4px 12px",
                borderRadius: 999,
                fontSize: 12,
              }}
            >
              {safeImageIndex + 1} / {galleryImages.length}
            </div>
          )}
        </div>
      )}
      <button
        className="text-link"
        onClick={() => navigate(-1)}
        style={{ marginBottom: 20 }}
      >
        ← Back to collection
      </button>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.05fr .95fr",
          gap: 40,
        }}
        className="detail-layout"
      >
        <div className="product-purchase">
          <div
            className="card"
            style={{
              overflow: "hidden",
              height: 510,
              position: "relative",
              touchAction: "pan-y",
              background: "#ffffff",
            }}
            onMouseLeave={() => {
              setZoomed(false)
              setZoomOrigin("50% 50%")
            }}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current == null || galleryImages.length <= 1) return
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current
              const delta = endX - touchStartX.current
              touchStartX.current = null
              if (Math.abs(delta) > 40) {
                setZoomed(false)
                setZoomOrigin("50% 50%")
                setImageIndex((prev) =>
                  delta < 0
                    ? (prev + 1) % galleryImages.length
                    : (prev - 1 + galleryImages.length) % galleryImages.length,
                )
              }
            }}
          >
            <SmoothImage
              className="product-photo"
              src={galleryImages[safeImageIndex]}
              alt={p.name}
              decoding="async"
              onMouseMove={(e) => {
                if (
                  typeof window !== "undefined" &&
                  window.matchMedia?.("(hover: hover)").matches
                ) {
                  const rect = e.currentTarget.getBoundingClientRect()
                  const x = Math.max(
                    0,
                    Math.min(100, ((e.clientX - rect.left) / rect.width) * 100),
                  )
                  const y = Math.max(
                    0,
                    Math.min(100, ((e.clientY - rect.top) / rect.height) * 100),
                  )
                  setZoomOrigin(`${x}% ${y}%`)
                  setZoomed(true)
                }
              }}
              onMouseLeave={() => {
                setZoomed(false)
                setZoomOrigin("50% 50%")
              }}
              onClick={() => {
                if (
                  typeof window !== "undefined" &&
                  !window.matchMedia?.("(hover: hover)").matches
                ) {
                  setLightboxScale(1)
                  setLightboxPan({ x: 0, y: 0 })
                  setLightboxOpen(true)
                }
              }}
              style={{
                ...(isNovablast
                  ? {
                      objectFit: "contain",
                      objectPosition: "center center",
                      padding: "4%",
                      background: "#ffffff",
                    }
                  : {
                      objectPosition: objectPos1461(
                        galleryImages[safeImageIndex],
                      ),
                    }),
                transform: zoomed ? "scale(1.9)" : "scale(1)",
                transformOrigin: zoomOrigin,
                transition: zoomed ? "transform 0.15s ease-out" : "none",
                cursor: zoomed ? "zoom-in" : "default",
              }}
            />
            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={(e) => {
                    e.stopPropagation()
                    setZoomed(false)
                    setZoomOrigin("50% 50%")
                    setImageIndex(
                      (prev) =>
                        (prev - 1 + galleryImages.length) %
                        galleryImages.length,
                    )
                  }}
                  style={{
                    position: "absolute",
                    left: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    border: "1px solid rgba(255,255,255,0.2)",
                    background: "rgba(25,25,27,0.75)",
                    color: "#F5EDE1",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={(e) => {
                    e.stopPropagation()
                    setZoomed(false)
                    setZoomOrigin("50% 50%")
                    setImageIndex((prev) => (prev + 1) % galleryImages.length)
                  }}
                  style={{
                    position: "absolute",
                    right: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    border: "1px solid rgba(255,255,255,0.2)",
                    background: "rgba(25,25,27,0.75)",
                    color: "#F5EDE1",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  ›
                </button>
              </>
            )}
          </div>
          {galleryImages.length > 1 && (
            <div style={{ display: "flex", gap: 9, marginTop: 10, flexWrap: "wrap" }}>
              {galleryImages.map((src, i) => (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  onClick={() => {
                    setZoomed(false)
                    setZoomOrigin("50% 50%")
                    setImageIndex(i)
                  }}
                  style={{
                    padding: 0,
                    border:
                      i === safeImageIndex
                        ? "2px solid #D9822B"
                        : "2px solid #2A2A2F",
                    borderRadius: 8,
                    overflow: "hidden",
                    height: 85,
                    width: 85,
                    ...(isNovablast ? { background: "#ffffff" } : {}),
                  }}
                >
                  <img
                    className="product-photo"
                    src={src}
                    alt=""
                    style={
                      isNovablast
                        ? {
                            objectFit: "contain",
                            objectPosition: "center",
                            padding: "4%",
                            background: "#ffffff",
                          }
                        : { objectPosition: objectPos1461(src) }
                    }
                  />
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <div
            className="amber"
            style={{ fontSize: 11, letterSpacing: ".14em", marginBottom: 12 }}
          >
            {data.categories
              .find((c) => c.id === p.categoryId)
              ?.name.toUpperCase()}{" "}
            / {p.gender.toUpperCase()}
          </div>
          <Brand name={data.brands.find((b) => b.id === p.brandId)?.name} />
          <h1 style={{ fontSize: 60, margin: "15px 0 8px" }}>{p.name}</h1>
          <strong className="amber">{money(p.price)}</strong>
          <button
            className="product-rating-link"
            onClick={openReviews}
            aria-label="Go to product reviews"
          >
            <Star
              size={15}
              style={{ display: "inline", fill: "#D9822B", color: "#D9822B" }}
            />{" "}
            {reviews.length ? averageRating.toFixed(1) : "New"} ·{" "}
            {reviews.length} reviews
          </button>
          <div className="divider" />
          <strong>COLOR · {color || "Choose a color"}</strong>
          <div style={{ display: "flex", gap: 10, margin: "14px 0 24px" }}>
            {shades.map((c) => (
              <button
                key={c}
                onClick={() => {
                  setColor(c)
                  setSize("")
                }}
                title={c}
                aria-label={c}
                style={{
                  width: 35,
                  height: 35,
                  borderRadius: "50%",
                  background: db.colorHex[c],
                  border:
                    color === c ? "3px solid #D9822B" : "2px solid #85858e",
                }}
              />
            ))}
          </div>
          <div className="selection-heading">
            <strong>SELECT EU SIZE</strong>
            <button className="text-link" onClick={() => setSizeGuide(true)}>
              Size guide
            </button>
          </div>
          {kidsGroup && (
            <small className="kids-product-size-label">
              {kidsGroup.name} · {kidsGroup.shortAge}
            </small>
          )}
          <div className="size-grid" style={{ margin: "14px 0 22px" }}>
            {sizes.map((s) => (
              <button
                key={s}
                disabled={
                  !variants.some(
                    (v) =>
                      v.size === s &&
                      v.color === (color || shades[0]) &&
                      v.stockQty > 0,
                  )
                }
                className={size === String(s) ? "selected" : ""}
                onClick={() => {
                  setSize(String(s))
                  if (!color) setColor(shades[0])
                }}
              >
                EU {s}
              </button>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 12 }}>
            {selected
              ? `${selected.stockQty} pairs available in this combination`
              : "Select a color and size to check availability"}
          </p>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 22,
            }}
          >
            <div className="btn" style={{ gap: 15 }}>
              <button
                style={{ background: "none", border: 0, color: "#fff" }}
                onClick={() => setQty(Math.max(1, qty - 1))}
              >
                <Minus size={15} />
              </button>
              {qty}
              <button
                style={{ background: "none", border: 0, color: "#fff" }}
                onClick={() =>
                  setQty(Math.min(selected?.stockQty || 1, qty + 1))
                }
              >
                <Plus size={15} />
              </button>
            </div>
            <button
              className="btn primary"
              style={{ flex: 1 }}
              onClick={() => add(false)}
            >
              Add to bag <ShoppingBag size={16} />
            </button>
            <button className="btn" onClick={() => add(true)}>
              Buy now
            </button>
          </div>
          <div className="card" style={{ padding: 16, marginTop: 24 }}>
            <Truck
              size={18}
              style={{ display: "inline", marginRight: 9, color: "#D9822B" }}
            />
            Delivery nationwide ·{" "}
            {data.organization[0].settings.couriers[0].estimatedDays}–
            {data.organization[0].settings.couriers.at(-1).estimatedDays} days
            {Number(data.organization[0].settings.freeShippingMinimum || 0) > 0 &&
              ` · Free over ${money(data.organization[0].settings.freeShippingMinimum)}`}
          </div>
          <button
            className="text-link"
            style={{ marginTop: 18 }}
            onClick={() =>
              user
                ? navigate(`/shop/inquiries?productId=${p.id}`)
                : requestAuth(location.pathname + location.search)
            }
          >
            Contact us / Ask a question <Send size={14} />
          </button>
          {["Description", "Details", "Reviews"].map((x) => (
            <div
              key={x}
              id={x === "Reviews" ? "product-reviews" : undefined}
              style={{ borderBottom: "1px solid #2A2A2F", padding: "16px 0" }}
            >
              <button
                style={{
                  border: 0,
                  background: "none",
                  color: "#fff",
                  width: "100%",
                  display: "flex",
                  justifyContent: "space-between",
                  fontWeight: 800,
                }}
                onClick={() => setAccordion(accordion === x ? "" : x)}
              >
                {x}
                <ChevronDown size={17} />
              </button>
              {accordion === x && (
                <div
                  className="muted"
                  style={{ padding: "14px 0 0", fontSize: 13, lineHeight: 1.7 }}
                >
                  {x === "Description" ? (
                    <div className="product-description-content">
                      <p>{p.description}</p>
                      {hasMaterials && (
                        <div className="product-info-block">
                          <strong>Materials</strong>
                          {materials.upper && (
                            <span>Upper: {materials.upper}</span>
                          )}
                          {materials.lining && (
                            <span>Lining: {materials.lining}</span>
                          )}
                          {materials.outsole && (
                            <span>Outsole: {materials.outsole}</span>
                          )}
                        </div>
                      )}
                      {p.keyFeatures?.filter(Boolean).length > 0 && (
                        <div className="product-info-block">
                          <strong>Key features</strong>
                          <ul>
                            {p.keyFeatures
                              .filter(Boolean)
                              .slice(0, 4)
                              .map((feature) => (
                                <li key={feature}>{feature}</li>
                              ))}
                          </ul>
                        </div>
                      )}
                      {p.fit && (
                        <div className="product-info-row">
                          <strong>Fit</strong>
                          <span>{p.fit}</span>
                        </div>
                      )}
                      {p.care && (
                        <div className="product-info-row">
                          <strong>Care</strong>
                          <span>{p.care}</span>
                        </div>
                      )}
                    </div>
                  ) : x === "Details" ? (
                    <dl className="product-detail-rows">
                      <dt>Gender</dt>
                      <dd>{p.gender}</dd>
                      {kidsGroup && (
                        <>
                          <dt>Age group</dt>
                          <dd>
                            {kidsGroup.name} · {kidsGroup.age}
                          </dd>
                        </>
                      )}
                      <dt>Sizing</dt>
                      <dd>EU sizing</dd>
                      <dt>Colors</dt>
                      <dd>{shades.join(", ")}</dd>
                    </dl>
                  ) : (
                    <div className="product-reviews">
                      {reviews.length ? (
                        <>
                          <div className="review-summary">
                            <strong>{averageRating.toFixed(1)}</strong>
                            <span className="amber">
                              {"★".repeat(Math.round(averageRating))}
                              {"☆".repeat(5 - Math.round(averageRating))}
                            </span>
                            <span>
                              {reviews.length}{" "}
                              {reviews.length === 1 ? "review" : "reviews"}
                            </span>
                          </div>
                          {reviews.map((review) => {
                            const reviewer =
                              customerName(
                                data.customers.find(
                                  (customer) => customer.id === review.customerId,
                                ),
                              ) || "Customer"
                            return (
                              <div className="product-review" key={review.id}>
                                <div className="product-review-head">
                                  <span className="amber">
                                    {"★".repeat(review.rating)}
                                    {"☆".repeat(5 - review.rating)}
                                  </span>
                                  <span className="badge verified">
                                    Verified purchase
                                  </span>
                                </div>
                                <strong>{reviewer}</strong>
                                <small>{date(review.date)}</small>
                                <p>{review.comment}</p>
                                {review.reply && (
                                  <div className="inquiry-reply">
                                    JACOH STEP: {review.reply}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </>
                      ) : (
                        <p className="muted" style={{ marginBottom: 12 }}>
                          No reviews yet. Be the first to review this product.
                        </p>
                      )}
                      {user?.role === "customer" &&
                      hasDeliveredOrderForProduct &&
                      !hasReviewedProduct ? (
                        <form
                          className="card"
                          style={{ padding: 16, marginTop: 14 }}
                          onSubmit={async (e) => {
                            e.preventDefault()
                            const res = await run(async () => {
                              if (
                                data.reviews.some(
                                  (r) =>
                                    r.customerId === user.id &&
                                    r.productId === p.id,
                                )
                              ) {
                                throw Error("You already reviewed this product.")
                              }
                              await db.add("reviews", {
                                productId: p.id,
                                customerId: user.id,
                                rating: reviewScore,
                                comment: reviewComment.trim(),
                                date: new Date().toISOString(),
                                reply: "",
                                repliedByStaffId: null,
                                repliedAt: null,
                              })
                              await db.log(user, "Reviewed a product", "Feedback")
                              return true
                            }, "Review submitted.")
                            if (res) {
                              setReviewScore(5)
                              setReviewComment("")
                            }
                          }}
                        >
                          <strong style={{ display: "block", marginBottom: 8 }}>
                            Write a review
                          </strong>
                          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                style={{
                                  background: "none",
                                  border: 0,
                                  color: n <= reviewScore ? "#D9822B" : "#555",
                                  padding: 0,
                                }}
                                onClick={() => setReviewScore(n)}
                                aria-label={`Rate ${n} stars`}
                              >
                                <Star size={18} fill={n <= reviewScore ? "#D9822B" : "none"} />
                              </button>
                            ))}
                          </div>
                          <textarea
                            placeholder="Share your thoughts (optional)"
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            style={{ width: "100%", minHeight: 72, marginBottom: 10 }}
                          />
                          <button className="btn small primary" type="submit">
                            Submit review
                          </button>
                        </form>
                      ) : !hasReviewedProduct ? (
                        <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
                          Only customers who received this item can review it.
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <StoreRow
        eyebrow="KEEP EXPLORING"
        title="YOU MAY ALSO LIKE."
        products={data.products
          .filter(
            (x) =>
              x.id !== p.id &&
              x.categoryId === p.categoryId &&
              x.status === "active",
          )
          .slice(0, 4)}
      />
      {sizeGuide && (
        <FootwearSizeGuide
          audience={sizeAudience}
          product={p}
          selectedSize={size}
          onClose={() => setSizeGuide(false)}
        />
      )}
    </>
  )
}
function Cart() {
  const { data, cart, setCartSaved, navigate, notify } = useApp()
  const [changing, setChanging] = useState(null)
  const [newVariant, setNewVariant] = useState("")
  const enriched = cart.map((x) => {
    let v = data.productVariants.find((v) => v.id === x.variantId)
    let p = data.products.find((p) => p.id === v?.productId)
    return { ...x, v, p }
  })
  const selected = enriched.filter((x) => x.selected && x.v?.stockQty >= x.qty)
  const sum = selected.reduce((n, x) => n + x.qty * productPrice(x.p), 0)
  const change = (id, patch) =>
    setCartSaved(cart.map((x) => (x.variantId === id ? { ...x, ...patch } : x)))
  return (
    <>
      <Heading
        eyebrow="YOUR PICKS / YOUR WAY"
        title={
          <>
            YOUR <span className="maroon">BAG.</span>
          </>
        }
        description={`${cart.length} styles in your bag`}
      />
      {!cart.length ? (
        <div className="card empty">
          <ShoppingBag size={45} style={{ margin: "0 auto 15px" }} />
          <h2>Your bag is empty.</h2>
          <button className="btn primary" onClick={() => navigate("/shop")}>
            Explore the collection <ArrowRight size={15} />
          </button>
        </div>
      ) : (
        <>
          <div className="card">
            <div
              style={{
                padding: 17,
                borderBottom: "1px solid #2A2A2F",
                display: "flex",
                gap: 8,
                alignItems: "center",
              }}
            >
              <input
                type="checkbox"
                checked={cart.every((x) => x.selected)}
                onChange={(e) =>
                  setCartSaved(
                    cart.map((x) => ({ ...x, selected: e.target.checked })),
                  )
                }
              />{" "}
              Select all ({cart.length})
              <button
                className="text-link"
                style={{ marginLeft: "auto" }}
                onClick={() => setCartSaved(cart.filter((x) => !x.selected))}
              >
                <Trash2 size={14} style={{ display: "inline" }} /> Delete
                selected
              </button>
            </div>
            {enriched.map((x) => (
              <div className="cart-row" key={x.variantId}>
                <input
                  type="checkbox"
                  checked={x.selected}
                  onChange={(e) =>
                    change(x.variantId, { selected: e.target.checked })
                  }
                />
                <img
                  src={x.p?.images[0]}
                  style={{
                    width: 86,
                    height: 86,
                    objectFit: "cover",
                    borderRadius: 7,
                  }}
                />
                <div>
                  <Brand
                    compact
                    name={data.brands.find((b) => b.id === x.p?.brandId)?.name}
                  />
                  <h3 style={{ margin: "5px 0" }}>{x.p?.name}</h3>
                  <span className="muted" style={{ fontSize: 12 }}>
                    US {x.v?.size} · {x.v?.color}
                  </span>{" "}
                  <button
                    className="text-link"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      setChanging(x)
                      setNewVariant(x.variantId)
                    }}
                  >
                    Change
                  </button>
                  {(!x.v?.stockQty || x.v.stockQty < x.qty) && (
                    <div className="badge Cancelled" style={{ marginTop: 6 }}>
                      Insufficient stock
                    </div>
                  )}
                </div>
                <strong className="amber hide-mobile">
                  {money(productPrice(x.p))}
                </strong>
                <div className="btn cart-control" style={{ gap: 10 }}>
                  <button
                    onClick={() =>
                      change(x.variantId, { qty: Math.max(1, x.qty - 1) })
                    }
                    style={{ border: 0, background: "none", color: "#fff" }}
                  >
                    <Minus size={14} />
                  </button>
                  {x.qty}
                  <button
                    disabled={x.qty >= x.v?.stockQty}
                    onClick={() => change(x.variantId, { qty: x.qty + 1 })}
                    style={{ border: 0, background: "none", color: "#fff" }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <button
                  className="btn small danger"
                  onClick={() =>
                    setCartSaved(
                      cart.filter((c) => c.variantId !== x.variantId),
                    )
                  }
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
          <div className="sticky-checkout" style={{ marginTop: 20 }}>
            <span className="muted">Selected: {selected.length} item(s)</span>
            <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
              <span>
                Total{" "}
                <strong className="amber" style={{ fontSize: 23 }}>
                  {money(sum)}
                </strong>
              </span>
              <button
                className="btn primary"
                disabled={!selected.length}
                onClick={() => navigate("/shop/checkout")}
              >
                Check Out ({selected.length}) <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </>
      )}
      {changing && (
        <Modal title="Change size or color" onClose={() => setChanging(null)}>
          <p>{changing.p?.name}</p>
          <Field label="Available variants">
            <select
              value={newVariant}
              onChange={(e) => setNewVariant(e.target.value)}
            >
              {data.productVariants
                .filter(
                  (v) =>
                    v.productId === changing.p.id && v.stockQty >= changing.qty,
                )
                .map((v) => (
                  <option value={v.id}>
                    US {v.size} · {v.color} · {v.stockQty} left
                  </option>
                ))}
            </select>
          </Field>
          <button
            className="btn primary"
            style={{ marginTop: 20, width: "100%" }}
            onClick={() => {
              if (
                newVariant !== changing.variantId &&
                cart.some((c) => c.variantId === newVariant)
              ) {
                notify("That variant is already in your bag.")
                return
              }
              setCartSaved(
                cart.map((c) =>
                  c.variantId === changing.variantId
                    ? { ...c, variantId: newVariant }
                    : c,
                ),
              )
              setChanging(null)
            }}
          >
            Save variant
          </button>
        </Modal>
      )}
    </>
  )
}
function Checkout() {
  const { data, user, cart, setCartSaved, run, navigate, notify } = useApp()
  const [address, setAddress] = useSessionState("jacoh-draft-checkout-addr", () => ({
    address: user.address || "",
    city: user.city || "City of Bacolod",
    province: user.province || "Negros Occidental",
    contactNumber: (user.phone || "").replace(/^\+63/, "").replace(/^0+/, ""),
  }))
  const [addrErrors, setAddrErrors] = useState({})
  const [edit, setEdit] = useState(true)
  const settings = data.organization[0].settings
  const [courier, setCourier] = useSessionState("jacoh-draft-checkout-courier", settings.couriers[0].name)
  const [payment, setPayment] = useSessionState("jacoh-draft-checkout-pay",
    settings.paymentMethods.includes("Cash on Delivery")
      ? "Cash on Delivery"
      : settings.paymentMethods.filter((x) => x !== "Cash")[0],
  )
  const [placing, setPlacing] = useState(false)
  let selected = cart.filter((c) => c.selected)
  const items = selected.map((c) => ({
    v: data.productVariants.find((v) => v.id === c.variantId),
    p: data.products.find(
      (p) =>
        p.id ===
        data.productVariants.find((v) => v.id === c.variantId)?.productId,
    ),
    qty: c.qty,
  }))
  const subtotal = items.reduce((n, x) => n + productPrice(x.p) * x.qty, 0)
  const freeMin = Number(settings.freeShippingMinimum || 0)
  const shipping =
    freeMin > 0 && subtotal >= freeMin
      ? 0
      : settings.couriers.find((c) => c.name === courier)?.shippingFee || 0
  const total = subtotal + shipping
  const place = async () => {
    const errs = {}
    if (!address.province) errs.province = "Select a province."
    if (!address.city) errs.city = "Select a city or municipality."
    if (!address.address.trim()) errs.address = "Enter your street address."
    if (!/^9\d{9}$/.test(address.contactNumber))
      errs.contactNumber = "Enter 10 digits starting with 9."
    if (Object.keys(errs).length) {
      setAddrErrors(errs)
      setEdit(true)
      return notify("Please complete the delivery address and contact number.")
    }
    setAddrErrors({})
    setPlacing(true)
    if (payment !== "Cash on Delivery") {
      const pmRes = await run(async () => {
        return db.createPaymongoCheckout({
          organizationId: data.organization?.[0]?.id,
          items: selected.map((c) => ({ variantId: c.variantId, qty: c.qty })),
          paymentMethod: payment,
          courier,
          deliveryAddress: address.street,
          deliveryCity: address.city,
          deliveryProvince: address.province,
          contactNumber: address.phone,
        })
      }, "Redirecting to PayMongo checkout...")
      if (pmRes?.checkout_url) {
        await setCartSaved(cart.filter((c) => !c.selected))
        window.location.href = pmRes.checkout_url
        return
      }
      setPlacing(false)
      return
    }
    let result = await run(async () => {
      const order = await db.saveSale(
        {
          channel: "online-order",
          customerId: user.id,
          walkInName: "",
          items: selected.map((c) => ({
            variantId: c.variantId,
            qty: c.qty,
          })),
          discount: 0,
          paymentMethod: payment,
          notes: "",
          deliveryAddress: address.address,
          deliveryCity: address.city,
          deliveryProvince: address.province,
          contactNumber: `+63${address.contactNumber}`,
          courier,
        },
        user,
      )
      return order
    }, "Your order has been placed!")
    if (result) {
      await setCartSaved(cart.filter((c) => !c.selected))
      navigate("/shop/success?order=" + result.id)
    }
    setPlacing(false)
  }
  if (!selected.length)
    return (
      <div className="card empty">
        No items selected.{" "}
        <Link className="text-link" to="/shop/cart">
          Back to bag
        </Link>
      </div>
    )
  return (
    <>
      <Heading
        eyebrow="ALMOST THERE"
        title={
          <>
            SECURE <span className="maroon">CHECKOUT.</span>
          </>
        }
        description="Review every detail before you place your order."
      />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1.6fr) minmax(300px,.8fr)",
          gap: 22,
        }}
        className="checkout-layout"
      >
        <div>
          <div className="card" style={{ padding: 22, marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <h3>
                <MapPin
                  size={20}
                  style={{ display: "inline", color: "#D9822B" }}
                />{" "}
                01 / Delivery address
              </h3>
              <button className="text-link" onClick={() => setEdit(!edit)}>
                {edit ? "Done" : "Change"}
              </button>
            </div>
            {edit ? (
              <div className="form-grid">
                <Field label="Province" error={addrErrors.province}>
                  <select
                    required
                    value={address.province}
                    onChange={(e) =>
                      setAddress({
                        ...address,
                        province: e.target.value,
                        city: "",
                      })
                    }
                  >
                    <option value="">Select province</option>
                    {psgcData.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="City / Municipality" error={addrErrors.city}>
                  <select
                    required
                    disabled={!address.province}
                    value={address.city}
                    onChange={(e) =>
                      setAddress({ ...address, city: e.target.value })
                    }
                  >
                    <option value="">Select city / municipality</option>
                    {(
                      psgcData.find((p) => p.name === address.province)
                        ?.cities || []
                    ).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Street address" error={addrErrors.address}>
                  <input
                    required
                    value={address.address}
                    onChange={(e) =>
                      setAddress({ ...address, address: e.target.value })
                    }
                  />
                </Field>
                <Field label="Contact number" error={addrErrors.contactNumber}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span className="muted" style={{ whiteSpace: "nowrap" }}>
                      +63
                    </span>
                    <input
                      required
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="9XXXXXXXXX"
                      value={address.contactNumber}
                      onChange={(e) => {
                        const digits = e.target.value
                          .replace(/\D/g, "")
                          .replace(/^0+/, "")
                          .slice(0, 10)
                        setAddress({ ...address, contactNumber: digits })
                      }}
                    />
                  </div>
                </Field>
              </div>
            ) : (
              <p className="muted">
                {user.name} · +63{address.contactNumber}
                <br />
                {address.address}, {address.city}, {address.province}
              </p>
            )}
          </div>
          <div className="card" style={{ padding: 22, marginBottom: 16 }}>
            <h3>
              <ShoppingBag
                size={19}
                style={{ display: "inline", color: "#D9822B" }}
              />{" "}
              02 / Products ordered
            </h3>
            {items.map((x) => (
              <div
                style={{
                  display: "flex",
                  gap: 14,
                  alignItems: "center",
                  borderTop: "1px solid #2A2A2F",
                  padding: "14px 0",
                }}
              >
                <img
                  src={x.p?.images[0]}
                  style={{
                    width: 68,
                    height: 68,
                    objectFit: "cover",
                    borderRadius: 7,
                  }}
                />
                <div style={{ flex: 1 }}>
                  <Brand
                    compact
                    name={data.brands.find((b) => b.id === x.p?.brandId)?.name}
                  />
                  <div>{x.p?.name}</div>
                  <small className="muted">
                    US {x.v?.size} · {x.v?.color} · ×{x.qty}
                  </small>
                </div>
                <strong>{money(productPrice(x.p) * x.qty)}</strong>
              </div>
            ))}
          </div>
          <div className="card" style={{ padding: 22, marginBottom: 16 }}>
            <h3>
              <Truck
                size={19}
                style={{ display: "inline", color: "#D9822B" }}
              />{" "}
              03 / Shipping option
            </h3>
            {settings.couriers.filter((c) => c.enabled !== false).map((c) => (
              <label
                className="card clickable"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: 14,
                  marginBottom: 8,
                  borderColor: courier === c.name ? "#641B33" : "#2A2A2F",
                }}
              >
                <input
                  type="radio"
                  name="courier"
                  checked={courier === c.name}
                  onChange={() => setCourier(c.name)}
                />
                <strong style={{ flex: 1 }}>
                  {c.name}
                  <small className="muted" style={{ display: "block" }}>
                    Est. {c.estimatedDays} day(s)
                  </small>
                </strong>
                <span className="amber">
                  {freeMin > 0 && subtotal >= freeMin
                    ? "FREE"
                    : money(c.shippingFee)}
                </span>
              </label>
            ))}
          </div>
          <div className="card" style={{ padding: 22 }}>
            <h3>
              <CreditCard
                size={19}
                style={{ display: "inline", color: "#D9822B" }}
              />{" "}
              04 / Payment method
            </h3>
            <p className="muted" style={{ fontSize: 12 }}>
              You will be redirected to PayMongo Hosted Checkout to complete your payment.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {settings.paymentMethods
                .filter((x) => x !== "Cash")
                .map((m) => (
                  <button
                    className={"btn " + (payment === m ? "primary" : "")}
                    onClick={() => setPayment(m)}
                  >
                    {m}
                  </button>
                ))}
            </div>
          </div>
        </div>
        <div>
          <div
            className="card"
            style={{ padding: 23, position: "sticky", top: 185 }}
          >
            <h3>05 / Order summary</h3>
            <div className="divider" />
            {[
              ["Subtotal", money(subtotal)],
              ["Shipping", shipping ? money(shipping) : "FREE"],
            ].map(([k, v]) => (
              <p style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="muted">{k}</span>
                <strong>{v}</strong>
              </p>
            ))}
            <div className="divider" />
            <h2 style={{ display: "flex", justifyContent: "space-between" }}>
              TOTAL{" "}
              <span className="amber">{money(subtotal + shipping)}</span>
            </h2>
            <button
              className="btn primary"
              style={{ width: "100%" }}
              disabled={placing}
              onClick={place}
            >
              {placing ? "Placing order..." : "Place order"}{" "}
              <ArrowRight size={16} />
            </button>
            <p
              className="muted"
              style={{ fontSize: 11, textAlign: "center", marginTop: 16 }}
            >
              Your order is saved securely.
            </p>
          </div>
        </div>
      </div>
    </>
  )
}
function Success() {
  const navigate = useNavigate()
  const params = new URLSearchParams(useLocation().search)
  return (
    <div
      className="card"
      style={{
        maxWidth: 580,
        textAlign: "center",
        margin: "60px auto",
        padding: 55,
      }}
    >
      <div
        style={{
          borderRadius: "50%",
          background: "#641B33",
          display: "inline-flex",
          padding: 18,
          marginBottom: 20,
        }}
      >
        <Check size={40} />
      </div>
      <div className="amber" style={{ fontSize: 12, letterSpacing: ".2em" }}>
        ORDER CONFIRMED
      </div>
      <h1 style={{ fontSize: 56 }}>
        GOOD MOVES <span className="maroon">AHEAD.</span>
      </h1>
      <p className="muted">
        Your JACOH STEP order is in. We'll get your pair moving soon. Order #
        {params.get("order")?.slice(0, 8)}
      </p>
      <div
        style={{
          display: "flex",
          gap: 10,
          justifyContent: "center",
          marginTop: 24,
        }}
      >
        <button
          className="btn primary"
          onClick={() => navigate("/shop/orders")}
        >
          View my orders <ArrowRight size={16} />
        </button>
        <button className="btn" onClick={() => navigate("/shop")}>
          Keep shopping
        </button>
      </div>
    </div>
  )
}
function MyOrders() {
  const { data, user, run, addCart, notify } = useApp()
  const [tab, setTab] = useState("All")
  const [detail, setDetail] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [summary, setSummary] = useState(null)
  const [rating, setRating] = useState(null)
  const [score, setScore] = useState(5)
  const [comment, setComment] = useState("")
  const [cancelOrder, setCancelOrder] = useState(null)
  const [cancelReason, setCancelReason] = useState("")
  const [cancelOther, setCancelOther] = useState("")
  const [refundOrder, setRefundOrder] = useState(null)
  const [refundReason, setRefundReason] = useState("")
  const [refundOther, setRefundOther] = useState("")
  const tabs = [
    "All",
    "Pending",
    "Processing",
    "Completed",
    "Cancelled",
    "Refunded",
  ]
  const summaryStatuses = [
    "Pending",
    "Processing",
    "Completed",
    "Cancelled",
    "Voided",
    "Refunded",
  ]
  let orders = data.transactions
    .filter(
      (t) =>
        t.customerId === user.id &&
        t.channel === "online-order" &&
        (tab === "All" || t.status === tab),
    )
    .sort((a, b) => new Date(b.date) - new Date(a.date))
  const buyAgain = async (t) => {
    for (let i of data.transactionItems.filter((i) => i.transactionId === t.id))
      await addCart(i.variantId, i.qty)
  }
  return (
    <>
      <Heading
        eyebrow="YOUR JOURNEY"
        title={
          <>
            MY <span className="maroon">ORDERS.</span>
          </>
        }
        description="Follow your pairs from order placed to doorstep."
      />
      <div
        className="toolbar"
        style={{ overflowX: "auto", flexWrap: "nowrap" }}
      >
        {tabs.map((x) => (
          <button
            className={"btn small " + (tab === x ? "primary" : "")}
            onClick={() => setTab(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {!orders.length && (
        <Empty text="No orders here yet. Your next favorite pair is waiting." />
      )}
      {orders.map((t) => (
        <div className="card" style={{ padding: 20, marginBottom: 14 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderBottom: "1px solid #2A2A2F",
              paddingBottom: 14,
              marginBottom: 14,
            }}
          >
            <span>
              ORDER #{t.id.slice(0, 8)}{" "}
              <span className="muted">· {date(t.date)}</span>
            </span>
            <Status value={t.status} />
          </div>
          {data.transactionItems
            .filter((i) => i.transactionId === t.id)
            .map((i) => {
              let v = data.productVariants.find((v) => v.id === i.variantId)
              let p = data.products.find((p) => p.id === v?.productId)
              return (
                <div
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <img
                    src={p?.images[0]}
                    style={{
                      width: 60,
                      height: 60,
                      objectFit: "cover",
                      borderRadius: 7,
                    }}
                  />
                  <div style={{ flex: 1 }}>
                    <Brand
                      compact
                      name={data.brands.find((b) => b.id === p?.brandId)?.name}
                    />
                    <div>
                      {p?.name} · US {v?.size} · {v?.color} · ×{i.qty}
                    </div>
                  </div>
                  <strong>{money(i.unitPrice * i.qty)}</strong>
                </div>
              )
            })}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderTop: "1px solid #2A2A2F",
              paddingTop: 14,
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="btn small" onClick={() => setDetail(t)}>
                <Truck size={14} /> Track order
              </button>
              {(t.status === "Completed" ||
                summaryStatuses.includes(t.status)) && (
                <button
                  className="btn small"
                  onClick={() =>
                    t.status === "Completed" ? setReceipt(t) : setSummary(t)
                  }
                >
                  <Receipt size={14} />{" "}
                  {t.status === "Completed"
                    ? "View receipt"
                    : "View order summary"}
                </button>
              )}
              {t.status === "Pending" && (
                <button
                  className="btn small danger"
                  onClick={() => {
                    setCancelOrder(t)
                    setCancelReason("")
                    setCancelOther("")
                  }}
                >
                  Cancel order
                </button>
              )}
              {t.status === "Completed" &&
                !["Pending", "Approved"].includes(
                  (data.refunds || []).find((r) => r.transactionId === t.id)
                    ?.status,
                ) && (
                  <button
                    className="btn small danger"
                    onClick={() => {
                      setRefundOrder(t)
                      setRefundReason("")
                      setRefundOther("")
                    }}
                  >
                    Request Refund
                  </button>
                )}
              {(data.refunds || []).find((r) => r.transactionId === t.id) && (
                <span className="muted" style={{ alignSelf: "center" }}>
                  Refund:{" "}
                  {
                    (data.refunds || []).find((r) => r.transactionId === t.id)
                      .status
                  }
                </span>
              )}
              <button className="btn small" onClick={() => buyAgain(t)}>
                <RotateCcw size={14} /> Buy again
              </button>
              {!["Cancelled", "Refunded", "Voided"].includes(t.status) &&
                (adminOrderLabel(t) === "Delivered" ||
                  ["Delivered", "Completed"].includes(t.status)) && (
                <button
                  className="btn small"
                  onClick={() => {
                    let item = data.transactionItems.find(
                      (i) => i.transactionId === t.id,
                    )
                    setRating(item)
                  }}
                >
                  <Star size={14} /> Rate
                </button>
              )}
            </div>
            <strong>
              Total: <span className="amber">{money(t.total)}</span>
            </strong>
          </div>
        </div>
      ))}
      {refundOrder && (
        <Modal
          title="Request a refund"
          onClose={() => setRefundOrder(null)}
        >
          <p className="muted">
            Order #{refundOrder.recordNumber || refundOrder.id.slice(0, 8)} ·{" "}
            {money(refundOrder.total)}
          </p>
          <Field label="Reason (required)">
            <select
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
            >
              <option value="">Select a reason</option>
              <option value="Wrong item">Wrong item</option>
              <option value="Wrong size">Wrong size</option>
              <option value="Item damaged">Item damaged</option>
              <option value="Not as described">Not as described</option>
              <option value="Changed my mind">Changed my mind</option>
              <option value="Other">Other</option>
            </select>
          </Field>
          {refundReason === "Other" && (
            <Field label="Please specify (required)">
              <textarea
                value={refundOther}
                onChange={(e) => setRefundOther(e.target.value)}
                placeholder="Enter your reason..."
              />
            </Field>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button
              className="btn"
              type="button"
              onClick={() => setRefundOrder(null)}
            >
              Keep order
            </button>
            <button
              className="btn danger"
              type="button"
              disabled={
                !refundReason ||
                (refundReason === "Other" && !refundOther.trim())
              }
              onClick={async () => {
                const finalReason =
                  refundReason === "Other" ? refundOther.trim() : refundReason
                const res = await run(
                  () =>
                    db.requestRefund(
                      refundOrder.id,
                      refundOrder.total,
                      finalReason,
                    ),
                  "Refund requested.",
                )
                if (res !== null) setRefundOrder(null)
              }}
            >
              Submit request
            </button>
          </div>
        </Modal>
      )}
      {cancelOrder && (
        <Modal
          title="Cancel this order?"
          onClose={() => setCancelOrder(null)}
        >
          <p className="muted">
            Order #{cancelOrder.recordNumber || cancelOrder.id.slice(0, 8)} ·{" "}
            {money(cancelOrder.total)}
          </p>
          <Field label="Reason (required)">
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            >
              <option value="">Select a reason</option>
              <option value="Changed my mind">Changed my mind</option>
              <option value="Ordered by mistake">Ordered by mistake</option>
              <option value="Found a better price">Found a better price</option>
              <option value="Delivery takes too long">
                Delivery takes too long
              </option>
              <option value="Other">Other</option>
            </select>
          </Field>
          {cancelReason === "Other" && (
            <Field label="Please specify (required)">
              <textarea
                value={cancelOther}
                onChange={(e) => setCancelOther(e.target.value)}
                placeholder="Enter your reason..."
              />
            </Field>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button
              className="btn"
              type="button"
              onClick={() => setCancelOrder(null)}
            >
              Keep order
            </button>
            <button
              className="btn danger"
              type="button"
              disabled={
                !cancelReason ||
                (cancelReason === "Other" && !cancelOther.trim())
              }
              onClick={async () => {
                const finalReason =
                  cancelReason === "Other" ? cancelOther.trim() : cancelReason
                const res = await run(
                  () =>
                    db.changeOrder(
                      cancelOrder.id,
                      "Cancelled",
                      user,
                      finalReason,
                    ),
                  "Order cancelled and stock restored.",
                )
                if (res !== null) setCancelOrder(null)
              }}
            >
              Confirm cancel
            </button>
          </div>
        </Modal>
      )}
      {detail && (() => {
        const liveTx = data.transactions.find((t) => t.id === detail.id) || detail
        const unifiedStage = adminOrderLabel(liveTx)
        const txHistory = (data.orderStatusHistory || [])
          .filter((h) => h.transactionId === detail.id)
          .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
        const stageSteps = [
          { key: "Placed", label: "Order Placed" },
          { key: "Packed", label: "Packed" },
          { key: "Shipped", label: "Shipped" },
          { key: "Out for Delivery", label: "Out for Delivery" },
          { key: "Delivered", label: "Delivered" },
        ]
        const stageIdx = stageSteps.findIndex((s) => s.key === unifiedStage)
        const isTerminalEnd = unifiedStage === "Cancelled" || unifiedStage === "Refunded"
        return (
          <Modal title="Track your order" onClose={() => setDetail(null)}>
            <p>
              Order #{detail.id.slice(0, 8)} ·{" "}
              <Status value={unifiedStage} />
            </p>
            <p className="muted">
              Courier: {liveTx.courier || "Pending"}
              <br />
              Tracking number:{" "}
              {liveTx.trackingNumber || "Generated when shipped"}
            </p>
            <div className="divider" />
            {isTerminalEnd ? (
              <div className="progress-line" style={{ borderColor: "#C94A3D" }}>
                <strong style={{ color: "#C94A3D" }}>{unifiedStage}</strong>
              </div>
            ) : (
              stageSteps.map((step, i) => {
                const histEntry = txHistory.find((h) => h.status === step.key)
                const isDone = Boolean(histEntry) || (stageIdx >= 0 && i <= stageIdx)
                const isCurrent = stageIdx === i
                return (
                  <div
                    key={step.key}
                    className="progress-line"
                    style={{
                      opacity: isDone ? 1 : 0.35,
                      borderColor: isDone ? "#D9822B" : "#36363a",
                    }}
                  >
                    <strong style={{ color: isCurrent ? "#D9822B" : isDone ? "#fff" : undefined }}>
                      {step.label}
                    </strong>
                    {histEntry?.date && (
                      <div className="muted" style={{ fontSize: 11 }}>
                        {datetime(histEntry.date)}
                      </div>
                    )}
                  </div>
                )
              })
            )}
            <h3 style={{ marginTop: 18 }}>Status updates</h3>
            {txHistory.length === 0 ? (
              <p className="muted">No status updates yet.</p>
            ) : (
              txHistory.map((h) => (
                <p key={h.id} className="muted">
                  {datetime(h.date)} · {h.status} · {roleLabel(h.changedByRole)}
                </p>
              ))
            )}
          </Modal>
        )
      })()}
      {receipt && (
        <ReceiptView
          transaction={receipt}
          close={() => setReceipt(null)}
          customerView
        />
      )}
      {summary && (
        <OrderSummaryView
          transaction={summary}
          close={() => setSummary(null)}
        />
      )}
      {rating && (
        <Modal title="Rate your pair" onClose={() => setRating(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              let v = data.productVariants.find(
                (v) => v.id === rating.variantId,
              )
              await run(async () => {
                if (
                  data.reviews.some(
                    (r) =>
                      r.customerId === user.id && r.productId === v.productId,
                  )
                )
                  throw Error("You already reviewed this product.")
                await db.add("reviews", {
                  productId: v.productId,
                  customerId: user.id,
                  rating: score,
                  comment,
                  date: new Date().toISOString(),
                  reply: "",
                  repliedByStaffId: null,
                  repliedAt: null,
                })
                await db.log(user, "Reviewed a product", "Feedback")
              }, "Review submitted.")
              setRating(null)
              setComment("")
            }}
          >
            <p className="muted">How was your experience?</p>
            <div style={{ display: "flex", gap: 5, marginBottom: 20 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  type="button"
                  style={{
                    background: "none",
                    border: 0,
                    color: n <= score ? "#D9822B" : "#555",
                  }}
                  onClick={() => setScore(n)}
                >
                  <Star fill={n <= score ? "#D9822B" : "none"} />
                </button>
              ))}
            </div>
            <Field label="Your review">
              <textarea
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </Field>
            <button className="btn primary" style={{ marginTop: 15 }}>
              Submit review
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
function CustomerDashboard() {
  const { data, user, navigate } = useApp()
  let orders = data.transactions.filter(
    (t) => t.customerId === user.id && t.channel === "online-order",
  )
  let spent = orders
    .filter((t) => t.status === "Delivered")
    .reduce((n, t) => n + t.total, 0)
  return (
    <>
      <Heading
        eyebrow="WELCOME TO YOUR SPACE"
        title={
          <>
            HEY,{" "}
            <span className="maroon">
              {(user?.name || user?.email || "Staff").split(" ")[0].toUpperCase()}.
            </span>
          </>
        }
        description="Your footwear journey, all in one place."
      />
      <div className="grid-cards">
        {[
          ["Total orders", orders.length, "orders"],
          [
            "Pairs delivered",
            orders.filter((t) => t.status === "Delivered").length,
            "orders",
          ],
          [
            "On the way",
            orders.filter((t) =>
              ["Pending", "Processing", "Shipped"].includes(t.status),
            ).length,
            "orders",
          ],
          ["Total spent", money(spent), "orders"],
        ].map(([label, value, to]) => (
          <div
            className="card metric clickable"
            onClick={() => navigate("/shop/" + to)}
          >
            <div className="muted">{label}</div>
            <div className="value" style={{ marginTop: 25 }}>
              {value}
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 30 }}>
        <StoreRow
          title="PICKS FOR YOUR NEXT MOVE."
          eyebrow="JUST FOR YOU"
          products={data.products.slice(0, 4)}
        />
      </div>
    </>
  )
}
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" })
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
    document.querySelectorAll(".content").forEach((el) => {
      el.scrollTop = 0
    })
  }, [pathname])
  return null
}
export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AppInner />
    </BrowserRouter>
  )
}

// @ts-nocheck
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Link } from "react-router-dom"
import { cardThumb } from "./cardThumbs"

const BULBS = ["gold", "warm", "crimson"]
const WIRE_ARCHES = Array.from({ length: 8 }, (_, s) => {
  const x0 = s * 180
  const cx = x0 + 90
  const x2 = (s + 1) * 180
  return { x0, cx, x2 }
})
const WIRE_PATH = WIRE_ARCHES.map(
  ({ x0, cx, x2 }, s) => `${s === 0 ? `M${x0} 2 ` : ""}Q${cx} 25 ${x2} 2`,
).join(" ")
const WIRE_HIGHLIGHT_PATH = WIRE_ARCHES.map(
  ({ x0, cx, x2 }, s) => `${s === 0 ? `M${x0} 2.6 ` : ""}Q${cx} 25.6 ${x2} 2.6`,
).join(" ")

export function AuthPopup({ mode, onSwitchMode, onClose, app, Logo }: any) {
  const { data, signIn, navigate } = app
  const org = data?.organization?.[0] || {}
  const promo = (() => {
    const p = org?.settings?.promoSale
    if (!p?.enabled || !p.startDate || !p.endDate) return null
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())
    const minSpend = Number(p.minSpend || 0)
    const discountAmount = Number(p.discountAmount || 0)
    if (p.endDate < p.startDate || minSpend < 0 || discountAmount <= 0) return null
    if (today < p.startDate || today > p.endDate) return null
    return { ...p, minSpend, discountAmount }
  })()
  const [promoDismissed, setPromoDismissed] = useState(false)
  const [loginEmail, setLoginEmail] = useState("")
  const [loginPass, setLoginPass] = useState("")
  const [loginShowPass, setLoginShowPass] = useState(false)
  const [loginErr, setLoginErr] = useState("")
  const [loggingIn, setLoggingIn] = useState(false)
  const [suFirst, setSuFirst] = useState("")
  const [suLast, setSuLast] = useState("")
  const [suEmail, setSuEmail] = useState("")
  const [suPass, setSuPass] = useState("")
  const [suConfirm, setSuConfirm] = useState("")
  const [suShowPass, setSuShowPass] = useState(false)
  const [suShowConfirm, setSuShowConfirm] = useState(false)
  const [suTerms, setSuTerms] = useState(false)
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState("")
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState("")
  const [resendErr, setResendErr] = useState("")

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const goShop = () => {
    onClose()
    if (window.location.pathname !== "/shop") navigate("/shop")
  }

  const rules = [
    ["At least 8 characters", suPass.length >= 8],
    ["One uppercase letter", /[A-Z]/.test(suPass)],
    ["One lowercase letter", /[a-z]/.test(suPass)],
    ["One number", /[0-9]/.test(suPass)],
    ["One special character (e.g. ! @ # $ %)", /[^A-Za-z0-9]/.test(suPass)],
  ]
  const allRulesMet = rules.every(([, ok]) => ok)
  const passwordsMatch = suPass.length > 0 && suPass === suConfirm
  const canSubmit = suFirst.trim() && suLast.trim() && suEmail.trim() && allRulesMet && passwordsMatch && suTerms && !loggingIn

  return createPortal(
    <div
      style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.8)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, overflowY: "auto", fontFamily: "'Inter', sans-serif" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ position: "relative", width: "100%", maxWidth: 860, maxHeight: "90vh", overflowY: "auto", borderRadius: 24, background: "#141418", border: "1px solid rgba(255,255,255,0.15)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", boxShadow: "0 25px 50px rgba(0,0,0,0.7)" }}
      >
        <button type="button" onClick={onClose} aria-label="Close Sign In" style={{ position: "absolute", top: 14, right: 14, zIndex: 20, width: 32, height: 32, borderRadius: 999, background: "rgba(255,255,255,0.1)", border: 0, color: "#fff" }}>×</button>
        <div className="hide-mobile" style={{ position: "relative", padding: 32, display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 420 }}>
          <img src="https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=900&q=85" alt="JACOH STEP" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.4 }} />
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, #0b0b0d, rgba(11,11,13,0.7), rgba(77,16,39,0.4))" }} />
          <div style={{ position: "relative", zIndex: 10 }}><Logo /></div>
          <div style={{ position: "relative", zIndex: 10 }}>
            <p style={{ fontSize: 11, letterSpacing: "0.28em", textTransform: "uppercase", color: "#d1d5db", fontWeight: 600 }}>STEP INTO YOUR STYLE</p>
            <h3 className="display" style={{ fontSize: 36, lineHeight: 1, margin: "8px 0" }}>PREMIUM<br /><span style={{ color: "#962650" }}>FOOTWEAR</span><br />FOR EVERY JOURNEY.</h3>
            <p className="muted" style={{ fontSize: 12 }}>Quality footwear from top brands, designed for comfort, style, and your everyday adventures.</p>
          </div>
        </div>
        <div style={{ padding: 32, background: "#121216" }}>
          <button type="button" onClick={goShop} className="text-link" style={{ fontSize: 12, marginBottom: 14 }}>← Back to shop</button>
          {mode === "login" ? (
            <>
              <div style={{ textAlign: "center", marginBottom: 20 }}>
                <h3 className="display" style={{ fontSize: 28, margin: 0 }}>WELCOME BACK</h3>
                <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>Log in to your {org.businessName || org.name || "JACOH STEP"} account.</p>
              </div>
              {loginErr && <div className="badge danger" style={{ width: "100%", justifyContent: "center", padding: 8, marginBottom: 12 }}>{loginErr}</div>}
              <form
                style={{ display: "flex", flexDirection: "column", gap: 14 }}
                onSubmit={async (e) => {
                  e.preventDefault()
                  setLoginErr("")
                  setLoggingIn(true)
                  try {
                    await signIn(loginEmail, loginPass)
                    onClose(true)
                  } catch (err: any) {
                    setLoginErr(err?.message || "Incorrect email or password.")
                  } finally {
                    setLoggingIn(false)
                  }
                }}
              >
                <label className="field"><span>Email address</span><input type="email" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="you@example.com" /></label>
                <label className="field">
                  <span>Password</span>
                  <div style={{ position: "relative" }}>
                    <input type={loginShowPass ? "text" : "password"} required value={loginPass} onChange={(e) => setLoginPass(e.target.value)} placeholder="Enter your password" style={{ width: "100%", paddingRight: 44 }} />
                    <button type="button" onClick={() => setLoginShowPass((v) => !v)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: 0, color: "#9ca3af", fontSize: 12 }}>{loginShowPass ? "Hide" : "Show"}</button>
                  </div>
                </label>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" defaultChecked /> Remember me</label>
                  <Link to="/forgot-password" onClick={onClose} className="text-link">Forgot password?</Link>
                </div>
                <button type="submit" disabled={loggingIn} className="btn primary" style={{ width: "100%" }}>{loggingIn ? "Logging in..." : "Log In →"}</button>
              </form>
              <div style={{ marginTop: 18, textAlign: "center", fontSize: 12 }} className="muted">
                <p>Don't have an account? <button type="button" onClick={() => { setLoginErr(""); onSwitchMode("signup") }} className="text-link">Create account</button></p>
                <button type="button" onClick={goShop} className="muted" style={{ background: "none", border: 0, textDecoration: "underline" }}>Continue as guest</button>
              </div>
            </>
          ) : pendingConfirmEmail ? (
            <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 12, padding: "12px 0" }}>
              <h3 className="display" style={{ fontSize: 26, margin: 0 }}>CHECK YOUR EMAIL TO CONFIRM YOUR ACCOUNT</h3>
              <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                We sent a confirmation link to <strong style={{ color: "#fff" }}>{pendingConfirmEmail}</strong>. Click the link in your email to activate your account.
              </p>
              {resendErr && <div className="badge danger" style={{ width: "100%", justifyContent: "center", padding: 8 }}>{resendErr}</div>}
              {resendMsg && <div className="badge" style={{ width: "100%", justifyContent: "center", padding: 8, background: "#8FA05A", color: "#10120b" }}>{resendMsg}</div>}
              <button
                type="button"
                className="btn primary"
                disabled={resending}
                onClick={async () => {
                  setResending(true)
                  setResendErr("")
                  setResendMsg("")
                  try {
                    const { resendSignupConfirmation } = await import("./services/db")
                    await resendSignupConfirmation(pendingConfirmEmail)
                    setResendMsg("Confirmation email resent.")
                  } catch (err: any) {
                    setResendErr(err?.message || "Could not resend confirmation email.")
                  } finally {
                    setResending(false)
                  }
                }}
              >
                {resending ? "Sending..." : "Resend confirmation email"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingConfirmEmail("")
                  setResendMsg("")
                  setResendErr("")
                  setLoginErr("")
                  onSwitchMode("login")
                }}
                className="text-link"
                style={{ fontSize: 12 }}
              >
                Back to log in
              </button>
            </div>
          ) : (
            <>
              <div style={{ textAlign: "center", marginBottom: 16 }}>
                <h3 className="display" style={{ fontSize: 28, margin: 0 }}>CREATE ACCOUNT</h3>
                <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>Join {org.businessName || org.name || "JACOH STEP"} today.</p>
              </div>
              {loginErr && <div className="badge danger" style={{ width: "100%", justifyContent: "center", padding: 8, marginBottom: 10 }}>{loginErr}</div>}
              <form
                style={{ display: "flex", flexDirection: "column", gap: 10 }}
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!canSubmit) return
                  setLoginErr("")
                  setLoggingIn(true)
                  try {
                    const { signup } = await import("./services/db")
                    const res: any = await signup("customer", { firstName: suFirst.trim(), lastName: suLast.trim(), email: suEmail.trim(), password: suPass })
                    if (res?.needsConfirmation) {
                      setPendingConfirmEmail(res.email || suEmail.trim())
                      setResendMsg("")
                      setResendErr("")
                      return
                    }
                    await signIn(suEmail.trim(), suPass)
                    onClose(true)
                  } catch (err: any) {
                    setLoginErr(err?.message || "Could not create account.")
                  } finally {
                    setLoggingIn(false)
                  }
                }}
              >
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <label className="field"><span>First name</span><input required value={suFirst} onChange={(e) => setSuFirst(e.target.value)} placeholder="Juan" /></label>
                  <label className="field"><span>Last name</span><input required value={suLast} onChange={(e) => setSuLast(e.target.value)} placeholder="Dela Cruz" /></label>
                </div>
                <label className="field"><span>Email address</span><input type="email" required value={suEmail} onChange={(e) => setSuEmail(e.target.value)} placeholder="you@example.com" /></label>
                <label className="field">
                  <span>Password</span>
                  <div style={{ position: "relative" }}>
                    <input type={suShowPass ? "text" : "password"} required value={suPass} onChange={(e) => setSuPass(e.target.value)} placeholder="Create a strong password" style={{ width: "100%", paddingRight: 40 }} />
                    <button type="button" onClick={() => setSuShowPass((v) => !v)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: 0, color: "#9ca3af", fontSize: 12 }}>{suShowPass ? "Hide" : "Show"}</button>
                  </div>
                </label>
                <div style={{ display: "grid", gap: 3, fontSize: 11 }}>
                  {rules.map(([label, ok]: any) => (
                    <div key={label} style={{ color: ok ? "#8FA05A" : "#9ca3af" }}>{ok ? "✓" : "○"} {label}</div>
                  ))}
                </div>
                <label className="field">
                  <span>Confirm password</span>
                  <div style={{ position: "relative" }}>
                    <input type={suShowConfirm ? "text" : "password"} required value={suConfirm} onChange={(e) => setSuConfirm(e.target.value)} placeholder="Re-enter password" style={{ width: "100%", paddingRight: 40 }} />
                    <button type="button" onClick={() => setSuShowConfirm((v) => !v)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: 0, color: "#9ca3af", fontSize: 12 }}>{suShowConfirm ? "Hide" : "Show"}</button>
                  </div>
                </label>
                {suConfirm.length > 0 && (
                  <div style={{ fontSize: 11, color: passwordsMatch ? "#8FA05A" : "#f87171" }}>
                    {passwordsMatch ? "✓ Passwords match" : "Passwords do not match"}
                  </div>
                )}
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                  <input type="checkbox" checked={suTerms} onChange={(e) => setSuTerms(e.target.checked)} />
                  <span>I agree to the Terms and Privacy Policy</span>
                </label>
                <button type="submit" disabled={!canSubmit} className="btn primary" style={{ width: "100%" }}>{loggingIn ? "Creating..." : "Create account"}</button>
              </form>
              <div style={{ marginTop: 14, textAlign: "center", fontSize: 12 }} className="muted">
                <p>Already have an account? <button type="button" onClick={() => { setLoginErr(""); onSwitchMode("login") }} className="text-link">Log in</button></p>
                <button type="button" onClick={goShop} className="muted" style={{ background: "none", border: 0, textDecoration: "underline" }}>Continue as guest</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default function LandingPage({ app, Logo, NotificationBell, money, productPrice }: any) {
  const { data, user, cart, addCart, navigate, notify, signIn } = app
  const org = data?.organization?.[0] || {}
  const promo = (() => {
    const p = org?.settings?.promoSale
    if (!p?.enabled || !p.startDate || !p.endDate) return null
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())
    const minSpend = Number(p.minSpend || 0)
    const discountAmount = Number(p.discountAmount || 0)
    if (p.endDate < p.startDate || minSpend < 0 || discountAmount <= 0) return null
    if (today < p.startDate || today > p.endDate) return null
    return { ...p, minSpend, discountAmount }
  })()
  const [promoDismissed, setPromoDismissed] = useState(false)
  const activeProducts = (data?.products || []).filter((p: any) => p.status === "active")
  const brands = (data?.brands || []).filter((b: any) => b.status !== "inactive")

  const [snowEnabled, setSnowEnabled] = useState(true)
  const [slide, setSlide] = useState(0)
  const [activeBrand, setActiveBrand] = useState("All")
  const [activeGender, setActiveGender] = useState("All")
  const [search, setSearch] = useState("")
  const [assemblyPct, setAssemblyPct] = useState(0)
  const [exploded, setExploded] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [authMode, setAuthMode] = useState<"login" | "signup">("login")
  const [loginEmail, setLoginEmail] = useState("")
  const [loginPass, setLoginPass] = useState("")
  const [loginShowPass, setLoginShowPass] = useState(false)
  const [loginErr, setLoginErr] = useState("")
  const [loggingIn, setLoggingIn] = useState(false)
  const [suFirst, setSuFirst] = useState("")
  const [suLast, setSuLast] = useState("")
  const [suEmail, setSuEmail] = useState("")
  const [suPass, setSuPass] = useState("")
  const [suConfirm, setSuConfirm] = useState("")
  const [suShowPass, setSuShowPass] = useState(false)
  const [suShowConfirm, setSuShowConfirm] = useState(false)
  const [suTerms, setSuTerms] = useState(false)
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState("")
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState("")
  const [resendErr, setResendErr] = useState("")

  useEffect(() => {
    if (!loginOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [loginOpen])

  const snowRef = useRef<HTMLCanvasElement | null>(null)
  const heroCardRef = useRef<HTMLDivElement | null>(null)
  const anatomyRef = useRef<HTMLDivElement | null>(null)
  const tiltRef = useRef<HTMLDivElement | null>(null)
  const manualRef = useRef(false)
  const autoPlayingRef = useRef(false)
  const [autoPlaying, setAutoPlaying] = useState(false)
  const [zoomFocus, setZoomFocus] = useState(false)

  const canTiltHero = () => {
    if (typeof window === "undefined") return false
    if (window.innerWidth <= 760) return false
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false
    if (window.matchMedia("(hover: none), (pointer: coarse)").matches) return false
    return true
  }

  const onHeroPointerMove = (e: any) => {
    const el = heroCardRef.current
    if (!el || !canTiltHero()) return
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const nx = (e.clientX - rect.left) / rect.width - 0.5
    const ny = (e.clientY - rect.top) / rect.height - 0.5
    const maxDeg = 6
    const ry = Math.max(-maxDeg, Math.min(maxDeg, nx * 2 * maxDeg))
    const rx = Math.max(-maxDeg, Math.min(maxDeg, -ny * 2 * maxDeg))
    el.style.setProperty("--hero-rx", `${rx.toFixed(2)}deg`)
    el.style.setProperty("--hero-ry", `${ry.toFixed(2)}deg`)
  }

  const onHeroPointerLeave = () => {
    const el = heroCardRef.current
    if (!el) return
    el.style.setProperty("--hero-rx", "0deg")
    el.style.setProperty("--hero-ry", "0deg")
  }

  useEffect(() => {
    const canvas = snowRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    const isMobile = () => window.innerWidth <= 760 || window.matchMedia("(pointer: coarse)").matches

    let w = (canvas.width = window.innerWidth)
    let h = (canvas.height = window.innerHeight)

    const buildFlakes = () => {
      const compact = isMobile()
      const distantCount = compact ? 22 : 36
      const midCount = compact ? 14 : 26
      const bokehCount = compact ? 0 : 8
      const list: any[] = []
      for (let i = 0; i < distantCount; i++) {
        list.push({
          layer: 0,
          x: Math.random() * w,
          y: Math.random() * h,
          r: Math.random() * 0.7 + 0.65,
          vy: Math.random() * 0.22 + 0.22,
          vx: Math.random() * 0.24 - 0.12,
          phase: Math.random() * Math.PI * 2,
          amp: 0.12,
          alpha: Math.random() * 0.12 + 0.22,
        })
      }
      for (let i = 0; i < midCount; i++) {
        list.push({
          layer: 1,
          x: Math.random() * w,
          y: Math.random() * h,
          r: Math.random() * 0.9 + 1.35,
          vy: Math.random() * 0.35 + 0.48,
          vx: Math.random() * 0.36 - 0.18,
          phase: Math.random() * Math.PI * 2,
          amp: 0.24,
          alpha: Math.random() * 0.16 + 0.38,
        })
      }
      for (let i = 0; i < bokehCount; i++) {
        list.push({
          layer: 2,
          x: Math.random() * w,
          y: Math.random() * h,
          r: Math.random() * 2.4 + 3.8,
          vy: Math.random() * 0.3 + 0.65,
          vx: Math.random() * 0.4 - 0.2,
          phase: Math.random() * Math.PI * 2,
          amp: 0.35,
          alpha: Math.random() * 0.06 + 0.1,
        })
      }
      return list
    }

    let flakes = buildFlakes()
    const onResize = () => {
      w = canvas.width = window.innerWidth
      h = canvas.height = window.innerHeight
      flakes = buildFlakes()
    }
    window.addEventListener("resize", onResize)

    let raf = 0
    let tick = 0
    const renderFrame = (animate: boolean) => {
      ctx.clearRect(0, 0, w, h)
      if (!snowEnabled) return
      tick += 0.015

      for (const f of flakes) {
        if (f.layer === 2) {
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r)
          grad.addColorStop(0, `rgba(255,255,255,${f.alpha})`)
          grad.addColorStop(0.55, `rgba(255,255,255,${(f.alpha * 0.45).toFixed(3)})`)
          grad.addColorStop(1, "rgba(255,255,255,0)")
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.fillStyle = `rgba(255,255,255,${f.alpha})`
          ctx.beginPath()
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
          ctx.fill()
        }

        if (animate) {
          f.y += f.vy
          f.x += f.vx + Math.sin(tick + f.phase) * f.amp
          if (f.y > h + f.r) {
            f.y = -f.r - 2
            f.x = Math.random() * w
          }
          if (f.x > w + f.r) f.x = -f.r
          if (f.x < -f.r) f.x = w + f.r
        }
      }
    }

    const draw = () => {
      if (reducedMotion.matches) {
        renderFrame(false)
        return
      }
      renderFrame(true)
      raf = requestAnimationFrame(draw)
    }

    const onMotionChange = () => {
      cancelAnimationFrame(raf)
      if (reducedMotion.matches) {
        renderFrame(false)
      } else {
        raf = requestAnimationFrame(draw)
      }
    }
    reducedMotion.addEventListener?.("change", onMotionChange)
    raf = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("resize", onResize)
      reducedMotion.removeEventListener?.("change", onMotionChange)
    }
  }, [snowEnabled])

  useEffect(() => {
    const t = setInterval(() => setSlide((s) => (s + 1) % 2), 6000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    const syncHeaderVars = () => {
      const headerEl = document.querySelector(".store-header") as HTMLElement | null
      const lightsEl = document.querySelector(".fairy-lights-strip") as HTMLElement | null
      if (headerEl) {
        document.documentElement.style.setProperty("--header-h", `${headerEl.offsetHeight}px`)
      }
      if (lightsEl) {
        document.documentElement.style.setProperty("--lights-h", `${lightsEl.offsetHeight}px`)
      }
    }
    syncHeaderVars()
    window.addEventListener("resize", syncHeaderVars)
    return () => window.removeEventListener("resize", syncHeaderVars)
  }, [])

  useEffect(() => {
    const onScroll = () => {
      if (autoPlayingRef.current || !anatomyRef.current) return
      const rect = anatomyRef.current.getBoundingClientRect()
      const vh = window.innerHeight
      const start = vh * 0.72
      const end = vh * 0.12
      const prog = Math.max(0, Math.min(1, (start - rect.top) / Math.max(1, start - end)))
      setExploded(false)
      setAssemblyPct(Math.round(prog * 100))
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const runAutoplay = () => {
    manualRef.current = true
    autoPlayingRef.current = true
    setAutoPlaying(true)
    setZoomFocus(true)
    setExploded(false)
    if (tiltRef.current) {
      tiltRef.current.style.transform = "rotateY(0deg) rotateX(0deg)"
    }
    const steps = [12, 38, 63, 100]
    let i = 0
    setAssemblyPct(steps[0])
    const timer = window.setInterval(() => {
      i += 1
      if (i >= steps.length) {
        window.clearInterval(timer)
        autoPlayingRef.current = false
        setAutoPlaying(false)
        return
      }
      setAssemblyPct(steps[i])
    }, 1100)
  }

  const p = exploded ? 0 : assemblyPct / 100
  const inv = 1 - p
  const stepIdx = Math.min(3, Math.floor(p * 4))
  const stepProgressPct = (stepIdx + 1) * 25
  const stepLabels = [
    "01 / 04 — Outsole",
    "02 / 04 — Midsole",
    "03 / 04 — Upper",
    "04 / 04 — Laces & Tongue",
  ]
  const hotspots = [
    { id: 0, label: "01 OUTSOLE", left: "36%", top: "79%", panX: "12%", panY: "-18%" },
    { id: 1, label: "02 MIDSOLE", left: "29%", top: "71%", panX: "16%", panY: "-12%" },
    { id: 2, label: "03 UPPER", left: "38%", top: "52%", panX: "8%", panY: "-2%" },
    { id: 3, label: "04 LACES & TONGUE", left: "55%", top: "38%", panX: "-4%", panY: "10%" },
  ]
  const activeHotspot = hotspots[stepIdx]

  const newestFirst = [...activeProducts].sort(
    (a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )
  const filteredProducts = newestFirst
    .filter((prod: any) => {
      const b = brands.find((br: any) => br.id === prod.brandId)
      const matchBrand = activeBrand === "All" || b?.name === activeBrand
      const matchGender =
        activeGender === "All" ||
        (activeGender === "Male"
          ? ["Male", "Unisex"].includes(prod.gender)
          : activeGender === "Female"
            ? ["Female", "Unisex"].includes(prod.gender)
            : prod.gender === activeGender)
      const q = search.trim().toLowerCase()
      const matchSearch =
        !q ||
        prod.name.toLowerCase().includes(q) ||
        (b?.name || "").toLowerCase().includes(q)
      return matchBrand && matchGender && matchSearch
    })
    .slice(0, 8)

  const heroProd = activeProducts[0]
  const heroProd2 = activeProducts[1] || activeProducts[0]
  const totalCartQty = (cart || []).reduce((s: number, c: any) => s + (c.qty || 1), 0)

  const handleQuickAdd = (prod: any) => {
    const v = (data?.productVariants || []).find((x: any) => x.productId === prod.id && x.stockQty > 0)
    if (!v) {
      navigate(`/shop/product/${prod.id}`)
      return
    }
    addCart(v.id, 1)
  }

  const comingSoon = (e?: any) => {
    if (e?.preventDefault) e.preventDefault()
    notify("Coming soon")
  }

  return (
    <div style={{ backgroundColor: "#0b0b0d", color: "#f3f4f6", minHeight: "100vh", overflowX: "clip", fontFamily: "'Inter', sans-serif" }}>
      <canvas
        ref={snowRef}
        className="hero-snow-canvas"
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: 60,
          opacity: snowEnabled ? 1 : 0,
          transition: "opacity 0.4s ease",
        }}
      />

      {/* 1. TOP UTILITY BAR */}
      <div style={{ background: "#070709", borderBottom: "1px solid rgba(255,255,255,0.1)", fontSize: 12, position: "relative", zIndex: 40 }}>
        <div className="store-container" style={{ padding: "8px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {promo && (
              <span style={{ fontWeight: 600, color: "#f5b864", letterSpacing: "0.03em" }}>
                🏷️ {promo.title || "PROMO SALE"}: {promo.startDate} – {promo.endDate} • {money(promo.discountAmount)} OFF (Min. {money(promo.minSpend)})
              </span>
            )}
            <button
              type="button"
              className="btn small ghost"
              onClick={() => setSnowEnabled((v) => !v)}
              style={{ borderRadius: 999, padding: "2px 10px" }}
            >
              ❄️ Snow: <strong style={{ color: "#e59a3c" }}>{snowEnabled ? "On" : "Off"}</strong>
            </button>
          </div>
          <div className="hide-mobile" style={{ display: "flex", gap: 18, color: "#9ca3af" }} />
        </div>
      </div>

      {/* 2. STICKY HEADER + CATEGORY NAV + FAIRY LIGHTS */}
      <header className="store-header">
        <div className="store-container">
          <div className="store-nav">
            <Link to="/"><Logo /></Link>
            <form
              className="store-search-form"
              style={{ flex: 1, maxWidth: 540, display: "flex", gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault()
                document.getElementById("featured-drops")?.scrollIntoView({ behavior: "smooth" })
              }}
            >
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search shoes, brands, or holiday drops..."
                style={{ width: "100%" }}
              />
              <button type="submit" className="btn primary">Search</button>
            </form>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {user && (
                <NotificationBell
                  notifications={[]}
                  unreadCount={0}
                  markRead={() => {}}
                  markAllRead={() => {}}
                />
              )}
              {user ? (
                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    onClick={() => setAccountOpen((v) => !v)}
                    className="btn"
                    style={{ borderColor: "#e59a3c" }}
                  >
                    {user.firstName || (user.name && !user.name.includes("@") ? user.name.split(" ")[0] : "") || "Account"}
                  </button>
                  {accountOpen && (
                    <div
                      className="card"
                      style={{ position: "absolute", right: 0, top: "100%", marginTop: 8, width: 180, padding: 8, zIndex: 70, display: "flex", flexDirection: "column", gap: 4 }}
                    >
                      {["owner", "staff", "super_admin"].includes(user.role) ? (
                        <>
                          <Link to="/admin/dashboard" onClick={() => setAccountOpen(false)} className="btn small ghost" style={{ justifyContent: "flex-start" }}>Go to Dashboard</Link>
                          <Link to="/staff/profile" onClick={() => setAccountOpen(false)} className="btn small ghost" style={{ justifyContent: "flex-start" }}>My Account</Link>
                        </>
                      ) : (
                        <>
                          <Link to="/account" onClick={() => setAccountOpen(false)} className="btn small ghost" style={{ justifyContent: "flex-start" }}>My Account</Link>
                          <Link to="/orders" onClick={() => setAccountOpen(false)} className="btn small ghost" style={{ justifyContent: "flex-start" }}>My Orders</Link>
                        </>
                      )}
                      <button type="button" onClick={() => { setAccountOpen(false); app.logout?.() }} className="btn small ghost danger" style={{ justifyContent: "flex-start" }}>Log out</button>
                    </div>
                  )}
                </div>
              ) : (
                <button type="button" onClick={() => app.openAuthPopup?.("login")} className="btn" style={{ borderColor: "#e59a3c" }}>
                  Sign in
                </button>
              )}
              {totalCartQty > 0 && (
                <button type="button" onClick={() => setCartOpen(true)} className="btn">Bag ({totalCartQty})</button>
              )}
            </div>
          </div>
          <nav style={{ display: "flex", justifyContent: "center", gap: 24, padding: "10px 0", borderTop: "1px solid rgba(255,255,255,0.06)", fontSize: 12, fontWeight: 700, textTransform: "uppercase" }}>
            <Link to="/shop">SHOP ALL</Link>
            <Link to="/shop?collection=new">NEW ARRIVALS</Link>
            <a href="#featured-drops" onClick={() => setActiveGender("Male")}>MEN</a>
            <a href="#featured-drops" onClick={() => setActiveGender("Female")}>WOMEN</a>
            <a href="#featured-drops" onClick={() => setActiveGender("Kids")}>KIDS</a>
            <a href="#featured-drops" onClick={() => setActiveGender("Unisex")}>UNISEX</a>
            <a href="#brands">BRANDS</a>
            <a href="#anatomy" style={{ color: "#962650" }}>ANATOMY</a>
          </nav>
        </div>
        <div className="fairy-lights-strip" aria-hidden="true">
          <svg
            className="fairy-lights-wire"
            viewBox="0 0 1440 28"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d={WIRE_PATH}
              stroke="rgba(34, 28, 31, 0.96)"
              strokeWidth="1.6"
            />
            <path
              d={WIRE_HIGHLIGHT_PATH}
              stroke="rgba(229, 169, 59, 0.18)"
              strokeWidth="0.65"
            />
          </svg>
          {Array.from({ length: 24 }, (_, i) => {
            const scallop = Math.floor(i / 3)
            const t = [0.22, 0.5, 0.78][i % 3]
            const leftPct = ((scallop + t) / 8) * 100
            const yPx = (1 - t) * (1 - t) * 2 + 2 * (1 - t) * t * 25 + t * t * 2
            const dur = [3.7, 4.4, 5.2, 4.1][i % 4]
            const delay = -((i * 0.65) % dur)
            return (
              <span
                key={i}
                className="fairy-bulb-node"
                style={{ left: `${leftPct.toFixed(3)}%`, top: `${(yPx - 1).toFixed(2)}px` }}
              >
                <span className="fairy-bulb-socket" />
                <span
                  className={`bulb ${BULBS[i % 3]}`}
                  style={{
                    animationDuration: `${dur}s`,
                    animationDelay: `${delay.toFixed(2)}s`,
                  }}
                />
              </span>
            )
          })}
        </div>
      </header>

      {/* 3. 2-SLIDE HERO CAROUSEL */}
      <section style={{ borderBottom: "1px solid rgba(255,255,255,0.1)", position: "relative", minHeight: 540, display: "flex", alignItems: "center", overflow: "hidden" }}>
        <img
          src={
            slide === 0
              ? "https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=1400&q=85"
              : "https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=1400&q=85"
          }
          alt="JACOH STEP Hero"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.4 }}
        />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, #0b0b0d 0%, rgba(28,9,18,0.88) 55%, rgba(11,11,13,0.72) 100%)" }} />

        <div className="store-container" style={{ position: "relative", zIndex: 10, padding: "48px 16px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 32, alignItems: "center" }}>
          <div>
            {slide === 0 && (
              <>
                <p style={{ fontSize: 12, letterSpacing: "0.28em", textTransform: "uppercase", color: "#d1d5db", fontWeight: 700 }}>
                  {org.tagline || "STEP INTO YOUR STYLE"}
                </p>
                <h1 className="display" style={{ fontSize: "clamp(42px, 6vw, 72px)", lineHeight: 0.95, margin: "14px 0" }}>
                  PREMIUM <span style={{ color: "#962650" }}>FOOTWEAR</span><br />FOR EVERY JOURNEY.
                </h1>
                <p className="muted" style={{ maxWidth: 520, lineHeight: 1.6 }}>
                  Quality footwear from top global brands, engineered for comfort, street-ready style, and your everyday adventures.
                </p>
              </>
            )}
            {slide === 1 && (
              <>
                <span className="badge">LIMITED EDITION • STREET &amp; COURT</span>
                <h1 className="display" style={{ fontSize: "clamp(42px, 6vw, 72px)", lineHeight: 0.95, margin: "14px 0" }}>
                  ENGINEERED FOR<br /><span style={{ color: "#e59a3c" }}>THE STREETS.</span>
                </h1>
                <p className="muted" style={{ maxWidth: 520, lineHeight: 1.6 }}>
                  From heritage classics to modern marathon runners — lock in your size before the season rush sells out.
                </p>
              </>
            )}
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 20 }}>
              <Link to="/shop" className="btn primary">Browse All Shoes →</Link>
              <a href="#anatomy" className="btn">Explore Sneaker Anatomy</a>
            </div>
          </div>

          {(slide === 0 ? heroProd : heroProd2) && (() => {
            const hp = slide === 0 ? heroProd : heroProd2
            const hb = brands.find((b: any) => b.id === hp.brandId)
            return (
              <div className="hero-showcase-perspective">
                <div
                  ref={heroCardRef}
                  className="card hero-showcase-card"
                  onPointerMove={onHeroPointerMove}
                  onPointerLeave={onHeroPointerLeave}
                >
                  <Link to={`/shop/product/${hp.id}`}>
                    <div className="hero-showcase-media">
                      {hp.images?.[0] && <img src={hp.images[0]} alt={hp.name} />}
                    </div>
                  </Link>
                  <div className="hero-showcase-meta" style={{ marginTop: 14, display: "flex", justifyContent: "space-between", alignItems: "end", gap: 8 }}>
                    <div>
                      <div className="muted" style={{ fontSize: 11, textTransform: "uppercase" }}>{hb?.name || org.name || "JACOH STEP"}</div>
                      <h3 style={{ margin: "4px 0 0", color: "#fff" }}>{hp.name}</h3>
                    </div>
                    <strong style={{ color: "#E5A93B", fontSize: 18 }}>{money(productPrice(hp))}</strong>
                  </div>
                  <button type="button" className="btn primary hero-showcase-cta" onClick={() => handleQuickAdd(hp)}>
                    Quick Add to Bag +
                  </button>
                </div>
              </div>
            )
          })()}
        </div>

        <button type="button" aria-label="Previous slide" onClick={() => setSlide((s) => (s + 1) % 2)} style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", zIndex: 20, width: 40, height: 40, borderRadius: 999, background: "rgba(0,0,0,0.6)", border: "1px solid rgba(255,255,255,0.2)", color: "#fff" }}>‹</button>
        <button type="button" aria-label="Next slide" onClick={() => setSlide((s) => (s + 1) % 2)} style={{ position: "absolute", right: 16, top: "50%", transform: "translateY(-50%)", zIndex: 20, width: 40, height: 40, borderRadius: 999, background: "rgba(0,0,0,0.6)", border: "1px solid rgba(255,255,255,0.2)", color: "#fff" }}>›</button>
        <div style={{ position: "absolute", bottom: 18, left: "50%", transform: "translateX(-50%)", zIndex: 20, display: "flex", gap: 8 }}>
          {[0, 1].map((i) => (
            <button key={i} type="button" onClick={() => setSlide(i)} style={{ width: slide === i ? 30 : 10, height: 8, borderRadius: 999, border: 0, background: slide === i ? "#e59a3c" : "rgba(255,255,255,0.35)" }} />
          ))}
        </div>
      </section>

      {/* 4. BRAND STRIP */}
      <section id="brands" style={{ background: "#141418", borderBottom: "1px solid rgba(255,255,255,0.1)", padding: "24px 0" }}>
        <div className="store-container" style={{ padding: "0 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <span className="muted" style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase" }}>Shop Official Partner Brands</span>
            <button type="button" className="text-link" onClick={() => setActiveBrand("All")}>View All Brands</button>
          </div>
          <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
            {["All", ...brands.map((b: any) => b.name)].map((bName) => (
              <button
                key={bName}
                type="button"
                className={`btn small ${activeBrand === bName ? "primary" : ""}`}
                onClick={() => {
                  setActiveBrand(bName)
                  if (bName !== "All") document.getElementById("featured-drops")?.scrollIntoView({ behavior: "smooth" })
                }}
              >
                {bName}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 5. SCROLL-DRIVEN SNEAKER ASSEMBLY */}
      <section id="anatomy" style={{ padding: "64px 0", scrollMarginTop: 140, borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
        <div className="store-container" style={{ padding: "0 16px" }}>
          <div style={{ maxWidth: 640, marginBottom: 40 }}>
            <span className="badge">SHOE GUIDE</span>
            <h2 className="display" style={{ fontSize: "clamp(32px, 4vw, 48px)", margin: "10px 0" }}>
              Parts of a <span style={{ color: "#e59a3c" }}>Shoe</span>
            </h2>
            <p className="muted">General guide. Materials vary by brand and model.</p>
          </div>

          <div ref={anatomyRef} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 32, alignItems: "start" }}>
            <div style={{ position: "sticky", top: 110 }}>
              <div className="card" style={{ padding: 24 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <strong>{stepLabels[stepIdx]}</strong>
                  <span style={{ color: "#e59a3c", fontWeight: 700 }}>{assemblyPct}% ASSEMBLED</span>
                </div>
                <div
                  className="anatomy-stage"
                  onMouseMove={(e) => {
                    if (!tiltRef.current) return
                    const r = e.currentTarget.getBoundingClientRect()
                    const x = (e.clientX - r.left) / r.width - 0.5
                    const y = (e.clientY - r.top) / r.height - 0.5
                    tiltRef.current.style.transform = `rotateY(${(x * 12).toFixed(1)}deg) rotateX(${(-y * 8).toFixed(1)}deg)`
                  }}
                  onMouseLeave={() => {
                    if (tiltRef.current) tiltRef.current.style.transform = "rotateY(0deg) rotateX(0deg)"
                  }}
                >
                  <div ref={tiltRef} className="anatomy-stack">
                    <svg viewBox="0 0 640 380" className="anatomy-svg" aria-label="Parts of a Shoe animated vector diagram">
                      <defs>
                        <radialGradient id="shoeFloorGlow" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="#E5A93B" stopOpacity="0.22" />
                          <stop offset="55%" stopColor="#8C2332" stopOpacity="0.12" />
                          <stop offset="100%" stopColor="#0B090A" stopOpacity="0" />
                        </radialGradient>
                        <linearGradient id="outsoleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" stopColor="#2b3445" />
                          <stop offset="100%" stopColor="#1d2430" />
                        </linearGradient>
                        <linearGradient id="midsoleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" stopColor="#ece6d8" />
                          <stop offset="100%" stopColor="#cfc6b4" />
                        </linearGradient>
                        <linearGradient id="upperGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#7a1936" />
                          <stop offset="100%" stopColor="#531024" />
                        </linearGradient>
                        <linearGradient id="upperOverlayGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" stopColor="#8e2141" />
                          <stop offset="100%" stopColor="#4c0e20" />
                        </linearGradient>
                        <linearGradient id="goldStripeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#f4b243" />
                          <stop offset="100%" stopColor="#d98924" />
                        </linearGradient>
                        <linearGradient id="tongueGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" stopColor="#5c1328" />
                          <stop offset="100%" stopColor="#2b0c16" />
                        </linearGradient>
                      </defs>

                      {/* Stage floor glow & concentric perspective rings */}
                      <ellipse cx="320" cy="316" rx="235" ry="26" fill="url(#shoeFloorGlow)" />
                      <ellipse cx="320" cy="316" rx="210" ry="19" fill="none" stroke="rgba(229,169,59,0.22)" strokeWidth="1" />
                      <ellipse cx="320" cy="316" rx="150" ry="12" fill="none" stroke="rgba(229,169,59,0.14)" strokeWidth="0.9" />

                      {/* Layer 1: Outsole */}
                      <g
                        className={`anatomy-svg-layer anatomy-svg-outsole${stepIdx === 0 ? " is-active" : ""}`}
                        style={{ transform: `translateY(${(inv * 52).toFixed(1)}px)` }}
                      >
                        <path
                          d="M112 276 C195 288, 435 289, 526 271 C538 269, 542 282, 530 289 C460 307, 185 308, 108 292 C98 289, 101 275, 112 276 Z"
                          fill="url(#outsoleGrad)"
                          stroke="#3b4559"
                          strokeWidth="1.4"
                        />
                        <path
                          d="M126 281 C215 291, 425 292, 514 277"
                          fill="none"
                          stroke="rgba(255,255,255,0.12)"
                          strokeWidth="1"
                        />
                        {/* Tread lugs */}
                        {[134, 168, 204, 242, 282, 324, 366, 408, 448, 486].map((lx) => (
                          <rect key={lx} x={lx} y="294" width="18" height="5" rx="2" fill="#151a24" stroke="#30394b" strokeWidth="0.7" />
                        ))}
                      </g>

                      {/* Layer 2: Midsole */}
                      <g
                        className={`anatomy-svg-layer anatomy-svg-midsole${stepIdx === 1 ? " is-active" : ""}`}
                        style={{ transform: `translateY(${(inv * 22).toFixed(1)}px)` }}
                      >
                        <path
                          d="M106 244 C190 253, 440 254, 530 236 C542 234, 546 262, 528 272 C438 290, 195 289, 112 277 C99 275, 96 245, 106 244 Z"
                          fill="url(#midsoleGrad)"
                          stroke="#b8ae9c"
                          strokeWidth="1.3"
                        />
                        <path
                          d="M122 256 C210 264, 425 264, 520 248"
                          fill="none"
                          stroke="rgba(90,78,60,0.28)"
                          strokeWidth="1.4"
                        />
                        <path
                          d="M128 267 C210 274, 420 275, 514 261"
                          fill="none"
                          stroke="rgba(255,255,255,0.65)"
                          strokeWidth="1.1"
                        />
                      </g>

                      {/* Layer 3: Upper */}
                      <g
                        className={`anatomy-svg-layer anatomy-svg-upper${stepIdx === 2 ? " is-active" : ""}`}
                        style={{ transform: `translateY(${(inv * -18).toFixed(1)}px)` }}
                      >
                        {/* Main burgundy body */}
                        <path
                          d="M110 245 C102 204, 110 144, 144 116 C168 134, 212 140, 258 112 C292 132, 344 162, 420 176 C482 188, 522 206, 532 237 C440 255, 190 254, 110 245 Z"
                          fill="url(#upperGrad)"
                          stroke="#390917"
                          strokeWidth="1.5"
                        />
                        {/* Heel counter overlay */}
                        <path
                          d="M110 244 C104 206, 112 162, 136 142 C158 164, 168 202, 170 247 Z"
                          fill="url(#upperOverlayGrad)"
                          stroke="#3a0a18"
                          strokeWidth="1.1"
                        />
                        {/* Curved toe mudguard */}
                        <path
                          d="M412 248 C416 218, 434 198, 466 196 C502 195, 526 212, 532 237 C494 245, 452 248, 412 248 Z"
                          fill="url(#upperOverlayGrad)"
                          stroke="#3a0a18"
                          strokeWidth="1.1"
                        />
                        {/* Dashed stitching lines */}
                        <path
                          d="M138 148 C158 168, 164 204, 166 244"
                          fill="none"
                          stroke="rgba(244,178,67,0.65)"
                          strokeWidth="1.2"
                          strokeDasharray="2.5 2.5"
                        />
                        <path
                          d="M416 244 C420 220, 436 202, 468 200"
                          fill="none"
                          stroke="rgba(244,178,67,0.6)"
                          strokeWidth="1.2"
                          strokeDasharray="2.5 2.5"
                        />
                        {/* Perforated toe box */}
                        {[
                          [448, 224], [462, 220], [476, 222], [490, 226],
                          [456, 232], [470, 230], [484, 233],
                        ].map(([cx, cy]) => (
                          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2" fill="#2b0812" opacity="0.8" />
                        ))}
                        {/* Sweeping warm-gold side stripe */}
                        <path
                          d="M188 214 C258 218, 338 198, 416 172 C384 198, 304 231, 190 231 C178 231, 176 214, 188 214 Z"
                          fill="url(#goldStripeGrad)"
                          stroke="#9e6215"
                          strokeWidth="0.9"
                        />
                        <path
                          d="M196 220 C260 223, 332 206, 396 184"
                          fill="none"
                          stroke="rgba(255,243,214,0.65)"
                          strokeWidth="1.1"
                        />
                        {/* Eyelet row */}
                        {[
                          [266, 128], [288, 140], [310, 152], [332, 163],
                        ].map(([cx, cy]) => (
                          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.2" fill="#18181f" stroke="#d98924" strokeWidth="1.2" />
                        ))}
                      </g>

                      {/* Layer 4: Tongue & Laces */}
                      <g
                        className={`anatomy-svg-layer anatomy-svg-laces${stepIdx === 3 ? " is-active" : ""}`}
                        style={{ transform: `translateY(${(inv * -54).toFixed(1)}px)` }}
                      >
                        <path
                          d="M236 122 C252 88, 282 76, 304 92 C314 102, 306 130, 286 146 Z"
                          fill="url(#tongueGrad)"
                          stroke="#d98924"
                          strokeWidth="1.6"
                        />
                        <path
                          d="M248 118 C260 96, 280 88, 294 98"
                          fill="none"
                          stroke="#f4b243"
                          strokeWidth="1.1"
                          strokeDasharray="2.5 2.5"
                        />
                        {/* Crisscross cream shoelaces */}
                        <g strokeLinecap="round">
                          {[
                            [266, 126, 298, 140],
                            [288, 138, 320, 152],
                            [310, 150, 342, 163],
                            [332, 161, 362, 173],
                          ].map(([x1, y1, x2, y2]) => (
                            <g key={`${x1}-${y1}`}>
                              <line x1={x1} y1={y1 + 1.5} x2={x2} y2={y2 + 1.5} stroke="rgba(0,0,0,0.45)" strokeWidth="6.5" />
                              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f5f0e4" strokeWidth="5.2" />
                            </g>
                          ))}
                        </g>
                      </g>
                    </svg>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                  <button type="button" className="btn small primary" onClick={runAutoplay}>▶ Auto-Play Assembly</button>
                  <button type="button" className="btn small" onClick={() => { manualRef.current = true; setExploded(true); setAssemblyPct(0) }}>⤢ Explode View</button>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {[
                ["01 / 04", "Outsole", "The bottom layer that touches the ground and provides grip."],
                ["02 / 04", "Midsole", "The middle layer between the outsole and upper that adds cushioning."],
                ["03 / 04", "Upper", "The main body of the shoe that covers and supports the foot."],
                ["04 / 04", "Laces and Tongue", "Secures the shoe and helps adjust the fit."],
              ].map(([num, title, desc], idx) => (
                <article
                  key={num}
                  className={`card anatomy-card${stepIdx === idx ? " is-active" : ""}`}
                  onClick={() => {
                    manualRef.current = true
                    setExploded(false)
                    setAssemblyPct(idx === 3 ? 100 : Math.round((idx + 0.5) * 25))
                  }}
                >
                  <span className="badge">{num}</span>
                  <h3 style={{ marginTop: 10 }}>{title}</h3>
                  <p className="muted" style={{ marginTop: 6, marginBottom: 0, lineHeight: 1.55 }}>{desc}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. FEATURED DROPS */}
      <section id="featured-drops" style={{ padding: "64px 0", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
        <div className="store-container" style={{ padding: "0 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
            <div>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#e59a3c", letterSpacing: "0.2em", textTransform: "uppercase" }}>NEW ARRIVALS</span>
              <h2 className="display" style={{ margin: "4px 0 0" }}>FEATURED DROPS</h2>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <span className="muted" style={{ fontSize: 12 }}>Showing {filteredProducts.length} products</span>
              {(activeBrand !== "All" || activeGender !== "All" || search) && (
                <button type="button" className="btn small" onClick={() => { setActiveBrand("All"); setActiveGender("All"); setSearch("") }}>Clear Filter ×</button>
              )}
            </div>
          </div>

          <div className="product-grid">
            {filteredProducts.map((prod: any) => {
              const b = brands.find((br: any) => br.id === prod.brandId)
              return (
                <div key={prod.id} className="card product-card">
                  <Link to={`/shop/product/${prod.id}`} className="photo-box" style={{ display: "block" }}>
                    {prod.images?.[0] && <img src={cardThumb(prod.images[0])} alt={prod.name} className="product-photo" />}
                  </Link>
                  <div className="info">
                    <div className="muted" style={{ fontSize: 11, textTransform: "uppercase" }}>{b?.name || org.name || "JACOH STEP"} · {prod.gender}</div>
                    <Link to={`/shop/product/${prod.id}`} style={{ fontWeight: 700, display: "block", margin: "4px 0 8px" }}>{prod.name}</Link>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <strong style={{ color: "#e59a3c" }}>{money(productPrice(prod))}</strong>
                      <button type="button" className="btn small primary" onClick={() => handleQuickAdd(prod)}>+ Add</button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 7. 3-COLUMN FOOTER */}
      <footer style={{ background: "#08080a", padding: "48px 0 28px" }}>
        <div className="store-container" style={{ padding: "0 16px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 28, paddingBottom: 32, borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
          <div>
            <h4>Contact Us</h4>
            {org.address && <p className="muted" style={{ fontSize: 13 }}>{org.address}</p>}
            {org.phone && <p className="muted" style={{ fontSize: 13 }}>{org.phone}</p>}
            {org.email && <p style={{ fontSize: 13, color: "#e59a3c" }}>{org.email}</p>}
          </div>
          <div>
            <h4>Shop</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
              <Link to="/shop">All Shoes</Link>
              <Link to="/shop?gender=Male">Men</Link>
              <Link to="/shop?gender=Female">Women</Link>
              <Link to={user ? "/account" : "/login"}>{user ? "My Orders" : "Sign In"}</Link>
            </div>
          </div>
        </div>
        <div className="store-container" style={{ padding: "20px 16px 0", display: "flex", justifyContent: "space-between", fontSize: 12, color: "#71717a" }}>
          <strong>{org.businessName || org.name || "JACOH STEP"}</strong>
          <span>{new Date().getFullYear()} © {org.businessName || org.name || "JACOH STEP"}. ALL RIGHTS RESERVED.</span>
        </div>
      </footer>

      {/* 10. SPLIT-SCREEN SIGN IN MODAL */}
      {loginOpen && createPortal(
        <div
          style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.8)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, overflowY: "auto", fontFamily: "'Inter', sans-serif" }}
          onClick={() => setLoginOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ position: "relative", width: "100%", maxWidth: 860, maxHeight: "90vh", overflowY: "auto", borderRadius: 24, background: "#141418", border: "1px solid rgba(255,255,255,0.15)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", boxShadow: "0 25px 50px rgba(0,0,0,0.7)" }}
          >
            <button type="button" onClick={() => setLoginOpen(false)} aria-label="Close Sign In" style={{ position: "absolute", top: 14, right: 14, zIndex: 20, width: 32, height: 32, borderRadius: 999, background: "rgba(255,255,255,0.1)", border: 0, color: "#fff" }}>×</button>
            <div className="hide-mobile" style={{ position: "relative", padding: 32, display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 420 }}>
              <img src="https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=900&q=85" alt="JACOH STEP" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.4 }} />
              <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, #0b0b0d, rgba(11,11,13,0.7), rgba(77,16,39,0.4))" }} />
              <div style={{ position: "relative", zIndex: 10 }}><Logo /></div>
              <div style={{ position: "relative", zIndex: 10 }}>
                <p style={{ fontSize: 11, letterSpacing: "0.28em", textTransform: "uppercase", color: "#d1d5db", fontWeight: 600 }}>STEP INTO YOUR STYLE</p>
                <h3 className="display" style={{ fontSize: 36, lineHeight: 1, margin: "8px 0" }}>PREMIUM<br /><span style={{ color: "#962650" }}>FOOTWEAR</span><br />FOR EVERY JOURNEY.</h3>
                <p className="muted" style={{ fontSize: 12 }}>Quality footwear from top brands, designed for comfort, style, and your everyday adventures.</p>
              </div>
            </div>
            <div style={{ padding: 32, background: "#121216" }}>
              <button type="button" onClick={() => setLoginOpen(false)} className="text-link" style={{ fontSize: 12, marginBottom: 14 }}>← Back to shop</button>
              {authMode === "login" ? (
                <>
                  <div style={{ textAlign: "center", marginBottom: 20 }}>
                    <h3 className="display" style={{ fontSize: 28, margin: 0 }}>WELCOME BACK</h3>
                    <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>Log in to your {org.businessName || org.name || "JACOH STEP"} account.</p>
                  </div>
                  {loginErr && <div className="badge danger" style={{ width: "100%", justifyContent: "center", padding: 8, marginBottom: 12 }}>{loginErr}</div>}
                  <form
                    style={{ display: "flex", flexDirection: "column", gap: 14 }}
                    onSubmit={async (e) => {
                      e.preventDefault()
                      setLoginErr("")
                      setLoggingIn(true)
                      try {
                        await signIn(loginEmail, loginPass)
                        setLoginOpen(false)
                      } catch (err: any) {
                        setLoginErr(err?.message || "Incorrect email or password.")
                      } finally {
                        setLoggingIn(false)
                      }
                    }}
                  >
                    <label className="field"><span>Email address</span><input type="email" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="you@example.com" /></label>
                    <label className="field">
                  <span>Password</span>
                  <div style={{ position: "relative" }}>
                    <input type={loginShowPass ? "text" : "password"} required value={loginPass} onChange={(e) => setLoginPass(e.target.value)} placeholder="Enter your password" style={{ width: "100%", paddingRight: 44 }} />
                    <button type="button" onClick={() => setLoginShowPass((v) => !v)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: 0, color: "#9ca3af", fontSize: 12 }}>{loginShowPass ? "Hide" : "Show"}</button>
                  </div>
                </label>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" defaultChecked /> Remember me</label>
                      <Link to="/forgot-password" className="text-link">Forgot password?</Link>
                    </div>
                    <button type="submit" disabled={loggingIn} className="btn primary" style={{ width: "100%" }}>{loggingIn ? "Logging in..." : "Log In →"}</button>
                  </form>
                  <div style={{ marginTop: 18, textAlign: "center", fontSize: 12 }} className="muted">
                    <p>Don't have an account? <button type="button" onClick={() => { setLoginErr(""); setAuthMode("signup") }} className="text-link">Create account</button></p>
                    <button type="button" onClick={() => setLoginOpen(false)} className="muted" style={{ background: "none", border: 0, textDecoration: "underline" }}>Continue as guest</button>
                  </div>
                </>
              ) : (() => {
                const rules = [
                  ["At least 8 characters", suPass.length >= 8],
                  ["One uppercase letter", /[A-Z]/.test(suPass)],
                  ["One lowercase letter", /[a-z]/.test(suPass)],
                  ["One number", /[0-9]/.test(suPass)],
                  ["One special character (e.g. ! @ # $ %)", /[^A-Za-z0-9]/.test(suPass)],
                ]
                const allRulesMet = rules.every(([, ok]) => ok)
                const passwordsMatch = suPass.length > 0 && suPass === suConfirm
                const canSubmit = suFirst.trim() && suLast.trim() && suEmail.trim() && allRulesMet && passwordsMatch && suTerms && !loggingIn
                return pendingConfirmEmail ? (
                  <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 12, padding: "12px 0" }}>
                    <h3 className="display" style={{ fontSize: 26, margin: 0 }}>CHECK YOUR EMAIL TO CONFIRM YOUR ACCOUNT</h3>
                    <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                      We sent a confirmation link to <strong style={{ color: "#fff" }}>{pendingConfirmEmail}</strong>. Click the link in your email to activate your account.
                    </p>
                    {resendErr && <div className="badge danger" style={{ width: "100%", justifyContent: "center", padding: 8 }}>{resendErr}</div>}
                    {resendMsg && <div className="badge" style={{ width: "100%", justifyContent: "center", padding: 8, background: "#8FA05A", color: "#10120b" }}>{resendMsg}</div>}
                    <button
                      type="button"
                      className="btn primary"
                      disabled={resending}
                      onClick={async () => {
                        setResending(true)
                        setResendErr("")
                        setResendMsg("")
                        try {
                          const { resendSignupConfirmation } = await import("./services/db")
                          await resendSignupConfirmation(pendingConfirmEmail)
                          setResendMsg("Confirmation email resent.")
                        } catch (err: any) {
                          setResendErr(err?.message || "Could not resend confirmation email.")
                        } finally {
                          setResending(false)
                        }
                      }}
                    >
                      {resending ? "Sending..." : "Resend confirmation email"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingConfirmEmail("")
                        setResendMsg("")
                        setResendErr("")
                        setLoginErr("")
                        setAuthMode("login")
                      }}
                      className="text-link"
                      style={{ fontSize: 12 }}
                    >
                      Back to log in
                    </button>
                  </div>
                ) : (
                  <>
                    <div style={{ textAlign: "center", marginBottom: 16 }}>
                      <h3 className="display" style={{ fontSize: 28, margin: 0 }}>CREATE ACCOUNT</h3>
                      <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>Join {org.businessName || org.name || "JACOH STEP"} today.</p>
                    </div>
                    {loginErr && <div className="badge danger" style={{ width: "100%", justifyContent: "center", padding: 8, marginBottom: 10 }}>{loginErr}</div>}
                    <form
                      style={{ display: "flex", flexDirection: "column", gap: 10 }}
                      onSubmit={async (e) => {
                        e.preventDefault()
                        if (!canSubmit) return
                        setLoginErr("")
                        setLoggingIn(true)
                        try {
                          const { signup } = await import("./services/db")
                          const res: any = await signup("customer", { firstName: suFirst.trim(), lastName: suLast.trim(), email: suEmail.trim(), password: suPass })
                          if (res?.needsConfirmation) {
                            setPendingConfirmEmail(res.email || suEmail.trim())
                            setResendMsg("")
                            setResendErr("")
                            return
                          }
                          await signIn(suEmail.trim(), suPass)
                          setLoginOpen(false)
                        } catch (err: any) {
                          setLoginErr(err?.message || "Could not create account.")
                        } finally {
                          setLoggingIn(false)
                        }
                      }}
                    >
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        <label className="field"><span>First name</span><input required value={suFirst} onChange={(e) => setSuFirst(e.target.value)} placeholder="Juan" /></label>
                        <label className="field"><span>Last name</span><input required value={suLast} onChange={(e) => setSuLast(e.target.value)} placeholder="Dela Cruz" /></label>
                      </div>
                      <label className="field"><span>Email address</span><input type="email" required value={suEmail} onChange={(e) => setSuEmail(e.target.value)} placeholder="you@example.com" /></label>
                      <label className="field">
                        <span>Password</span>
                        <div style={{ position: "relative" }}>
                          <input type={suShowPass ? "text" : "password"} required value={suPass} onChange={(e) => setSuPass(e.target.value)} placeholder="Create a strong password" style={{ width: "100%", paddingRight: 40 }} />
                          <button type="button" onClick={() => setSuShowPass((v) => !v)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: 0, color: "#9ca3af", fontSize: 12 }}>{suShowPass ? "Hide" : "Show"}</button>
                        </div>
                      </label>
                      <div style={{ display: "grid", gap: 3, fontSize: 11 }}>
                        {rules.map(([label, ok]: any) => (
                          <div key={label} style={{ color: ok ? "#8FA05A" : "#9ca3af" }}>{ok ? "✓" : "○"} {label}</div>
                        ))}
                      </div>
                      <label className="field">
                        <span>Confirm password</span>
                        <div style={{ position: "relative" }}>
                          <input type={suShowConfirm ? "text" : "password"} required value={suConfirm} onChange={(e) => setSuConfirm(e.target.value)} placeholder="Re-enter password" style={{ width: "100%", paddingRight: 40 }} />
                          <button type="button" onClick={() => setSuShowConfirm((v) => !v)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: 0, color: "#9ca3af", fontSize: 12 }}>{suShowConfirm ? "Hide" : "Show"}</button>
                        </div>
                      </label>
                      {suConfirm.length > 0 && (
                        <div style={{ fontSize: 11, color: passwordsMatch ? "#8FA05A" : "#f87171" }}>
                          {passwordsMatch ? "✓ Passwords match" : "Passwords do not match"}
                        </div>
                      )}
                      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                        <input type="checkbox" checked={suTerms} onChange={(e) => setSuTerms(e.target.checked)} />
                        <span>I agree to the Terms and Privacy Policy</span>
                      </label>
                      <button type="submit" disabled={!canSubmit} className="btn primary" style={{ width: "100%" }}>{loggingIn ? "Creating..." : "Create account"}</button>
                    </form>
                    <div style={{ marginTop: 14, textAlign: "center", fontSize: 12 }} className="muted">
                      <p>Already have an account? <button type="button" onClick={() => { setLoginErr(""); setAuthMode("login") }} className="text-link">Log in</button></p>
                      <button type="button" onClick={() => setLoginOpen(false)} className="muted" style={{ background: "none", border: 0, textDecoration: "underline" }}>Continue as guest</button>
                    </div>
                  </>
                )
              })()}
            </div>
          </div>
        </div>,
        document.body,
      )}
      {/* SLIDE-OVER CART DRAWER */}
      {cartOpen && createPortal(
        <div
          onClick={() => setCartOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)", display: "flex", justifyContent: "flex-end", fontFamily: "'Inter', sans-serif" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 420, height: "100%", background: "#141418", borderLeft: "1px solid rgba(255,255,255,0.15)", display: "flex", flexDirection: "column", boxShadow: "-20px 0 50px rgba(0,0,0,0.6)" }}
          >
            <div style={{ padding: 20, borderBottom: "1px solid rgba(255,255,255,0.1)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="display" style={{ margin: 0, fontSize: 24 }}>YOUR BAG</h3>
              <button type="button" onClick={() => setCartOpen(false)} style={{ width: 32, height: 32, borderRadius: 999, background: "rgba(255,255,255,0.1)", border: 0, color: "#fff" }}>×</button>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
              {!(cart || []).length ? (
                <div className="muted" style={{ textAlign: "center", padding: "48px 12px", fontSize: 13 }}>
                  Your JACOH STEP bag is empty.
                </div>
              ) : (cart || []).map((c: any) => {
                const v = (data?.productVariants || []).find((x: any) => x.id === c.variantId)
                const prod = (data?.products || []).find((x: any) => x.id === v?.productId)
                const b = brands.find((br: any) => br.id === prod?.brandId)
                if (!v || !prod) return null
                return (
                  <div key={c.variantId} style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, background: "#0b0b0d", border: "1px solid rgba(255,255,255,0.1)" }}>
                    {prod.images?.[0] && <img src={prod.images[0]} alt={prod.name} style={{ width: 60, height: 60, borderRadius: 10, objectFit: "cover" }} />}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="muted" style={{ fontSize: 10, textTransform: "uppercase" }}>{b?.name || "JACOH STEP"} · EU {v.size}</div>
                      <div style={{ fontWeight: 700, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{prod.name}</div>
                      <div style={{ fontSize: 12, color: "#e59a3c", fontWeight: 600 }}>{money(productPrice(prod))}</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (cart || []).map((x: any) => x.variantId === c.variantId ? { ...x, qty: x.qty - 1 } : x).filter((x: any) => x.qty > 0)
                          app.setCartSaved(next)
                        }}
                        style={{ width: 26, height: 26, borderRadius: 6, background: "rgba(255,255,255,0.1)", border: 0, color: "#fff" }}
                      >−</button>
                      <span style={{ minWidth: 18, textAlign: "center", fontSize: 12, fontWeight: 700 }}>{c.qty}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (cart || []).map((x: any) => x.variantId === c.variantId ? { ...x, qty: x.qty + 1 } : x)
                          app.setCartSaved(next)
                        }}
                        style={{ width: 26, height: 26, borderRadius: 6, background: "rgba(255,255,255,0.1)", border: 0, color: "#fff" }}
                      >+</button>
                      <button
                        type="button"
                        onClick={() => app.setCartSaved((cart || []).filter((x: any) => x.variantId !== c.variantId))}
                        aria-label="Remove item"
                        style={{ marginLeft: 4, background: "none", border: 0, color: "#f87171", fontSize: 12 }}
                      >Remove</button>
                    </div>
                  </div>
                )
              })}
            </div>
            {(() => {
              const subtotal = (cart || []).reduce((sum: number, c: any) => {
                const v = (data?.productVariants || []).find((x: any) => x.id === c.variantId)
                const prod = (data?.products || []).find((x: any) => x.id === v?.productId)
                return sum + (prod ? productPrice(prod) * (c.qty || 1) : 0)
              }, 0)
              const discount = promo && subtotal >= promo.minSpend ? Math.min(promo.discountAmount, subtotal) : 0
              const total = Math.max(0, subtotal - discount)
              return (
                <div style={{ padding: 20, borderTop: "1px solid rgba(255,255,255,0.1)", background: "#101014" }}>
                  {discount > 0 && (
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#e59a3c", marginBottom: 8 }}>
                      <span>🏷️ {promo?.title || "Sale Discount"}</span>
                      <strong>-{money(discount)}</strong>
                    </div>
                  )}
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 16, marginBottom: 14 }}>
                    <span>Total</span>
                    <span style={{ color: "#e59a3c" }}>{money(total)}</span>
                  </div>
                  <button
                    type="button"
                    className="btn primary"
                    style={{ width: "100%" }}
                    onClick={() => {
                      setCartOpen(false)
                      if (!user) app.openAuthPopup?.("login")
                      else navigate("/checkout")
                    }}
                  >
                    Proceed to Checkout →
                  </button>
                </div>
              )
            })()}
          </div>
        </div>,
        document.body,
      )}
      {/* CONFIGURABLE SALE FLOATING CARD */}
      {promo && !promoDismissed && (
        <div style={{ position: "fixed", bottom: 16, right: 16, zIndex: 50, width: 224, borderRadius: 16, background: "linear-gradient(135deg, #741b3c, #4d1027, #19070f)", border: "1px solid rgba(229,154,60,0.5)", padding: 14, boxShadow: "0 20px 40px rgba(0,0,0,0.6)" }}>
          <button type="button" onClick={() => setPromoDismissed(true)} aria-label="Close promo" style={{ position: "absolute", top: -10, right: -10, width: 24, height: 24, borderRadius: 999, background: "#141418", border: "1px solid rgba(255,255,255,0.2)", color: "#fff" }}>×</button>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#f5b864", letterSpacing: "0.08em" }}>🏷️ {promo.startDate} – {promo.endDate}</div>
          <div className="display" style={{ fontSize: 18, fontWeight: 700, color: "#fff", marginTop: 2 }}>{promo.title || "PROMO SALE"}</div>
          <div style={{ fontSize: 12, color: "#e5e7eb", marginTop: 4 }}>{money(promo.discountAmount)} OFF · Min. {money(promo.minSpend)}</div>
          <a href="#featured-drops" className="btn small" style={{ width: "100%", marginTop: 10, background: "#e59a3c", color: "#0b0b0d", border: 0 }}>Shop Now</a>
        </div>
      )}
    </div>
  )
}

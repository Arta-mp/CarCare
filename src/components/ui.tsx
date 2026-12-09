import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { ChevronLeft, X } from 'lucide-react'
import { fmtNum, fromJalali, jalali, JALALI_MONTHS, monthLength, parseNumber, toFa } from '../lib/format'
import { SHEET_EXIT_MS } from '../lib/sheets'
import { lockScroll } from '../lib/scrollLock'
import type { PartState } from '../lib/maintenance'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

const BOOT = performance.now()

/**
 * Entrance motion plays while the app is opening, not on every revisit:
 * these screens are seen many times a day and a repeated entrance reads as slow.
 */
export function isOpening(): boolean {
  return performance.now() - BOOT < 1500
}

/** Runs fn after the next paint, so a CSS transition starts from the current value */
function afterPaint(fn: () => void): () => void {
  const id = requestAnimationFrame(() => requestAnimationFrame(fn))
  // Background tabs don't run animation frames; never leave the value stale
  const t = setTimeout(fn, 120)
  return () => {
    cancelAnimationFrame(id)
    clearTimeout(t)
  }
}

/** False on the first frame while the app is opening, so mount transitions can play once */
export function useEntered(): boolean {
  const [on, setOn] = useState(() => !isOpening())
  useEffect(() => {
    if (on) return
    return afterPaint(() => setOn(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return on
}

const lastShown = new Map<string, number>()

/**
 * The value to draw for an animated readout. It moves from what was last shown under
 * the same key, so a new reading rolls the drums from the old one; revisits don't replay.
 */
function useRolling(key: string, value: number): number {
  const [shown, setShown] = useState(() => lastShown.get(key) ?? (isOpening() ? 0 : value))
  useEffect(() => {
    lastShown.set(key, value)
    if (shown === value) return
    return afterPaint(() => setShown(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, value])
  return shown
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={cx('block w-full rounded-2xl bg-surface text-start ring-1 ring-line', onClick && 'press active:bg-surface-2', className)}>
      {children}
    </Tag>
  )
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

export function Button({ variant = 'primary', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  const styles: Record<BtnVariant, string> = {
    primary: 'bg-accent text-accent-fg',
    secondary: 'bg-surface-2 text-fg ring-1 ring-line',
    ghost: 'bg-transparent text-accent-ink',
    danger: 'bg-danger/10 text-danger',
  }
  return (
    <button {...rest} className={cx('press inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] px-5 font-medium disabled:pointer-events-none disabled:opacity-40', styles[variant], className)}>
      {children}
    </button>
  )
}

export function PageHeader({ title, subtitle, back, action }: { title: string; subtitle?: string; back?: boolean; action?: ReactNode }) {
  return (
    <header className="pt-safe sticky top-0 z-20 bg-bg/90 px-4 pb-3 backdrop-blur-xl">
      <div className="flex min-h-11 items-center gap-2">
        {back && (
          <button aria-label="بازگشت" onClick={() => history.back()} className="press -ms-2 grid size-10 place-items-center rounded-full text-fg-2 active:bg-surface-2">
            <ChevronLeft className="size-6 rotate-180" strokeWidth={1.75} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold">{title}</h1>
          {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
    </header>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-8 flex min-h-6 items-center justify-between px-1">
      <h2 className="text-sm font-medium text-fg-2">{children}</h2>
      {action}
    </div>
  )
}

/** Sheets rendered by SheetHost read the global "leaving" flag through this */
export const SheetLeavingContext = createContext(false)

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const hostLeaving = useContext(SheetLeavingContext)
  const [mounted, setMounted] = useState(open)
  const [exiting, setExiting] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null)

  useEffect(() => {
    if (open) {
      setMounted(true)
      setExiting(false)
      return
    }
    if (!mounted) return
    setExiting(true)
    const t = setTimeout(() => {
      setMounted(false)
      setExiting(false)
    }, SHEET_EXIT_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!mounted) return
    return lockScroll()
  }, [mounted])

  if (!mounted) return null
  const leaving = exiting || hostLeaving

  // Drag the grabber down to dismiss, like a native iOS sheet
  const onPointerDown = (e: React.PointerEvent) => {
    // A second finger mid-drag would make the sheet jump to it
    if (drag.current) return
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    if (panel.current) panel.current.style.transition = 'none'
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !panel.current) return
    const dy = e.clientY - drag.current.y
    // Past the top edge the sheet resists instead of following the finger
    drag.current.dy = dy > 0 ? dy : -Math.sqrt(-dy) * 2
    panel.current.style.transform = `translateY(${drag.current.dy}px)`
    if (backdrop.current) backdrop.current.style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / panel.current.offsetHeight))
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    if (!d || !panel.current) return
    // A quick flick dismisses as surely as a long drag
    const velocity = d.dy / Math.max(1, performance.now() - d.t)
    if (d.dy > panel.current.offsetHeight * 0.3 || (d.dy > 16 && velocity > 0.11)) return onClose()
    panel.current.style.transition = 'transform 360ms var(--ease-drawer)'
    panel.current.style.transform = ''
    if (backdrop.current) {
      backdrop.current.style.transition = 'opacity 360ms var(--ease-drawer)'
      backdrop.current.style.opacity = ''
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div ref={backdrop} className={cx('absolute inset-0 bg-black/50', leaving ? 'animate-fade-out' : 'animate-fade')} onClick={onClose} />
      <div ref={panel} className={cx('relative flex max-h-[92dvh] flex-col rounded-t-[20px] bg-bg shadow-[0_-8px_32px_rgb(0_0_0/0.18)]', leaving ? 'animate-sheet-out' : 'animate-sheet')}>
        <div className="cursor-grab touch-none select-none" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-muted/40" />
          <div className="flex items-center justify-between px-5 pb-2 pt-3">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button aria-label="بستن" onPointerDown={(e) => e.stopPropagation()} onClick={onClose} className="press grid size-8 place-items-center rounded-full bg-surface-2 text-fg-2">
              <X className="size-4" strokeWidth={2} />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer && <div className="pb-safe border-t border-line bg-bg px-5 pt-3 [&>*]:mb-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-sm font-medium text-fg-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs leading-5 text-muted">{hint}</span>}
    </label>
  )
}

const inputCls = 'w-full min-h-12 rounded-[10px] bg-surface px-4 ring-1 ring-line outline-none transition-shadow duration-150 focus:ring-2 focus:ring-accent placeholder:text-muted/70'

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={cx(inputCls, 'py-3', props.className)} />
}

/** Number field that accepts Persian digits and shows thousands separators */
export function NumberInput({ value, onChange, placeholder, suffix, autoFocus, large, decimals }: { value: number | undefined; onChange: (v: number | undefined) => void; placeholder?: string; suffix?: string; autoFocus?: boolean; large?: boolean; decimals?: boolean }) {
  const [text, setText] = useState(value !== undefined ? (decimals ? toFa(value) : fmtNum(value)) : '')
  useEffect(() => {
    if (parseNumber(text) !== value) setText(value !== undefined ? (decimals ? toFa(value) : fmtNum(value)) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <div className="relative">
      <input
        inputMode={decimals ? 'decimal' : 'numeric'}
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          const n = parseNumber(e.target.value)
          // Decimal fields keep the raw text so "35." can still be typed
          if (decimals) setText(toFa(e.target.value.replace(/[^\d۰-۹٠-٩.٫]/g, '')))
          else setText(n !== undefined ? fmtNum(n) : e.target.value.replace(/[^\d۰-۹٠-٩,٬]/g, ''))
          onChange(n)
        }}
        className={cx(inputCls, 'tnum', large && 'min-h-16 text-center text-3xl font-medium', suffix && !large && 'pe-20')}
      />
      {suffix && <span className={cx('pointer-events-none absolute top-1/2 -translate-y-1/2 text-sm text-muted', large ? 'start-4' : 'end-4')}>{suffix}</span>}
    </div>
  )
}

/** Jalali date picker built from three native selects (best UX on iOS) */
export function DateInput({ value, onChange }: { value: number; onChange: (ts: number) => void }) {
  const { jy, jm, jd } = jalali(value)
  const nowY = jalali(Date.now()).jy
  const years = Array.from({ length: 30 }, (_, i) => nowY + 1 - i)
  const set = (y: number, m: number, d: number) => onChange(fromJalali(y, m, Math.min(d, monthLength(y, m)), 12))
  const sel = cx(inputCls, 'appearance-none px-3 text-center')
  return (
    <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
      <select aria-label="روز" className={sel} value={jd} onChange={(e) => set(jy, jm, +e.target.value)}>
        {Array.from({ length: monthLength(jy, jm) }, (_, i) => (
          <option key={i} value={i + 1}>{toFa(i + 1)}</option>
        ))}
      </select>
      <select aria-label="ماه" className={sel} value={jm} onChange={(e) => set(jy, +e.target.value, jd)}>
        {JALALI_MONTHS.map((m, i) => (
          <option key={m} value={i + 1}>{m}</option>
        ))}
      </select>
      <select aria-label="سال" className={sel} value={jy} onChange={(e) => set(+e.target.value, jm, jd)}>
        {years.map((y) => (
          <option key={y} value={y}>{toFa(y)}</option>
        ))}
      </select>
    </div>
  )
}

/** Options share one width, so the selection is a single surface that slides between them */
export function Segmented<T extends string | number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const index = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div className="relative flex rounded-xl bg-surface-2 p-1">
      <span
        aria-hidden
        className="absolute inset-y-1 start-1 rounded-lg bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-line transition-transform duration-[220ms] ease-[var(--ease-out)]"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${-index * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('relative min-h-10 flex-1 rounded-lg text-sm font-medium transition-colors duration-150', value === o.value ? 'text-fg' : 'text-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Filter chip. A category color, when given, shows as a small dot, never as the fill */
export function Chip({ active, onClick, children, color }: { active?: boolean; onClick?: () => void; children: ReactNode; color?: string }) {
  return (
    <button
      type="button"
      aria-pressed={!!active}
      onClick={onClick}
      className={cx('press hit inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors duration-150', active ? 'bg-fg text-bg' : 'bg-surface text-fg-2 ring-1 ring-line')}
    >
      {color && <span className="size-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  )
}

export const STATE_META: Record<PartState, { label: string; color: string; bg: string }> = {
  overdue: { label: 'عقب افتاده', color: 'var(--danger)', bg: 'color-mix(in srgb, var(--danger) 12%, transparent)' },
  soon: { label: 'نزدیک', color: 'var(--warn)', bg: 'color-mix(in srgb, var(--warn) 12%, transparent)' },
  ok: { label: 'خوب', color: 'var(--ok)', bg: 'color-mix(in srgb, var(--ok) 12%, transparent)' },
  unknown: { label: 'ثبت نشده', color: 'var(--muted)', bg: 'color-mix(in srgb, var(--muted) 12%, transparent)' },
  untracked: { label: 'بدون دوره', color: 'var(--muted)', bg: 'color-mix(in srgb, var(--muted) 10%, transparent)' },
}

/** Status as a dot and a word, in the state's color */
export function StateBadge({ state }: { state: PartState }) {
  const m = STATE_META[state]
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium" style={{ color: m.color }}>
      <span className="size-1.5 rounded-full" style={{ background: m.color }} />
      {m.label}
    </span>
  )
}

/** Fills from the start edge (the right, in Persian) when it first appears */
export function Progress({ value, state }: { value: number; state: PartState }) {
  const entered = useEntered()
  // No history means no reading: an empty track, not a 2% stub that looks like a glitch
  const known = state !== 'unknown' && state !== 'untracked'
  const pct = known ? Math.max(2, Math.min(100, value * 100)) : 0
  // Only the parts that need attention get their state color; the rest stay neutral
  const color = state === 'overdue' || state === 'soon' ? STATE_META[state].color : 'var(--muted)'
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full origin-right rounded-full transition-transform duration-700 ease-[var(--ease-out)]" style={{ transform: `scaleX(${entered ? pct / 100 : 0})`, background: color }} />
    </div>
  )
}

/**
 * Health dial: a half gauge with tick marks and a needle, like the cluster it lives next to.
 * The needle sweeps up from zero when the screen opens.
 */
export function Gauge({ value, color, children }: { value: number; color: string; children?: ReactNode }) {
  const shown = useRolling('gauge', Math.max(0, Math.min(1, value)))
  const W = 124
  const cx0 = W / 2
  const cy0 = 58
  const r = 50
  const arc = (from: number, to: number) => {
    // 0 = left end, 1 = right end of the half circle
    const p = (t: number) => [cx0 - r * Math.cos(Math.PI * t), cy0 - r * Math.sin(Math.PI * t)]
    const [x1, y1] = p(from)
    const [x2, y2] = p(to)
    return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`
  }
  const len = Math.PI * r
  return (
    <div className="relative" style={{ width: W }}>
      <svg width={W} height={64} viewBox={`0 0 ${W} 64`} aria-hidden className="block">
        <path d={arc(0, 1)} stroke="var(--g-track, var(--surface-3))" strokeWidth={6} fill="none" strokeLinecap="round" />
        <path d={arc(0, 1)} stroke={color} strokeWidth={6} fill="none" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - shown)} style={{ transition: 'stroke-dashoffset 900ms var(--ease-out)' }} />
        {Array.from({ length: 11 }, (_, i) => {
          const a = Math.PI * (i / 10)
          const r1 = r - 11
          const r2 = r - (i % 5 === 0 ? 18 : 14)
          return <line key={i} x1={cx0 - r1 * Math.cos(a)} y1={cy0 - r1 * Math.sin(a)} x2={cx0 - r2 * Math.cos(a)} y2={cy0 - r2 * Math.sin(a)} stroke="var(--g-tick, var(--muted))" strokeOpacity={i % 5 === 0 ? 0.7 : 0.35} strokeWidth={1.5} strokeLinecap="round" />
        })}
        <g style={{ transform: `rotate(${shown * 180}deg)`, transformOrigin: `${cx0}px ${cy0}px`, transition: 'transform 900ms var(--ease-out)' }}>
          <line x1={cx0} y1={cy0} x2={cx0 - (r - 20)} y2={cy0} stroke="var(--g-ink, var(--fg))" strokeWidth={2.5} strokeLinecap="round" />
        </g>
        <circle cx={cx0} cy={cy0} r={5} fill="var(--g-ink, var(--fg))" />
        <circle cx={cx0} cy={cy0} r={2} fill="var(--g-hub, var(--surface))" />
      </svg>
      <div className="mt-1 text-center">{children}</div>
    </div>
  )
}

/**
 * Signature: the odometer as mechanical drum digits.
 * Each drum rolls to its digit; leading zeros stay dim, like a real counter.
 */
export function Odometer({ value, digits = 6, className }: { value: number | undefined; digits?: number; className?: string }) {
  const rolled = useRolling('odometer', value ?? 0)
  const raw = value === undefined ? '' : String(Math.max(0, Math.round(value)))
  const from = String(Math.max(0, Math.round(rolled))).padStart(raw.length, '0').slice(-raw.length)
  const text = raw.padStart(Math.max(digits, raw.length), '0')
  const firstReal = value === undefined ? text.length : text.length - raw.length
  return (
    <span className={cx('odo', className)} role="img" aria-label={value === undefined ? 'ثبت نشده' : `${fmtNum(value)} کیلومتر`}>
      {text.split('').map((_, i) => (
        <span key={i} className="odo-cell" style={{ opacity: i < firstReal ? 0.4 : 1 }}>
          {value === undefined ? (
            <span>–</span>
          ) : (
            <span className="odo-strip" style={{ transform: `translateY(${-Number(i < firstReal ? 0 : from[i - firstReal]) * 1.45}em)`, transitionDelay: `${(text.length - 1 - i) * 40}ms` }}>
              {Array.from({ length: 10 }, (_, n) => (
                <span key={n}>{toFa(n)}</span>
              ))}
            </span>
          )}
        </span>
      ))}
    </span>
  )
}

export function ListRow({ icon, title, subtitle, trailing, onClick, danger }: { icon?: ReactNode; title: ReactNode; subtitle?: ReactNode; trailing?: ReactNode; onClick?: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} disabled={!onClick} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-start transition-colors duration-150 active:bg-surface-2 disabled:active:bg-transparent">
      {icon && <span className="shrink-0">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate font-medium', danger && 'text-danger')}>{title}</span>
        {subtitle && <span className="block truncate text-sm text-muted">{subtitle}</span>}
      </span>
      {trailing}
      {onClick && <ChevronLeft className="size-4 shrink-0 text-muted/70" strokeWidth={1.75} />}
    </button>
  )
}

/** Neutral icon tile. Icons take the text color; they never get their own hue */
export function IconBox({ children }: { children: ReactNode; color?: string }) {
  return <span className="grid size-9 place-items-center rounded-[10px] bg-surface-2 text-fg-2 [&>svg]:size-[18px] [&>svg]:stroke-[1.75]">{children}</span>
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-12 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-surface-2 text-muted">{icon}</div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {text && <p className="mt-1 text-sm leading-6 text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

let toastSetter: ((t: string | null) => void) | null = null

export function toast(msg: string) {
  toastSetter?.(msg)
}

export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    toastSetter = (m) => {
      setMsg(m)
      setShown(m)
      setLeaving(false)
    }
    return () => {
      toastSetter = null
    }
  }, [])
  useEffect(() => {
    if (!msg) return
    const t1 = setTimeout(() => setLeaving(true), 2600)
    const t2 = setTimeout(() => {
      setMsg(null)
      setShown(null)
    }, 2800)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [msg])
  if (!shown) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-4" style={{ paddingTop: 'max(env(safe-area-inset-top), 12px)' }} role="status" aria-live="polite">
      <div key={shown} className={cx('rounded-xl bg-fg px-4 py-3 text-sm font-medium text-bg shadow-[0_8px_24px_rgb(0_0_0/0.16)]', leaving ? 'animate-pop-out' : 'animate-pop')}>{shown}</div>
    </div>
  )
}

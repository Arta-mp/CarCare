import { useMemo, useState } from 'react'
import { AlertTriangle, BookOpen, CalendarClock, CalendarDays, CarFront, Check, ChevronDown, ChevronLeft, ClipboardList, Droplet, Droplets, FileBadge, FileDown, Fuel, Gauge as Gauge2, Lightbulb, Route, Share, ShieldCheck, Smartphone, TrendingUp, Wrench } from 'lucide-react'
import { currentDocuments, docName, docUrgency } from '../lib/documents'
import { fuelStats } from '../lib/fuel'
import { activeWarranties, learnedIntervals, oilConsumption } from '../lib/insights'
import { SEASONAL_TIPS } from '../data/extras'
import { updateSettings } from '../lib/db'
import type { ActiveCar } from '../lib/store'
import { allStatuses, dailyKm, estimateKmNow, healthScore, latestKm, type PartStatus } from '../lib/maintenance'
import { checkDue } from '../lib/schedule'
import { openSheet } from '../lib/sheets'
import { navigate } from '../lib/router'
import { addMonths, fmtDate, fmtKm, fmtNum, fmtRelDays, fromJalali, jalali, toFa } from '../lib/format'
import { isIOS, isStandalone } from '../lib/push'
import { SYMPTOM_CATEGORIES } from '../data/catalog'
import { Button, Card, Gauge, isOpening, Odometer, Progress, SectionTitle, STATE_META, StateBadge } from '../components/ui'

export function HomeScreen({ data, onSwitchCar }: { data: ActiveCar; onSwitchCar: () => void }) {
  const [stagger] = useState(isOpening)
  const statuses = useMemo(() => allStatuses(data), [data])
  const latest = latestKm(data.readings, data.services)
  const estimate = estimateKmNow(data)
  const perDay = dailyKm(data.readings, data.services, data.settings, data.now)
  const score = healthScore(statuses)
  const overdue = statuses.filter((s) => s.state === 'overdue')
  const soon = statuses.filter((s) => s.state === 'soon')
  const unknown = statuses.filter((s) => s.state === 'unknown')
  const openSymptoms = data.symptoms.filter((s) => s.status === 'open').sort((a, b) => b.severity - a.severity || b.date - a.date)
  const check = checkDue(data.checks, data.settings, data.now)
  const staleDays = latest ? Math.floor((data.now - latest.date) / 86_400_000) : Infinity
  const scoreColor = score >= 80 ? 'var(--ok)' : score >= 50 ? 'var(--warn)' : 'var(--danger)'
  const showInstall = isIOS() && !isStandalone()
  const expiring = currentDocuments(data.documents).filter((d) => d.expiresAt - data.now < 30 * 86_400_000)
  const fuel = fuelStats(data.fuel, data.now)
  const oil = oilConsumption(data, data.oil)
  const learned = learnedIntervals(data)
  const warranties = activeWarranties(data).filter((w) => w.expiresAt - data.now < 30 * 86_400_000)

  return (
    <div className="pb-tabbar">
      <header className="pt-safe px-4">
        <button onClick={onSwitchCar} className="press -ms-1 flex items-center gap-3 rounded-xl px-1 py-2 text-start active:bg-surface-2">
          <span className="grid size-10 place-items-center rounded-[10px] bg-surface ring-1 ring-line text-fg-2">
            <CarFront className="size-5" strokeWidth={1.75} />
          </span>
          <span>
            <span className="flex items-center gap-1 text-lg font-semibold leading-6">
              {data.car.name}
              <ChevronDown className="size-4 text-muted" />
            </span>
            <span className="block text-xs leading-5 text-muted">{data.model.name}{data.car.year ? ` · ${toFa(data.car.year)}` : ''}</span>
          </span>
        </button>
      </header>

      <div className={stagger ? 'stagger px-4' : 'px-4'}>
        {showInstall && (
          <Card className="mt-3 p-4">
            <p className="flex items-center gap-2 font-medium"><Smartphone className="size-[18px] text-fg-2" strokeWidth={1.75} />برنامه را نصب کن</p>
            <p className="mt-1 text-sm leading-6 text-fg-2">
              برای کار آفلاین و دریافت اعلان، در Safari دکمه‌ی <Share className="inline size-4" /> را بزن و <bdi>Add to Home Screen</bdi> را انتخاب کن.
            </p>
          </Card>
        )}

        {/* Hero: the instrument cluster. Odometer drums and the health needle */}
        <Card className="mt-3 overflow-hidden p-1">
          <div className="cluster flex items-end justify-between gap-3 rounded-xl px-4 pb-3 pt-4">
            <div className="min-w-0">
              <p className="text-xs leading-5 text-[var(--g-tick)]">کیلومتر فعلی</p>
              <Odometer value={latest?.km} className="mt-2 text-[clamp(18px,5.8vw,24px)] font-medium" />
            </div>
            <Gauge value={score / 100} color={scoreColor}>
              <p className="tnum text-xl font-semibold leading-6 text-[var(--g-ink)]">{toFa(score)}</p>
              <p className="text-[11px] leading-4 text-[var(--g-tick)]">سلامت</p>
            </Gauge>
          </div>
          <div className="px-3 pb-3 pt-3">
            <p className="text-sm leading-6 text-fg-2">
              {latest ? (
                <>
                  ثبت {fmtRelDays(latest.date)}
                  {staleDays >= 3 && <> · تخمین امروز <span className="tnum">~{fmtNum(estimate)}</span></>}
                </>
              ) : (
                'هنوز کیلومتری ثبت نشده'
              )}
              <span className="text-muted"> · روزانه <span className="tnum">~{fmtNum(perDay)}</span> کیلومتر</span>
            </p>
            {staleDays >= data.settings.odometerPromptDays && latest && (
              <p className="mt-1 text-sm font-medium text-warn">{toFa(staleDays)} روز است کیلومتر ثبت نکرده‌ای</p>
            )}
            <Button className="mt-3 w-full" onClick={() => openSheet({ type: 'odometer' })}>
              <Gauge2 className="size-[18px]" strokeWidth={1.75} /> ثبت کیلومتر جدید
            </Button>
          </div>
        </Card>

        {/* Counts */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat count={overdue.length} label="عقب افتاده" color="var(--danger)" onClick={() => navigate('parts/attention')} />
          <Stat count={soon.length} label="نزدیک موعد" color="var(--warn)" onClick={() => navigate('parts/attention')} />
          <Stat count={openSymptoms.length} label="مشکل باز" color="var(--fg)" onClick={() => navigate('symptoms')} />
        </div>

        {/* Quick tools */}
        <div className="mt-3 grid grid-cols-4 gap-2">
          <Tool icon={<Fuel />} label={fuel.avg ? `${toFa(fuel.avg.toFixed(1))} لیتر` : 'سوخت'} onClick={() => navigate('fuel')} />
          <Tool icon={<FileBadge />} label="مدارک" onClick={() => navigate('documents')} dot={expiring.length > 0} />
          <Tool icon={<ClipboardList />} label="تعمیرگاه" onClick={() => navigate('visit')} />
          <Tool icon={<TrendingUp />} label="پیش‌بینی" onClick={() => navigate('forecast')} />
          <Tool icon={<CalendarDays />} label="خلاصه ماه" onClick={() => navigate('summary')} />
          <Tool icon={<Route />} label="سفر" onClick={() => navigate('trip')} />
          <Tool icon={<BookOpen />} label="راهنما" onClick={() => navigate('guide')} />
          <Tool icon={<FileDown />} label="گزارش" onClick={() => navigate('report')} />
        </div>

        <SeasonalCard data={data} />

        {oil.level === 'high' && (
          <Notice tone="danger" icon={<Droplet />} title="روغن‌سوزی زیاد" text={`${toFa(oil.perThousand!.toFixed(2))} لیتر در هر ۱۰۰۰ کیلومتر؛ بررسی موتور پیشنهاد می‌شود`} onClick={() => navigate('part/engine-oil')} />
        )}

        {warranties.map((w) => (
          <Notice key={w.record.id} icon={<ShieldCheck />} title={`گارانتی ${w.part?.name ?? ''} رو به پایان`} text={`تا ${fmtDate(w.expiresAt)}؛ اگر ایرادی دارد الان پیگیری کن`} onClick={() => navigate(`part/${w.record.partId}`)} />
        ))}

        {learned.length > 0 && (
          <Notice icon={<Lightbulb />} title={`${toFa(learned.length)} پیشنهاد از سابقه‌ی ماشینت`} text={`${learned.map((l) => l.part.name).join('، ')}؛ عمر واقعی با دوره فرق دارد`} onClick={() => navigate(`part/${learned[0].part.id}`)} />
        )}

        {expiring.map((d) => {
          const u = docUrgency(d, data.now)
          return <Notice key={d.id} icon={<FileBadge />} title={docName(d)} text={<span style={{ color: u.color }}>{u.label}</span>} onClick={() => navigate('documents')} />
        })}

        {check.due && (
          <Notice
            icon={<Droplets />}
            title="وقت چک دوره‌ای"
            text={`آب رادیاتور، روغن، شیشه‌شور، باد لاستیک${check.last ? ` · آخرین: ${fmtRelDays(check.last)}` : ''}`}
            onClick={() => openSheet({ type: 'check' })}
            trailing={<span className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg">چک کن</span>}
          />
        )}

        {(overdue.length > 0 || soon.length > 0) && (
          <section>
            <SectionTitle action={<SeeAll onClick={() => navigate('parts')} />}>نیاز به توجه</SectionTitle>
            <Card className="divide-y divide-line overflow-hidden">
              {[...overdue, ...soon].slice(0, 6).map((s) => (
                <DueRow key={s.part.id} s={s} />
              ))}
            </Card>
          </section>
        )}

        {openSymptoms.length > 0 && (
          <section>
            <SectionTitle action={<SeeAll onClick={() => navigate('symptoms')} />}>مشکلات باز</SectionTitle>
            <Card className="divide-y divide-line overflow-hidden">
              {openSymptoms.slice(0, 3).map((s) => (
                <button key={s.id} onClick={() => navigate(`symptom/${s.id}`)} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start transition-colors duration-150 active:bg-surface-2">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: s.severity === 3 ? 'var(--danger)' : s.severity === 2 ? 'var(--warn)' : 'var(--muted)' }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.title}</span>
                    <span className="block text-xs leading-5 text-muted">{SYMPTOM_CATEGORIES[s.category]} · {fmtRelDays(s.date)}</span>
                  </span>
                  <ChevronLeft className="size-4 shrink-0 text-muted/70" strokeWidth={1.75} />
                </button>
              ))}
            </Card>
          </section>
        )}

        {unknown.length > 0 && (
          <div className="mt-8">
            <Notice icon={<AlertTriangle />} title={`${toFa(unknown.length)} قطعه بدون سابقه`} text="آخرین تعویض را ثبت کن تا برنامه بتواند یادآوری کند" onClick={() => navigate('parts/unknown')} />
          </div>
        )}

        {statuses.length > 0 && overdue.length + soon.length === 0 && unknown.length < statuses.length && (
          <div className="mt-8">
            <Notice tone="ok" icon={<Wrench />} title="همه چیز مرتب است" text={<NextUp statuses={statuses} />} />
          </div>
        )}
      </div>
    </div>
  )
}

function SeeAll({ onClick }: { onClick: () => void }) {
  return (
    <button className="press hit -me-2 rounded-lg px-2 py-1 text-sm font-medium text-accent-ink active:bg-surface-2" onClick={onClick}>
      همه
    </button>
  )
}

/** One-line card: a neutral icon tile, a title and a line of detail */
function Notice({ icon, title, text, onClick, trailing, tone }: { icon: React.ReactNode; title: string; text?: React.ReactNode; onClick?: () => void; trailing?: React.ReactNode; tone?: 'danger' | 'ok' }) {
  const tint = tone === 'danger' ? 'var(--danger)' : tone === 'ok' ? 'var(--ok)' : undefined
  return (
    <Card onClick={onClick} className="mt-3 flex items-center gap-3 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface-2 text-fg-2 [&>svg]:size-5 [&>svg]:stroke-[1.75]" style={tint ? { color: tint, background: `color-mix(in srgb, ${tint} 12%, transparent)` } : undefined}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {text && <span className="block text-sm leading-6 text-muted">{text}</span>}
      </span>
      {trailing}
    </Card>
  )
}

function NextUp({ statuses }: { statuses: PartStatus[] }) {
  const next = statuses.filter((s) => s.dueDate).sort((a, b) => a.dueDate! - b.dueDate!)[0]
  if (!next) return null
  return <>بعدی: {next.part.name}، حدود {fmtDate(next.dueDate!)}</>
}

/** Shows a seasonal checklist for a month after its date, until ticked off */
function SeasonalCard({ data }: { data: ActiveCar }) {
  const { jy } = jalali(data.now)
  const active = SEASONAL_TIPS.flatMap((t) => [jy, jy - 1].map((y) => ({ t, y, at: fromJalali(y, t.jm, t.jd) })))
    .find(({ t, y, at }) => at <= data.now && data.now < addMonths(at, 1) && !data.settings.seasonalDone.includes(`${y}-${t.id}`))
  if (!active) return null
  const { t, y } = active
  return (
    <Card className="mt-3 p-4">
      <p className="flex items-center gap-2 font-medium"><CalendarClock className="size-[18px] text-fg-2" strokeWidth={1.75} />{t.title}</p>
      <ul className="mt-2 space-y-1.5 text-sm leading-6 text-fg-2">
        {t.items.map((i) => (
          <li key={i} className="flex gap-2"><span className="mt-2.5 size-1 shrink-0 rounded-full bg-muted" />{i}</li>
        ))}
      </ul>
      <div className="mt-4 flex gap-2">
        <Button variant="secondary" className="min-h-10 flex-1 text-sm" onClick={() => updateSettings({ seasonalDone: [...data.settings.seasonalDone, `${y}-${t.id}`] })}><Check className="size-4" />انجام دادم</Button>
        <Button variant="secondary" className="min-h-10 flex-1 text-sm" onClick={() => openSheet({ type: 'check' })}>ثبت چک</Button>
      </div>
    </Card>
  )
}

function Tool({ icon, label, onClick, dot }: { icon: React.ReactNode; label: string; onClick: () => void; dot?: boolean }) {
  return (
    <button onClick={onClick} className="press relative flex flex-col items-center gap-2 rounded-2xl bg-surface px-1 pb-3 pt-3.5 ring-1 ring-line active:bg-surface-2">
      <span className="text-fg-2 [&>svg]:size-5 [&>svg]:stroke-[1.75]">{icon}</span>
      <span className="max-w-full truncate text-xs leading-4 text-fg-2">{label}</span>
      {dot && <span className="absolute end-2.5 top-2.5 size-2 rounded-full bg-danger" aria-label="نیاز به توجه" />}
    </button>
  )
}

function Stat({ count, label, color, onClick }: { count: number; label: string; color: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="press rounded-2xl bg-surface px-4 py-3 text-start ring-1 ring-line active:bg-surface-2">
      <p className="tnum text-2xl font-semibold leading-8" style={{ color: count ? color : 'var(--muted)' }}>{toFa(count)}</p>
      <p className="text-xs leading-5 text-muted">{label}</p>
    </button>
  )
}

export function DueRow({ s }: { s: PartStatus }) {
  const meta = STATE_META[s.state]
  let detail = ''
  if (s.kmLeft !== undefined) detail = s.kmLeft <= 0 ? `${fmtKm(-s.kmLeft)} گذشته` : `${fmtKm(s.kmLeft)} مانده`
  if (s.dueDate) detail += `${detail ? ' · ' : ''}${s.dueDateEstimated ? '~' : ''}${fmtRelDays(s.dueDate)}`
  return (
    <button onClick={() => navigate(`part/${s.part.id}`)} className="w-full px-4 py-3 text-start transition-colors duration-150 active:bg-surface-2">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-medium">{s.part.name}</span>
        <StateBadge state={s.state} />
      </div>
      <div className="mt-2.5"><Progress value={s.progress} state={s.state} /></div>
      <p className="tnum mt-1.5 text-xs leading-5" style={{ color: s.state === 'overdue' ? meta.color : 'var(--muted)' }}>{detail}</p>
    </button>
  )
}

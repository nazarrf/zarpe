'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Sparkles, CreditCard, LogOut, CheckCircle2, AlertCircle, Menu as MenuIcon, X } from 'lucide-react'
import { useStore } from '@/lib/store'
import { displayVin } from '@/lib/format'
import { deadlines } from '@/lib/deadlines'
import { flaggedProof } from '@/lib/proof'
import { rollup, pct } from '@/lib/money'
import { byClient, bySupplier } from '@/lib/payments'
import { Logo } from './AuthScreen'
import { Avatar, Menu, cx } from './ui'
import { UnitDrawer } from './UnitDrawer'
import { ShipmentDrawer } from './ShipmentDrawer'
import { VinsModal, CleanupModal, NewShipmentModal, AddToShipmentModal } from './Modals'
import { ImportModal } from './ImportModal'
import { ReadDocModal } from './ReadDocModal'
import { AskPanel } from './AskPanel'

// Each screen has a number key, like a terminal's function keys. Press 1 to 9 anywhere outside a text box.
const NAV = [
  { href: '/dashboard', label: 'Overview', key: '1' },
  { href: '/units', label: 'Units', key: '2' },
  { href: '/shipments', label: 'Shipments', key: '3' },
  { href: '/orders', label: 'Orders', key: '4' },
  { href: '/suppliers', label: 'Suppliers', key: '5' },
  { href: '/clients', label: 'Clients', key: '6' },
  { href: '/calculator', label: 'Quote', key: '7' },
  { href: '/activity', label: 'Log', key: '8' },
  { href: '/settings', label: 'Settings', key: '9' },
]

type Companies = { list: { id: string; name: string }[]; onSwitch: (id: string) => void; onCreate: () => void }

export function AppShell({ children, onSignOut, companies }: { children: ReactNode; onSignOut: () => void; companies?: Companies }) {
  const { org, me, data, modal, toasts, unitId, shipmentId } = useStore()
  const path = usePathname()
  const router = useRouter()
  const [navOpen, setNavOpen] = useState(false)
  const [askOpen, setAskOpen] = useState(false)
  useEffect(() => setNavOpen(false), [path])
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return
      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault()
        setAskOpen(true)
        return
      }
      const n = NAV.find((x) => x.key === e.key)
      if (n) router.push(n.href)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [router])

  const counts: Record<string, number | undefined> = {
    '/units': data?.units.length,
    '/shipments': data?.shipments.filter((s) => s.status !== 'arrived').length,
  }

  const links = (vertical: boolean) =>
    NAV.map((n) => {
      const active = path.startsWith(n.href)
      return (
        <Link
          key={n.href}
          href={n.href}
          aria-current={active ? 'page' : undefined}
          aria-keyshortcuts={n.key}
          className={cx(
            'group inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[12.5px] uppercase tracking-[0.06em]',
            vertical ? 'px-3 py-2.5 hover:bg-brand-50' : 'h-9 px-2',
            active ? 'bg-brand-600 font-semibold text-onbrand' : 'text-ink hover:bg-brand-50 hover:text-brand-700',
          )}
        >
          <span className={cx('text-[11px]', active ? 'text-onbrand/70' : 'text-brand-600')}>{n.key}</span>
          {n.label}
          {counts[n.href] !== undefined && <span className={cx('tabular-nums', !vertical && 'hidden 2xl:inline', active ? 'text-onbrand/70' : 'text-muted')}>{counts[n.href]}</span>}
        </Link>
      )
    })

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex h-12 max-w-[1440px] items-center gap-5 px-4 sm:px-6">
          <button onClick={() => setNavOpen((o) => !o)} className="-ml-1.5 rounded-md p-1.5 text-ink hover:bg-brand-50 xl:hidden" aria-label={navOpen ? 'Close menu' : 'Open menu'} aria-expanded={navOpen}>
            {navOpen ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
          <Link href="/dashboard" aria-label="Zarpe, overview">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-0.5 xl:flex">
            {links(false)}
          </nav>
          <div className="ml-auto hidden min-w-[200px] max-w-sm flex-1 md:block">
            <GlobalSearch />
          </div>
          <div className="flex-1 md:hidden" />
          <button
            onClick={() => setAskOpen(true)}
            aria-keyshortcuts="a"
            className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border border-brand-600 px-2.5 font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-brand-700 hover:bg-brand-600 hover:text-onbrand"
          >
            <Sparkles className="h-3.5 w-3.5" /> Ask AI
          </button>
          <Menu
            align="right"
            button={(open) => (
              <button onClick={open} className="rounded-full" aria-label="Account">
                <Avatar email={me.email} size={30} />
              </button>
            )}
          >
            {() => (
              <div className="w-64 p-1.5">
                <div className="px-2 pb-2 pt-1">
                  <div className="truncate text-sm font-bold text-ink">{org.name}</div>
                  <div className="truncate text-xs text-muted">{me.email}</div>
                </div>
                {companies && (
                  <div className="border-t border-line py-1">
                    <div className="px-2 pb-1 pt-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">Companies</div>
                    {companies.list.map((c) => (
                      <button key={c.id} onClick={() => companies.onSwitch(c.id)} className={cx('flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-brand-50', c.id === org.id ? 'text-brand-700' : 'text-ink')}>
                        <span className="w-3 font-mono">{c.id === org.id ? '›' : ''}</span>
                        <span className="truncate">{c.name}</span>
                      </button>
                    ))}
                    <button onClick={companies.onCreate} className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm text-muted hover:bg-brand-50 hover:text-ink">
                      <span className="w-3 font-mono">+</span> New company
                    </button>
                  </div>
                )}
                <Link href="/billing" className="flex w-full items-center gap-2 rounded-md border-t border-line px-2 py-2 text-sm text-ink hover:bg-brand-50">
                  <CreditCard className="h-4 w-4" /> Plan and billing
                </Link>
                <button onClick={onSignOut} className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-ink hover:bg-brand-50">
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            )}
          </Menu>
        </div>
        <Ticker />
        {navOpen && (
          <div className="border-t border-line bg-canvas px-4 pb-4 pt-3 xl:hidden">
            <div className="md:hidden">
              <GlobalSearch />
            </div>
            <nav aria-label="Main" className="mt-2 flex flex-col">
              {links(true)}
            </nav>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-5 pb-28 sm:px-6 lg:py-6">{children}</main>

      {unitId && <UnitDrawer key={unitId} unitId={unitId} />}
      {shipmentId && <ShipmentDrawer key={shipmentId} shipmentId={shipmentId} />}
      {askOpen && <AskPanel onClose={() => setAskOpen(false)} />}
      {modal?.type === 'readDoc' && <ReadDocModal />}
      {modal?.type === 'import' && <ImportModal />}
      {modal?.type === 'vins' && <VinsModal />}
      {modal?.type === 'cleanup' && <CleanupModal />}
      {modal?.type === 'newShipment' && <NewShipmentModal unitIds={modal.unitIds} onDone={modal.onDone} />}
      {modal?.type === 'addToShipment' && <AddToShipmentModal unitIds={modal.unitIds} onDone={modal.onDone} />}

      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-2" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto flex max-w-sm items-start gap-2 border border-line border-l-2 border-l-route bg-panel px-3.5 py-2.5 font-mono text-[13px] text-ink shadow-pop">
            {t.tone === 'ok' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Jump to any VIN (or last 6), BL number or client. Press "/" to focus. */
function GlobalSearch() {
  const { data, openUnit, openShipment, clients } = useStore()
  const router = useRouter()
  const [q, setQ] = useState('')
  const [focus, setFocus] = useState(false)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) && ref.current?.offsetParent) {
        e.preventDefault()
        ref.current.focus()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const results = useMemo(() => {
    const n = q.trim().toUpperCase()
    if (n.length < 2 || !data) return []
    const out: { key: string; label: ReactNode; sub: string; go: () => void }[] = []
    for (const u of data.units) {
      if (out.length >= 6) break
      if (u.vin.includes(n)) out.push({ key: u.id, label: <span className="font-vin">{displayVin(u)}</span>, sub: [u.client, u.status.replace('_', ' ')].filter(Boolean).join(', '), go: () => openUnit(u.id) })
    }
    for (const s of data.shipments)
      if (s.ref.toUpperCase().includes(n) && out.length < 9) out.push({ key: s.id, label: s.ref, sub: `Shipment for ${s.client ?? 'no client'}`, go: () => openShipment(s.id) })
    for (const c of clients)
      if (c.name.includes(n) && out.length < 12) out.push({ key: 'c' + c.name, label: c.name, sub: `Client with ${c.total} units`, go: () => router.push(`/units?client=${encodeURIComponent(c.name)}`) })
    return out
  }, [q, data, clients, openUnit, openShipment, router])

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-[7px] font-mono text-sm font-semibold text-route" aria-hidden="true">&gt;</span>
      <input
        ref={ref}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results[0]) {
            results[0].go()
            setQ('')
            ref.current?.blur()
          }
          if (e.key === 'Escape') ref.current?.blur()
        }}
        placeholder="VIN, BL OR CLIENT"
        aria-label="Find a VIN, BL or client"
        className="h-8 w-full border border-line bg-panel pl-8 pr-16 font-mono text-[13px] uppercase text-brand-700 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
      />
      <kbd className="pointer-events-none absolute right-2 top-[6px] hidden bg-brand-600 px-1.5 font-mono text-[10.5px] font-semibold text-onbrand md:block">{focus ? 'GO' : '/'}</kbd>
      {focus && results.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-80 overflow-y-auto rounded-lg border border-line bg-panel p-1 shadow-pop">
          {results.map((r) => (
            <button
              key={r.key}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                r.go()
                setQ('')
                ref.current?.blur()
              }}
              className="block w-full rounded-md px-2.5 py-1.5 text-left hover:bg-brand-50"
            >
              <div className="truncate text-[13px] font-semibold text-ink">{r.label}</div>
              <div className="truncate text-xs text-muted">{r.sub}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Live strip under the menu: the numbers an exporter watches all day, like a market ticker. */
function Ticker() {
  const { data } = useStore()
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    const t = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])
  const stats = useMemo(() => {
    if (!data) return null
    const by = (s: string) => data.units.filter((u) => u.status === s).length
    const papers = data.units.filter((u) => flaggedProof(u, data.docKinds?.[u.id]).length).length
    const dl = deadlines(data.shipments)
    const m = rollup(data.units)
    const owedSup = bySupplier(data.units).reduce((a, r) => a + r.balance, 0)
    const owedBy = [...byClient(data.units).values()].reduce((a, r) => a + r.due, 0)
    return [
      { k: 'UNITS', v: data.units.length },
      { k: 'AT PORT', v: by('at_port') },
      { k: 'AT SEA', v: by('shipped') },
      { k: 'DELIVERED', v: by('delivered') },
      { k: 'ON HOLD', v: by('on_hold'), tone: by('on_hold') ? 'bad' : undefined },
      { k: 'MISSING PAPERS', v: papers, tone: papers ? 'bad' : 'good' },
      { k: 'DEADLINES 7D', v: dl.length, tone: dl.some((d) => d.urgent) ? 'bad' : dl.length ? 'warn' : 'good' },
      ...(owedBy ? [{ k: 'CLIENTS OWE', v: `$${Math.round(owedBy / 1000).toLocaleString('en-US')}K` }] : []),
      ...(owedSup ? [{ k: 'OWED SUPPLIERS', v: `$${Math.round(owedSup / 1000).toLocaleString('en-US')}K` }] : []),
      ...(m.priced ? [{ k: 'MARGIN', v: `${pct(m.margin, m.sale)}%`, tone: m.margin >= 0 ? 'good' : 'bad' }] : []),
    ] as { k: string; v: number | string; tone?: 'good' | 'bad' | 'warn' }[]
  }, [data])
  if (!stats) return null
  const tz = (zone: string) => now?.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zone }) ?? '--:--'
  return (
    <div className="border-t border-line bg-panel">
      <div className="scroll-thin mx-auto flex h-7 max-w-[1440px] items-center gap-5 overflow-x-auto whitespace-nowrap px-4 font-mono text-[11.5px] sm:px-6">
        {stats.map((s) => (
          <span key={s.k} className="flex items-center gap-1.5">
            <span className="text-muted">{s.k}</span>
            <span className={cx('font-semibold tabular-nums', s.tone === 'bad' ? 'text-rose-500' : s.tone === 'good' ? 'text-emerald-500' : s.tone === 'warn' ? 'text-amber-500' : 'text-brand-700')}>
              {typeof s.v === 'number' ? s.v.toLocaleString('en-US') : s.v}
            </span>
          </span>
        ))}
        <span className="ml-auto flex items-center gap-4 pl-4 text-muted">
          <span>MIA <span className="text-ink">{tz('America/New_York')}</span></span>
          <span className="hidden sm:inline">SCL <span className="text-ink">{tz('America/Santiago')}</span></span>
          <span className="hidden sm:inline">LIM <span className="text-ink">{tz('America/Lima')}</span></span>
        </span>
      </div>
    </div>
  )
}

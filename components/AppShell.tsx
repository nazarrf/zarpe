'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { CreditCard, LogOut, Search, CheckCircle2, AlertCircle, Menu as MenuIcon, X } from 'lucide-react'
import { useStore } from '@/lib/store'
import { displayVin } from '@/lib/format'
import { Logo } from './AuthScreen'
import { Avatar, Menu, cx } from './ui'
import { UnitDrawer } from './UnitDrawer'
import { ShipmentDrawer } from './ShipmentDrawer'
import { VinsModal, CleanupModal, NewShipmentModal, AddToShipmentModal } from './Modals'
import { ImportModal } from './ImportModal'

const NAV = [
  { href: '/dashboard', label: 'Overview' },
  { href: '/units', label: 'Units' },
  { href: '/shipments', label: 'Shipments' },
  { href: '/clients', label: 'Clients' },
  { href: '/settings', label: 'Settings' },
]

export function AppShell({ children, onSignOut }: { children: ReactNode; onSignOut: () => void }) {
  const { org, me, data, modal, toasts, unitId, shipmentId } = useStore()
  const path = usePathname()
  const [navOpen, setNavOpen] = useState(false)
  useEffect(() => setNavOpen(false), [path])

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
          className={cx(
            'inline-flex items-center gap-1.5 text-[15px] text-ink',
            vertical ? 'rounded-md px-3 py-2.5 hover:bg-brand-50' : 'h-16 border-b-2 pt-0.5 hover:border-brand-200',
            active ? 'font-bold' : 'font-medium',
            !vertical && (active ? 'border-route' : 'border-transparent'),
            vertical && active && 'bg-brand-50',
          )}
        >
          {n.label}
          {counts[n.href] !== undefined && <span className="text-xs font-medium tabular-nums text-muted">{counts[n.href]}</span>}
        </Link>
      )
    })

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-4 sm:px-6 lg:px-8">
          <button onClick={() => setNavOpen((o) => !o)} className="-ml-1.5 rounded-md p-1.5 text-ink hover:bg-brand-50 lg:hidden" aria-label={navOpen ? 'Close menu' : 'Open menu'} aria-expanded={navOpen}>
            {navOpen ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
          <Link href="/dashboard" aria-label="Zarpe, overview">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-6 lg:flex">
            {links(false)}
          </nav>
          <div className="ml-auto hidden w-64 md:block xl:w-72">
            <GlobalSearch />
          </div>
          <div className="flex-1 md:hidden" />
          <Menu
            align="right"
            button={(open) => (
              <button onClick={open} className="rounded-full" aria-label="Account">
                <Avatar email={me.email} size={34} />
              </button>
            )}
          >
            {() => (
              <div className="w-64 p-1.5">
                <div className="px-2 pb-2 pt-1">
                  <div className="truncate text-sm font-bold text-ink">{org.name}</div>
                  <div className="truncate text-xs text-muted">{me.email}</div>
                </div>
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
        {navOpen && (
          <div className="border-t border-line bg-canvas px-4 pb-4 pt-3 lg:hidden">
            <div className="md:hidden">
              <GlobalSearch />
            </div>
            <nav aria-label="Main" className="mt-2 flex flex-col">
              {links(true)}
            </nav>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-[1280px] px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:py-8">{children}</main>

      {unitId && <UnitDrawer key={unitId} unitId={unitId} />}
      {shipmentId && <ShipmentDrawer key={shipmentId} shipmentId={shipmentId} />}
      {modal?.type === 'import' && <ImportModal />}
      {modal?.type === 'vins' && <VinsModal />}
      {modal?.type === 'cleanup' && <CleanupModal />}
      {modal?.type === 'newShipment' && <NewShipmentModal unitIds={modal.unitIds} onDone={modal.onDone} />}
      {modal?.type === 'addToShipment' && <AddToShipmentModal unitIds={modal.unitIds} onDone={modal.onDone} />}

      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-2" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto flex max-w-sm items-start gap-2 rounded-lg border border-line bg-panel px-3.5 py-2.5 text-sm text-ink shadow-pop">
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
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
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
        placeholder="Find a VIN, BL or client"
        aria-label="Find a VIN, BL or client"
        className="h-9 w-full rounded-full border border-line bg-panel pl-9 pr-8 text-sm placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      />
      <kbd className="pointer-events-none absolute right-3 top-2 hidden rounded border border-line px-1.5 text-[11px] text-muted md:block">/</kbd>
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

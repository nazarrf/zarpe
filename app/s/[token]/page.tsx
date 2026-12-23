'use client'

import { useEffect, useMemo, useState } from 'react'
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { es as esLocale } from 'date-fns/locale'
import { Anchor, Check, ChevronDown, Search, Ship } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { FLOW, KINDS, STATUSES, shipmentInfo, statusInfo, type Lang } from '@/lib/labels'
import type { ShipmentStatus, Status, UnitKind } from '@/lib/types'
import { StatusBadge, ShipmentBadge, cx } from '@/components/ui'

type PortalUnit = {
  vin: string
  kind: UnitKind
  description: string | null
  status: Status
  status_at: string
  port: string | null
  shipment: { ref: string; vessel: string | null; carrier: string | null; dest_port: string | null; etd: string | null; eta: string | null; status: ShipmentStatus } | null
  history: { status: Status; at: string }[] | null
}
type Portal = { org: string; client: string; units: PortalUnit[] }

const T = {
  es: {
    title: 'Estado de sus unidades', units: 'Unidades', onTheWay: 'En proceso', shipped: 'Embarcadas', delivered: 'Entregadas',
    shipments: 'Embarques', vessel: 'Buque', eta: 'Llegada estimada', etd: 'Salida', search: 'Buscar VIN o últimos 6', all: 'Todas',
    invalid: 'Este enlace no es válido o fue desactivado.', updated: 'Actualizado', noVin: 'Sin VIN', none: 'No hay unidades con este filtro.',
    footer: 'Página de seguimiento en vivo', unitsIn: 'unidades', to: 'a',
  },
  en: {
    title: 'Your units', units: 'Units', onTheWay: 'In progress', shipped: 'Shipped', delivered: 'Delivered',
    shipments: 'Shipments', vessel: 'Vessel', eta: 'ETA', etd: 'Departure', search: 'Search VIN or last 6', all: 'All',
    invalid: 'This link is not valid or was turned off.', updated: 'Updated', noVin: 'No VIN', none: 'No units match this filter.',
    footer: 'Live tracking page', unitsIn: 'units', to: 'to',
  },
}

export default function ClientPortal({ params }: { params: { token: string } }) {
  const [p, setP] = useState<Portal | null | 'invalid'>(null)
  const [lang, setLang] = useState<Lang>('es')
  const [filter, setFilter] = useState<Status | ''>('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const t = T[lang]
  const loc = lang === 'es' ? { locale: esLocale } : undefined
  const fmt = (d: string, f: string) => format(parseISO(d), f, loc)

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_DEMO === '1') {
      fetch('/demo-portal.json').then((r) => r.json()).then(setP)
      return
    }
    supabase()
      .rpc('client_portal', { p_token: params.token })
      .then(({ data }) => setP((data as Portal | null) ?? 'invalid'))
  }, [params.token])

  const sum = useMemo(() => {
    if (!p || p === 'invalid') return null
    const c: Record<string, number> = {}
    for (const u of p.units) c[u.status] = (c[u.status] ?? 0) + 1
    const ships = new Map<string, NonNullable<PortalUnit['shipment']> & { n: number }>()
    for (const u of p.units)
      if (u.shipment) {
        const s = ships.get(u.shipment.ref) ?? { ...u.shipment, n: 0 }
        s.n++
        ships.set(u.shipment.ref, s)
      }
    const last = p.units.reduce((m, u) => (u.status_at > m ? u.status_at : m), '')
    return { c, ships: [...ships.values()].sort((a, b) => (a.eta ?? '').localeCompare(b.eta ?? '')), last }
  }, [p])

  if (p === null) return <div className="flex min-h-screen items-center justify-center text-sm text-muted">…</div>
  if (p === 'invalid' || !sum)
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-sm rounded-2xl border border-line bg-panel p-6 text-center shadow-card">
          <p className="font-medium text-ink">{T.es.invalid}</p>
          <p className="mt-1 text-sm text-muted">{T.en.invalid}</p>
        </div>
      </main>
    )

  const n = q.trim().toUpperCase()
  const shown = p.units.filter((u) => (!filter || u.status === filter) && (!n || u.vin.includes(n)))
  const initials = p.org.split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase()
  const delivered = sum.c.delivered ?? 0
  const shippedN = sum.c.shipped ?? 0

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold tracking-wide text-onbrand">{initials}</span>
            <span className="truncate text-[15px] font-semibold text-ink">{p.org}</span>
          </div>
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
            {(['es', 'en'] as Lang[]).map((l) => (
              <button key={l} onClick={() => setLang(l)} className={cx('rounded-md px-2.5 py-1', lang === l ? 'bg-panel text-ink shadow-sm' : 'text-muted')}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <div>
          <p className="text-sm font-medium text-brand-700">{t.title}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{p.client}</h1>
          {sum.last && (
            <p className="mt-1 text-sm text-muted">
              {t.updated} {formatDistanceToNowStrict(parseISO(sum.last), { addSuffix: true, ...loc })}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label={t.units} value={p.units.length} />
          <Stat label={t.onTheWay} value={p.units.length - delivered - shippedN} />
          <Stat label={t.shipped} value={shippedN} />
          <Stat label={t.delivered} value={delivered} tone="emerald" />
        </div>

        {sum.ships.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-semibold text-ink">{t.shipments}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {sum.ships.map((s) => (
                <div key={s.ref} className="rounded-xl border border-line bg-panel p-4 shadow-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-ink"><Ship className="h-4 w-4 text-brand-600" />{s.ref}</div>
                      <div className="mt-0.5 text-xs text-muted">{s.n} {t.unitsIn}{s.dest_port ? ` · ${t.to} ${s.dest_port}` : ''}</div>
                    </div>
                    <ShipmentBadge status={s.status} lang={lang} />
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div><dt className="text-muted">{t.vessel}</dt><dd className="mt-0.5 truncate font-medium text-ink">{s.vessel ?? '—'}</dd></div>
                    <div><dt className="text-muted">{t.etd}</dt><dd className="mt-0.5 font-medium text-ink">{s.etd ? fmt(s.etd, 'd MMM') : '—'}</dd></div>
                    <div><dt className="text-muted">{t.eta}</dt><dd className="mt-0.5 font-medium text-ink">{s.eta ? fmt(s.eta, 'd MMM') : '—'}</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-xl border border-line bg-panel shadow-card">
          <div className="flex flex-col gap-2 border-b border-line p-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t.search}
                className="h-9 w-full rounded-lg border border-line bg-canvas pl-8 pr-3 text-sm text-ink placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto">
              <Chip active={!filter} onClick={() => setFilter('')}>{t.all} {p.units.length}</Chip>
              {STATUSES.filter((s) => sum.c[s.key]).map((s) => (
                <Chip key={s.key} active={filter === s.key} onClick={() => setFilter(filter === s.key ? '' : s.key)}>
                  {s[lang]} {sum.c[s.key]}
                </Chip>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">{t.none}</p>
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((u) => {
                const idx = FLOW.indexOf(u.status)
                const isOpen = open === u.vin
                const when: Partial<Record<Status, string>> = {}
                for (const h of u.history ?? []) when[h.status] = h.at
                return (
                  <li key={u.vin}>
                    <button onClick={() => setOpen(isOpen ? null : u.vin)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-vin text-[13px] font-semibold text-ink">{u.vin.startsWith('NOVIN-') ? t.noVin : u.vin}</div>
                        <div className="truncate text-xs text-muted">{[KINDS[u.kind][lang], u.description, u.shipment?.ref].filter(Boolean).join(' · ')}</div>
                        <div className="mt-2 flex max-w-xs gap-1">
                          {FLOW.map((s, i) => (
                            <span key={s} className={cx('h-1.5 flex-1 rounded-full', idx >= i ? 'bg-brand-600' : 'bg-slate-200', u.status === 'delivered' && 'bg-emerald-500')} />
                          ))}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <StatusBadge status={u.status} lang={lang} />
                        <span className="text-[11px] text-muted">{fmt(u.status_at, 'd MMM')}</span>
                      </div>
                      <ChevronDown className={cx('h-4 w-4 shrink-0 text-slate-400 transition-transform', isOpen && 'rotate-180')} />
                    </button>
                    {isOpen && (
                      <ol className="grid grid-cols-2 gap-2 bg-slate-50/70 px-4 pb-4 pt-1 sm:grid-cols-6">
                        {FLOW.map((s, i) => (
                          <li key={s} className={cx('rounded-lg border px-2.5 py-2 text-xs', idx >= i ? 'border-brand-100 bg-panel' : 'border-dashed border-line text-slate-400')}>
                            <div className="flex items-center gap-1 font-medium">
                              {idx >= i ? <Check className="h-3.5 w-3.5 text-brand-600" /> : <span className="h-3.5 w-3.5" />}
                              <span className={idx >= i ? 'text-ink' : ''}>{statusInfo(s)[lang]}</span>
                            </div>
                            <div className="mt-0.5 pl-[18px] text-muted">{when[s] ? fmt(when[s]!, 'd MMM') : ''}</div>
                          </li>
                        ))}
                        {u.shipment && (
                          <li className="col-span-2 flex items-center gap-2 rounded-lg border border-line bg-panel px-2.5 py-2 text-xs sm:col-span-6">
                            <Anchor className="h-3.5 w-3.5 text-brand-600" />
                            <span className="text-ink">
                              {u.shipment.ref}
                              {u.shipment.vessel ? ` · ${u.shipment.vessel}` : ''}
                              {u.shipment.dest_port ? ` · ${t.to} ${u.shipment.dest_port}` : ''}
                              {u.shipment.eta ? ` · ${t.eta} ${fmt(u.shipment.eta, 'd MMM')}` : ''}
                            </span>
                            <span className="ml-auto text-muted">{shipmentInfo(u.shipment.status)[lang]}</span>
                          </li>
                        )}
                      </ol>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <p className="pb-4 text-center text-xs text-muted">
          {p.org} · {t.footer}
        </p>
      </main>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'emerald' }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4 shadow-card">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className={cx('mt-1 text-2xl font-semibold tabular-nums', tone === 'emerald' ? 'text-emerald-600' : 'text-ink')}>{value}</div>
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cx('shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums', active ? 'border-brand-600 bg-brand-600 text-onbrand' : 'border-line bg-panel text-slate-600 hover:bg-slate-50')}
    >
      {children}
    </button>
  )
}

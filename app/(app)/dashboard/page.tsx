'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns'
import { Upload, ScanLine, Sparkles, FileScan } from 'lucide-react'
import { useStore } from '@/lib/store'
import { FLOW, ISSUES, STALE_DAYS, statusInfo } from '@/lib/labels'
import { ago, daysInStatus, daysUntil, displayVin, fmtShort, isStale, num } from '@/lib/format'
import type { DocKind, Unit } from '@/lib/types'
import { flaggedProof } from '@/lib/proof'
import { deadlines } from '@/lib/deadlines'
import { rollup, pct, totals } from '@/lib/money'
import { usd } from '@/lib/format'
import { Button, Card, Empty, PageHeader, Spinner, cx } from '@/components/ui'
import { Contours } from '@/components/AuthScreen'

const title = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())

/** Why a unit needs a look, in a few words. */
function why(u: Unit, kinds?: DocKind[]) {
  const miss = flaggedProof(u, kinds)
  if (miss.length) return `No ${miss[0].kind === 'bl' ? 'BL' : 'title'}`
  if (u.issues.includes('missing_vin')) return 'No VIN'
  if (u.issues.includes('vin_check') || u.issues.includes('vin_length')) return 'VIN typo'
  if (u.issues.length) return ISSUES[u.issues[0]].split(' ').slice(0, 3).join(' ')
  const d = daysInStatus(u)
  if (STALE_DAYS[u.status] !== undefined && d > STALE_DAYS[u.status]!) return `${d} days ${u.status === 'purchased' ? 'since purchase' : `at ${statusInfo(u.status).en.toLowerCase()}`}`
  return ''
}

export default function DashboardPage() {
  const { data, setModal, openUnit, openShipment, clients } = useStore()

  const m = useMemo(() => {
    if (!data) return null
    const units = data.units
    const by: Record<string, number> = {}
    for (const u of units) by[u.status] = (by[u.status] ?? 0) + 1
    const now = new Date()
    const d30 = subDays(now, 30).toISOString()
    const d90 = subDays(now, 90).toISOString()
    const shipped30 = Object.values(data.shippedAt).filter((at) => at >= d30).length
    const durations = Object.entries(data.shippedAt)
      .filter(([, at]) => at >= d90)
      .map(([id, at]) => {
        const u = units.find((x) => x.id === id)
        return u?.purchase_date ? differenceInCalendarDays(parseISO(at), parseISO(u.purchase_date)) : null
      })
      .filter((d): d is number => d !== null && d >= 0)
    const papers = (u: Unit) => flaggedProof(u, data.docKinds?.[u.id]).length
    const attention = units
      .filter((u) => u.issues.length > 0 || isStale(u) || papers(u) > 0)
      .sort((a, b) => papers(b) - papers(a) || b.issues.length - a.issues.length || daysInStatus(b) - daysInStatus(a))
    const money = rollup(units)
    const byClient = new Map<string, Unit[]>()
    for (const u of units) if (u.client && totals(u).margin !== null) byClient.set(u.client, [...(byClient.get(u.client) ?? []), u])
    const clientMoney = [...byClient.entries()].map(([name, us]) => ({ name, ...rollup(us) })).sort((a, b) => b.margin - a.margin).slice(0, 5)
    const oldPurchased = units.filter((u) => u.status === 'purchased' && u.purchase_date && daysInStatus(u) > 30).length
    const upcoming = data.shipments
      .filter((s) => s.status !== 'arrived')
      .sort((a, b) => (a.eta ?? '9999').localeCompare(b.eta ?? '9999'))
      .slice(0, 5)
    const unitsPerShipment: Record<string, number> = {}
    for (const u of units) if (u.shipment_id) unitsPerShipment[u.shipment_id] = (unitsPerShipment[u.shipment_id] ?? 0) + 1
    const rank = (xs: (string | null)[]) => {
      const c = new Map<string, number>()
      for (const x of xs) if (x) c.set(x, (c.get(x) ?? 0) + 1)
      return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => title(k))
    }
    return {
      total: units.length,
      by,
      active: units.length - (by.delivered ?? 0),
      shipped30,
      avgDays: durations.length ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length) : null,
      attention,
      oldPurchased,
      upcoming,
      unitsPerShipment,
      money,
      clientMoney,
      due: deadlines(data.shipments),
      from: rank([...units.map((u) => u.port), ...data.shipments.map((s) => s.origin_port)]).slice(0, 2),
      to: rank(data.shipments.map((s) => s.dest_port)).slice(0, 3),
    }
  }, [data])

  if (!data || !m) return <Spinner />

  if (m.total === 0)
    return (
      <>
        <PageHeader title="Welcome aboard" subtitle="Load your units to get started." />
        <Card>
          <Empty
            icon={<Upload className="h-5 w-5" />}
            title="Import your purchase sheet"
            body="Upload PAGOS A PROVEEDOR (.xlsx). Every reefer and dry van becomes a tracked unit, with VIN typos flagged automatically."
            action={<Button variant="primary" icon={<Upload className="h-4 w-4" />} onClick={() => setModal({ type: 'import' })}>Import sheet</Button>}
          />
        </Card>
      </>
    )

  const facts = [
    m.by.on_hold ? `${num(m.by.on_hold)} on hold.` : 'None on hold.',
    `${num(m.shipped30)} sailed in the last 30 days${m.avgDays === null ? '.' : `, and purchase to on board takes ${m.avgDays} days on average.`}`,
  ].join(' ')

  return (
    <>
      {m.oldPurchased > 20 && (
        <div className="mb-6 flex flex-col gap-3 rounded-md border border-line bg-panel p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <span className="mt-0.5 h-fit rounded-md bg-brand-600 p-2 text-onbrand">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-bold text-ink">Bring your statuses up to date</p>
              <p className="mt-0.5 text-sm text-muted">
                {num(m.oldPurchased)} units bought over 30 days ago are still marked Purchased. Close out the ones that already shipped in one step.
              </p>
            </div>
          </div>
          <Button variant="primary" onClick={() => setModal({ type: 'cleanup' })}>
            Clean up statuses
          </Button>
        </div>
      )}

      <section aria-label="Where every unit is" className="relative overflow-hidden rounded-md bg-shoal px-5 pb-7 pt-6 sm:px-8">
        <Contours />
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-muted">{format(new Date(), 'EEEE, MMMM d')}</p>
              <h1 className="mt-1 text-[32px] leading-tight text-ink sm:text-[40px]">{num(m.active)} units under way</h1>
              <p className="mt-1 text-[15px] text-muted">{num(m.total)} on the books, {num(m.by.delivered ?? 0)} delivered</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button icon={<FileScan className="h-4 w-4" />} onClick={() => setModal({ type: 'readDoc' })}>
                Read a document
              </Button>
              <Button icon={<ScanLine className="h-4 w-4" />} onClick={() => setModal({ type: 'vins' })}>
                Update by VIN
              </Button>
              <Button variant="primary" icon={<Upload className="h-4 w-4" />} onClick={() => setModal({ type: 'import' })}>
                Import sheet
              </Button>
            </div>
          </div>

          <div className="mt-7 flex justify-between gap-4 font-serif text-[17px] italic">
            <span>{m.from.length ? m.from.join(' and ') : 'Loading ports'}</span>
            <span className="text-right">{m.to.length ? m.to.join(', ') : 'Destination ports'}</span>
          </div>
          <div className="relative mt-3">
            <div className="absolute left-[7px] right-[7px] top-[7px] hidden border-t-2 border-dashed border-route sm:block" aria-hidden="true" />
            <ol className="relative grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-6">
              {FLOW.map((s) => {
                const n = m.by[s] ?? 0
                return (
                  <li key={s}>
                    <Link href={`/units?status=${s}`} className="group flex flex-col gap-1.5 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-route">
                      <span className={cx('h-4 w-4 rounded-full border-2 border-route', n ? 'bg-route' : 'bg-canvas')} aria-hidden="true" />
                      <span className="font-serif text-[40px] italic leading-none text-ink sm:text-[44px]">{num(n)}</span>
                      <span className="text-sm font-semibold text-ink group-hover:underline">{statusInfo(s).en}</span>
                    </Link>
                  </li>
                )
              })}
            </ol>
          </div>
          <p className="mt-6 text-sm text-muted">{facts}</p>
        </div>
      </section>

      <div className="mt-10 grid gap-10 lg:grid-cols-3 lg:gap-8">
        <section aria-labelledby="sea">
          <div className="flex items-baseline justify-between">
            <h2 id="sea" className="text-[22px] text-ink">At sea and loading</h2>
            <Link href="/shipments" className="text-sm font-semibold text-brand-700 hover:underline">All shipments</Link>
          </div>
          {m.due.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {m.due.slice(0, 4).map((d) => (
                <li key={d.shipment.id + d.kind}>
                  <button
                    onClick={() => openShipment(d.shipment.id)}
                    className={cx('flex w-full justify-between gap-3 rounded-md px-3 py-2 text-left text-sm', d.urgent ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800')}
                  >
                    <span className="font-semibold">{d.shipment.ref}</span>
                    <span>{d.text}</span>
                  </button>
                </li>
              ))}
              {m.due.length > 4 && <li className="px-3 text-xs text-muted">and {m.due.length - 4} more deadline{m.due.length - 4 === 1 ? '' : 's'} this week</li>}
            </ul>
          )}
          {m.upcoming.length === 0 ? (
            <div className="mt-2 border-t border-line pt-4">
              <p className="text-sm text-muted">Group units under a Bill of Lading to track the vessel and ETA, and move them all at once.</p>
              <Button size="sm" className="mt-3" onClick={() => setModal({ type: 'newShipment', unitIds: [] })}>New shipment</Button>
            </div>
          ) : (
            <ul className="mt-2">
              {m.upcoming.map((s) => {
                const d = s.eta ? daysUntil(s.eta) : null
                return (
                  <li key={s.id} className="border-t border-line">
                    <button onClick={() => openShipment(s.id)} className="w-full py-3.5 text-left">
                      <span className="flex justify-between gap-3">
                        <span className="font-bold text-ink hover:underline">{s.ref}</span>
                        <span className="font-serif text-[17px] italic text-route">
                          {d === null ? 'no ETA yet' : d < 0 ? `due ${fmtShort(s.eta)}` : d === 0 ? 'arrives today' : `arrives in ${d} days`}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-sm text-muted">
                        {[s.client, `${m.unitsPerShipment[s.id] ?? 0} units`, s.dest_port && `to ${title(s.dest_port)}`].filter(Boolean).join(', ')}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="look">
          <div className="flex items-baseline justify-between">
            <h2 id="look" className="text-[22px] text-ink">
              Needs a look <span className="font-serif text-[17px] italic text-muted">{num(m.attention.length)}</span>
            </h2>
            {m.attention.length > 0 && <Link href="/units?view=attention" className="text-sm font-semibold text-brand-700 hover:underline">See all</Link>}
          </div>
          {m.attention.length === 0 ? (
            <p className="mt-2 border-t border-line pt-4 text-sm text-muted">No VIN problems and nothing stuck.</p>
          ) : (
            <ul className="mt-2">
              {m.attention.slice(0, 6).map((u) => (
                <li key={u.id} className="border-t border-line">
                  <button onClick={() => openUnit(u.id)} className="w-full py-2.5 text-left">
                    <span className="flex justify-between gap-3">
                      <span className="truncate font-vin text-[14px] font-semibold text-ink hover:underline">{displayVin(u)}</span>
                      <span className="shrink-0 text-[13px] font-bold text-route">{why(u, data.docKinds?.[u.id])}</span>
                    </span>
                    <span className="block truncate text-[13px] text-muted">{[u.client, u.supplier && `from ${u.supplier}`].filter(Boolean).join(', ') || 'No client yet'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="clients">
          <div className="flex items-baseline justify-between">
            <h2 id="clients" className="text-[22px] text-ink">Clients</h2>
            <Link href="/clients" className="text-sm font-semibold text-brand-700 hover:underline">All clients</Link>
          </div>
          <ul className="mt-2">
            {clients.slice(0, 6).map((c, i) => (
              <li key={c.name} className="border-t border-line">
                <Link href={`/units?client=${encodeURIComponent(c.name)}`} className="block py-2.5">
                  <span className="flex justify-between gap-3 text-sm">
                    <span className="truncate font-bold text-ink hover:underline">{c.name}</span>
                    <span className="shrink-0 text-muted">{i === 0 ? `${num(c.delivered)} of ${num(c.total)} delivered` : `${num(c.delivered)} of ${num(c.total)}`}</span>
                  </span>
                  <span className="mt-2 flex h-1 overflow-hidden rounded-full bg-shoal">
                    <span className="bg-ink" style={{ width: `${(c.delivered / c.total) * 100}%` }} />
                    <span className="bg-brand-300" style={{ width: `${(c.shipped / c.total) * 100}%` }} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="money" className="mt-12">
        <div className="flex items-baseline justify-between">
          <h2 id="money" className="text-[22px] text-ink">Margin</h2>
          <span className="text-sm text-muted">{m.money.priced ? `${num(m.money.priced)} of ${num(m.total)} units have a sale price` : 'Add a sale price and costs on any unit to see margin here'}</span>
        </div>
        {m.money.priced > 0 ? (
          <div className="mt-2 grid gap-8 border-t border-line pt-5 lg:grid-cols-3">
            <div className="grid grid-cols-3 gap-4 lg:col-span-1 lg:grid-cols-1">
              <Big label="Sold" value={usd(m.money.sale)} />
              <Big label="Cost" value={usd(m.money.cost)} />
              <Big label="Margin" value={usd(m.money.margin)} note={`${pct(m.money.margin, m.money.sale)}% of sales`} tone={m.money.margin < 0 ? 'bad' : 'good'} />
            </div>
            <div className="lg:col-span-2">
              <p className="text-sm font-semibold text-ink">By client</p>
              <ul className="mt-2">
                {m.clientMoney.map((c) => (
                  <li key={c.name} className="border-t border-line py-2.5">
                    <span className="flex justify-between gap-3 text-sm">
                      <span className="truncate font-bold text-ink">{c.name}</span>
                      <span className={cx('shrink-0 tabular', c.margin < 0 ? 'text-rose-700' : 'text-emerald-700')}>
                        {usd(c.margin)} <span className="text-muted">on {num(c.priced)} unit{c.priced === 1 ? '' : 's'}, {pct(c.margin, c.sale)}%</span>
                      </span>
                    </span>
                    <span className="mt-2 flex h-1 overflow-hidden rounded-full bg-shoal">
                      <span className="bg-route" style={{ width: `${Math.max(0, pct(c.margin, c.sale))}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="mt-2 border-t border-line pt-4 text-sm text-muted">Open a unit and use the Cost &amp; margin tab: an estimate when you buy, the actual when the invoice arrives, and what the client paid.</p>
        )}
      </section>

      {data.recent.length > 0 && (
        <section aria-labelledby="log" className="mt-12">
          <h2 id="log" className="text-[22px] text-ink">Latest moves</h2>
          <ul className="mt-2 grid border-t border-line sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-3">
            {data.recent.slice(0, 9).map((e) => {
              const u = data.units.find((x) => x.id === e.unit_id)
              return (
                <li key={e.id} className="border-b border-line">
                  <button onClick={() => u && openUnit(u.id)} className="flex w-full gap-3 py-2.5 text-left">
                    <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', statusInfo(e.status).dot)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-ink">
                        <span className="font-vin font-semibold">{u ? displayVin(u) : 'Unit'}</span> moved to {statusInfo(e.status).en}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {e.note ? `${e.note}, ` : ''}
                        {ago(e.created_at)}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}

function Big({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'good' | 'bad' }) {
  return (
    <div>
      <p className="text-sm text-muted">{label}</p>
      <p className={cx('font-serif text-[32px] italic leading-tight', tone === 'bad' ? 'text-rose-700' : tone === 'good' ? 'text-emerald-700' : 'text-ink')}>{value}</p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  )
}

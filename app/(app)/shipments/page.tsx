'use client'

import { useMemo, useState } from 'react'
import { Plus, Ship, ArrowRight } from 'lucide-react'
import { useStore } from '@/lib/store'
import { SHIPMENT_STATUSES } from '@/lib/labels'
import { daysUntil, fmtDate, num } from '@/lib/format'
import type { ShipmentStatus } from '@/lib/types'
import { Button, Card, Empty, PageHeader, ShipmentBadge, Spinner, Tabs, cx } from '@/components/ui'

type View = 'open' | ShipmentStatus | 'all'

export default function ShipmentsPage() {
  const { data, setModal, openShipment } = useStore()
  const [view, setView] = useState<View>('open')

  const stats = useMemo(() => {
    const m: Record<string, { total: number; delivered: number }> = {}
    for (const u of data?.units ?? [])
      if (u.shipment_id) {
        const s = (m[u.shipment_id] ??= { total: 0, delivered: 0 })
        s.total++
        if (u.status === 'delivered') s.delivered++
      }
    return m
  }, [data])

  if (!data) return <Spinner />
  const list = data.shipments.filter((s) => view === 'all' || (view === 'open' ? s.status !== 'arrived' : s.status === view))
  const count = (v: View) => data.shipments.filter((s) => v === 'all' || (v === 'open' ? s.status !== 'arrived' : s.status === v)).length

  return (
    <>
      <PageHeader
        title="Shipments"
        subtitle="One shipment per Bill of Lading or booking. Change its status and every unit moves with it."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setModal({ type: 'newShipment', unitIds: [] })}>
            New shipment
          </Button>
        }
      />
      <Card>
        <Tabs<View>
          value={view}
          onChange={setView}
          tabs={[
            { key: 'open', label: 'In progress', count: count('open') },
            ...SHIPMENT_STATUSES.map((s) => ({ key: s.key as View, label: s.en, count: count(s.key) })),
            { key: 'all', label: 'All', count: count('all') },
          ]}
        />
        {list.length === 0 ? (
          <Empty
            icon={<Ship className="h-5 w-5" />}
            title={data.shipments.length ? 'Nothing here' : 'No shipments yet'}
            body={data.shipments.length ? undefined : 'Create one per Bill of Lading. Tip: select units on the Units page, then choose Shipment → New shipment.'}
            action={!data.shipments.length && <Button variant="primary" onClick={() => setModal({ type: 'newShipment', unitIds: [] })}>New shipment</Button>}
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-[13px]">
                <thead className="border-b border-line bg-slate-50/70 text-xs text-muted">
                  <tr>
                    {['BL / booking', 'Client', 'Route', 'Vessel', 'ETD', 'ETA', 'Units', 'Status'].map((h) => (
                      <th key={h} className="whitespace-nowrap px-4 py-2.5 text-left font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {list.map((s) => {
                    const st = stats[s.id] ?? { total: 0, delivered: 0 }
                    const eta = s.eta ? daysUntil(s.eta) : null
                    return (
                      <tr key={s.id} onClick={() => openShipment(s.id)} className="cursor-pointer hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink">{s.ref}</td>
                        <td className="max-w-[180px] truncate px-4 py-3 text-ink">{s.client ?? '—'}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {s.origin_port || s.dest_port ? (
                            <span className="inline-flex items-center gap-1.5">{s.origin_port ?? '—'}<ArrowRight className="h-3 w-3 text-slate-400" />{s.dest_port ?? '—'}</span>
                          ) : '—'}
                        </td>
                        <td className="max-w-[180px] truncate px-4 py-3 text-slate-600">{s.vessel ?? '—'}</td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600">{fmtDate(s.etd, 'MMM d')}</td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                          <span className="text-slate-600">{fmtDate(s.eta, 'MMM d')}</span>
                          {eta !== null && s.status !== 'arrived' && eta >= 0 && <span className="ml-1.5 text-xs text-muted">in {eta}d</span>}
                          {eta !== null && s.status !== 'arrived' && eta < 0 && <span className="ml-1.5 text-xs font-medium text-amber-700">{-eta}d late</span>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600">{num(st.total)}</td>
                        <td className="px-4 py-3"><ShipmentBadge status={s.status} /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {list.map((s) => (
                <li key={s.id}>
                  <button onClick={() => openShipment(s.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-ink">{s.ref}</div>
                      <div className="truncate text-xs text-muted">
                        {[s.client, s.dest_port, s.eta && `ETA ${fmtDate(s.eta, 'MMM d')}`, `${stats[s.id]?.total ?? 0} units`].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <ShipmentBadge status={s.status} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <p className={cx('mt-3 text-xs text-muted')}>
        Status rules: At port / loading → units At port · Sailed → units Shipped · Arrived → units Delivered.
      </p>
    </>
  )
}

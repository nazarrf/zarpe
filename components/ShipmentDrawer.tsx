'use client'
import { LiveTrack } from '@/components/LiveTrack'

import { useMemo, useState } from 'react'
import { Anchor, FileText, Plus, Trash2, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useStore } from '@/lib/store'
import { KINDS, SHIPMENT_STATUSES, shipmentInfo } from '@/lib/labels'
import { daysUntil, displayVin, fmtDate, usd } from '@/lib/format'
import { deadlines } from '@/lib/deadlines'
import { rollup } from '@/lib/money'
import type { ShipmentInput } from '@/lib/api'
import type { ShipmentStatus } from '@/lib/types'
import { Button, Drawer, ShipmentBadge, StatusBadge, Tabs, Textarea, cx } from './ui'
import { ShipmentForm } from './ShipmentForm'

type Tab = 'units' | 'details'

export function ShipmentDrawer({ shipmentId }: { shipmentId: string }) {
  const { shipmentsById, data, openShipment, openUnit, api, run, setShipmentStatus, clients } = useStore()
  const router = useRouter()
  const s = shipmentsById.get(shipmentId)
  const [tab, setTab] = useState<Tab>('units')
  const [form, setForm] = useState<ShipmentInput | null>(null)
  const [adding, setAdding] = useState('')
  const units = useMemo(() => (data?.units ?? []).filter((u) => u.shipment_id === shipmentId), [data, shipmentId])
  if (!s) return null
  const f: ShipmentInput = form ?? s

  const tokens = [...new Set(adding.toUpperCase().split(/[^A-Z0-9]+/).filter((t) => t.length >= 6))]
  function addUnits() {
    const all = data?.units ?? []
    const found: string[] = []
    const missing: string[] = []
    for (const t of tokens) {
      const m = all.filter((u) => u.vin === t || u.vin.endsWith(t))
      if (m.length === 1 || m.some((u) => u.vin === t)) found.push((m.find((u) => u.vin === t) ?? m[0]).id)
      else missing.push(t)
    }
    run(() => api.setUnitsShipment(found, s!.id), `${found.length} added${missing.length ? ` · not found: ${missing.join(', ')}` : ''}`).then(() => setAdding(''))
  }

  function changeStatus(st: ShipmentStatus) {
    const info = shipmentInfo(st)
    if (info.unitStatus && units.length && !confirm(`Mark shipment ${info.en}? ${units.length} unit${units.length === 1 ? '' : 's'} will be marked ${info.hint.replace('Units are marked ', '')}.`)) return
    setShipmentStatus(s!, st)
  }

  const eta = s.eta ? daysUntil(s.eta) : null
  const warn = deadlines([s])
  const money = rollup(units)
  const current = SHIPMENT_STATUSES.findIndex((x) => x.key === s.status)

  return (
    <Drawer
      onClose={() => openShipment(null)}
      actions={
        <Button size="sm" icon={<FileText className="h-4 w-4" />} onClick={() => (openShipment(null), router.push(`/invoice?shipment=${s.id}`))}>
          Invoice
        </Button>
      }
      title={s.ref}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <ShipmentBadge status={s.status} />
          <span>{[s.client, [s.origin_port, s.dest_port].filter(Boolean).join(' → ')].filter(Boolean).join(' · ')}</span>
        </span>
      }
    >
      <div className="border-b border-line p-5">
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
          {SHIPMENT_STATUSES.map((x, i) => (
            <button
              key={x.key}
              onClick={() => x.key !== s.status && changeStatus(x.key)}
              className={cx(
                'rounded-lg px-2 py-1.5 text-xs font-medium transition-colors',
                x.key === s.status ? 'bg-panel text-ink shadow-sm' : i < current ? 'text-brand-700 hover:bg-panel/60' : 'text-muted hover:bg-panel/60',
              )}
            >
              {x.en}
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
          <Stat label="Vessel" value={s.vessel ?? '—'} />
          <Stat label="ETD" value={fmtDate(s.etd, 'MMM d, yyyy')} />
          <Stat label="ETA" value={s.eta ? `${fmtDate(s.eta, 'MMM d')}${eta !== null && eta >= 0 && s.status !== 'arrived' ? ` · ${eta}d` : ''}` : '—'} />
          <Stat label="Cut-off" value={s.cutoff ? fmtDate(s.cutoff, 'MMM d, yyyy') : '—'} />
          <Stat label="Free time ends" value={s.free_until ? fmtDate(s.free_until, 'MMM d, yyyy') : '—'} />
          <Stat label="Margin" value={money.priced ? `${usd(money.margin)} on ${money.priced}` : '—'} />
        </div>
        <LiveTrack s={s} onApply={(patch) => run(() => api.updateShipment(s.id, patch), 'Shipment updated from the carrier')} />
        {warn.map((w) => (
          <p key={w.kind} className={cx('mt-3 rounded-lg px-3 py-2 text-sm font-medium', w.urgent ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800')}>{w.text}</p>
        ))}
      </div>

      <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ key: 'units', label: 'Units', count: units.length }, { key: 'details', label: 'Details' }]} />

      {tab === 'units' && (
        <div className="p-5">
          <div className="rounded-xl border border-line p-3">
            <Textarea className="h-16 font-vin" placeholder="Paste VINs or last 6 to add units" value={adding} onChange={(e) => setAdding(e.target.value)} />
            <div className="mt-2 flex justify-end">
              <Button size="sm" variant="primary" icon={<Plus className="h-4 w-4" />} disabled={!tokens.length} onClick={addUnits}>
                Add {tokens.length || ''} unit{tokens.length === 1 ? '' : 's'}
              </Button>
            </div>
          </div>
          {units.length === 0 ? (
            <p className="mt-6 text-center text-sm text-muted">No units in this shipment yet. Paste VINs above, or select units on the Units page and choose Shipment → Add to existing.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
              {units.map((u) => (
                <li key={u.id} className="flex items-center gap-3 px-3 py-2.5">
                  <button onClick={() => openUnit(u.id)} className="min-w-0 flex-1 text-left">
                    <div className="truncate font-vin text-[13px] font-semibold text-ink hover:underline">{displayVin(u)}</div>
                    <div className="truncate text-xs text-muted">{[KINDS[u.kind].en, u.client].filter(Boolean).join(' · ')}</div>
                  </button>
                  <StatusBadge status={u.status} />
                  <button
                    onClick={() => run(() => api.setUnitsShipment([u.id], null), 'Removed from shipment')}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-ink"
                    aria-label="Remove from shipment"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'details' && (
        <div className="space-y-4 p-5">
          <ShipmentForm value={f} onChange={setForm} clients={clients.map((c) => c.name)} />
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="danger"
              icon={<Trash2 className="h-4 w-4" />}
              onClick={() => {
                if (!confirm(`Delete shipment ${s.ref}? Its units stay in the tracker.`)) return
                run(() => api.deleteShipment(s.id), 'Shipment deleted').then(() => openShipment(null))
              }}
            >
              Delete
            </Button>
            <Button
              variant="primary"
              disabled={!form || !f.ref.trim()}
              onClick={() => {
                const { status: _s, ...patch } = f
                void _s
                run(() => api.updateShipment(s.id, patch), 'Shipment saved').then(() => setForm(null))
              }}
            >
              Save changes
            </Button>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <Anchor className="h-3.5 w-3.5" /> Created {fmtDate(s.created_at)}
          </p>
        </div>
      )}
    </Drawer>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted">{label}</div>
      <div className="truncate font-medium text-ink">{value}</div>
    </div>
  )
}

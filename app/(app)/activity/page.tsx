'use client'

// Activity log: who changed what, and when. Written by the database itself (v5),
// so it can't be edited from the app. Before v5, it shows status changes only.
import { useEffect, useMemo, useState } from 'react'
import { History } from 'lucide-react'
import { useStore } from '@/lib/store'
import { ago, fmtDate, usd } from '@/lib/format'
import { statusInfo } from '@/lib/labels'
import type { Activity, Status } from '@/lib/types'
import { Callout, Card, Empty, Input, PageHeader, Select, Spinner, cx } from '@/components/ui'

const ENTITY: Record<string, string> = { unit: 'Unit', shipment: 'Shipment', document: 'Document', share: 'Client link', invite: 'Invite', purchase_order: 'Purchase order' }
const FIELD: Record<string, string> = {
  status: 'status', client: 'client', supplier: 'supplier', shipment_id: 'shipment', costs: 'costs', sale_price: 'sale price', payments: 'supplier payments',
  cost: 'cost', notes: 'notes', port: 'loading port', vessel: 'vessel', eta: 'ETA', etd: 'ETD', cutoff: 'cut-off', free_until: 'free time', dest_port: 'destination',
  origin_port: 'origin', carrier: 'carrier', revoked: 'link', description: 'description', lines: 'lines', ref: 'reference',
}

function show(field: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (field === 'status' && typeof v === 'string') return statusInfo(v as Status)?.en ?? v
  if (field === 'sale_price' || field === 'cost') return usd(Number(v))
  if (field === 'payments' && Array.isArray(v)) return `${v.length} payment${v.length === 1 ? '' : 's'}, ${usd(v.reduce((a, p) => a + (Number(p?.amount) || 0), 0))}`
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return fmtDate(String(v))
  if (typeof v === 'object') return 'updated'
  return String(v)
}

export default function ActivityPage() {
  const { data, api, openUnit, openShipment, unitsById, shipmentsById } = useStore()
  const [rows, setRows] = useState<Activity[] | null | undefined>(undefined)
  const [q, setQ] = useState('')
  const [who, setWho] = useState('')

  useEffect(() => {
    api.activity({ limit: 500 }).then(setRows, () => setRows(null))
  }, [api, data])

  // Before the v5 database update, build the log from status history.
  const list: Activity[] = useMemo(() => {
    if (rows) return rows
    return (data?.recent ?? []).map((e, i) => ({
      id: i, user_id: e.user_id, email: data?.members.find((m) => m.user_id === e.user_id)?.email ?? null, entity: 'unit', entity_id: e.unit_id,
      label: unitsById.get(e.unit_id)?.vin ?? null, action: 'changed' as const, changes: { status: [null, e.status] as [unknown, unknown] }, created_at: e.created_at,
    }))
  }, [rows, data, unitsById])

  const people = [...new Set(list.map((a) => a.email).filter(Boolean))] as string[]
  const shown = list.filter((a) => (!who || a.email === who) && (!q || `${a.label} ${a.entity} ${JSON.stringify(a.changes)}`.toUpperCase().includes(q.toUpperCase())))

  if (!data || rows === undefined) return <Spinner />

  return (
    <>
      <PageHeader title="Activity" subtitle="Every change, who made it and when. The log is written by the database, so nobody can edit it." />
      {rows === null && (
        <div className="mb-4">
          <Callout tone="amber">Showing status changes only. The full log (costs, payments, documents, shipments) turns on with the v5 database update.</Callout>
        </div>
      )}
      <div className="mb-3 flex flex-wrap gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="VIN, BL, field…" className="max-w-xs font-mono" />
        <Select value={who} onChange={(e) => setWho(e.target.value)} className="max-w-xs">
          <option value="">Everyone</option>
          {people.map((p) => <option key={p} value={p}>{p}</option>)}
        </Select>
      </div>
      <Card>
        {shown.length === 0 ? (
          <Empty icon={<History className="h-5 w-5" />} title="Nothing logged yet" />
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((a) => {
              const open = () => (a.entity === 'unit' && a.entity_id && unitsById.has(a.entity_id) ? openUnit(a.entity_id) : a.entity === 'shipment' && a.entity_id && shipmentsById.has(a.entity_id) ? openShipment(a.entity_id) : undefined)
              const changes = Object.entries(a.changes ?? {})
              return (
                <li key={a.id} className="grid grid-cols-[92px_1fr] gap-3 px-4 py-2.5 text-[13px] sm:grid-cols-[120px_160px_1fr]">
                  <span className="font-mono text-xs text-muted" title={new Date(a.created_at).toLocaleString()}>{ago(a.created_at)}</span>
                  <span className="hidden truncate text-muted sm:block">{a.email?.replace(/@.*/, '') ?? 'system'}</span>
                  <span className="min-w-0">
                    <span className={cx('mr-2 font-mono text-[11px] uppercase tracking-wide', a.action === 'deleted' ? 'text-rose-500' : a.action === 'created' ? 'text-emerald-500' : 'text-brand-700')}>{a.action}</span>
                    <span className="text-muted">{ENTITY[a.entity] ?? a.entity} </span>
                    <button onClick={open} className="font-vin text-ink hover:text-brand-700">{a.label ?? '—'}</button>
                    {changes.length > 0 && (
                      <span className="block text-muted">
                        {changes.slice(0, 4).map(([k, [o, n]], i) => (
                          <span key={k}>
                            {i > 0 && ' · '}
                            {FIELD[k] ?? k.replace(/_/g, ' ')}: {o !== null && o !== undefined && <><span className="line-through decoration-slate-400">{show(k, o)}</span> → </>}
                            <span className="text-ink">{show(k, n)}</span>
                          </span>
                        ))}
                        {changes.length > 4 && ` · +${changes.length - 4} more`}
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </>
  )
}

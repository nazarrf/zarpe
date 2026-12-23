'use client'

// Purchase orders to suppliers. When the units arrive, "Receive" adds every VIN on
// the order to Zarpe with its supplier, price and date, ready to track and pay.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ClipboardList, Plus, Trash2, PackageCheck } from 'lucide-react'
import { useStore } from '@/lib/store'
import { fmtDate, num, usd } from '@/lib/format'
import { isVinShaped, normId, vinCheckDigitOk } from '@/lib/vin'
import type { POLine, POStatus, PurchaseOrder } from '@/lib/types'
import type { ParsedUnit } from '@/lib/importPagos'
import { Button, Callout, Card, Empty, Field, Input, Modal, PageHeader, Select, Spinner, Textarea, cx } from '@/components/ui'

const STATUS: { key: POStatus; label: string; tone: string }[] = [
  { key: 'draft', label: 'Draft', tone: 'text-muted border-line' },
  { key: 'sent', label: 'Sent', tone: 'text-sky-500 border-sky-200' },
  { key: 'confirmed', label: 'Confirmed', tone: 'text-brand-700 border-brand-300' },
  { key: 'received', label: 'Received', tone: 'text-emerald-500 border-emerald-200' },
  { key: 'cancelled', label: 'Cancelled', tone: 'text-rose-500 border-rose-200' },
]
const statusOf = (s: POStatus) => STATUS.find((x) => x.key === s) ?? STATUS[0]
const poTotal = (p: Pick<PurchaseOrder, 'lines'>) => p.lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.price) || 0), 0)
const poUnits = (p: Pick<PurchaseOrder, 'lines'>) => p.lines.reduce((a, l) => a + (Number(l.qty) || 0), 0)

export default function OrdersPage() {
  const { api, data } = useStore()
  const [pos, setPos] = useState<PurchaseOrder[] | null | undefined>(undefined)
  const [edit, setEdit] = useState<PurchaseOrder | 'new' | null>(null)
  const load = useCallback(() => api.listPOs().then(setPos, () => setPos(null)), [api])
  useEffect(() => {
    load()
  }, [load])

  if (pos === undefined || !data) return <Spinner />
  const open = (pos ?? []).filter((p) => p.status !== 'received' && p.status !== 'cancelled')

  return (
    <>
      <PageHeader
        title="Purchase orders"
        subtitle="Order units from suppliers, then receive them into Zarpe with one click."
        actions={<Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setEdit('new')} disabled={pos === null}>New order</Button>}
      />
      {pos === null && (
        <div className="mb-4"><Callout tone="amber">Purchase orders turn on with the v5 database update. Ask your Zarpe admin.</Callout></div>
      )}
      {pos && pos.length > 0 && (
        <div className="mb-5 grid grid-cols-3 gap-px border border-line bg-line">
          {[
            ['Open orders', num(open.length)],
            ['Units on order', num(open.reduce((a, p) => a + poUnits(p), 0))],
            ['Value on order', usd(open.reduce((a, p) => a + poTotal(p), 0))],
          ].map(([k, v]) => (
            <div key={k} className="bg-panel px-4 py-3">
              <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{k}</div>
              <div className="mt-1 font-mono text-[26px] tabular-nums text-ink">{v}</div>
            </div>
          ))}
        </div>
      )}
      <Card>
        {!pos?.length ? (
          <Empty icon={<ClipboardList className="h-5 w-5" />} title="No purchase orders yet" body="Create one when you buy units from a supplier." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="px-4 py-2.5 font-medium">Number</th>
                  <th className="px-3 py-2.5 font-medium">Supplier</th>
                  <th className="px-3 py-2.5 font-medium">Date</th>
                  <th className="px-3 py-2.5 text-right font-medium">Units</th>
                  <th className="px-3 py-2.5 text-right font-medium">Total</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pos.map((p) => (
                  <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setEdit(p)}>
                    <td className="px-4 py-2.5 font-mono text-ink">{p.number}</td>
                    <td className="px-3 py-2.5 font-semibold text-ink">{p.supplier}</td>
                    <td className="px-3 py-2.5 text-muted">{fmtDate(p.order_date)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{num(poUnits(p))}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{usd(poTotal(p))}</td>
                    <td className="px-4 py-2.5"><span className={cx('border px-1.5 py-0.5 font-mono text-[11px] uppercase', statusOf(p.status).tone)}>{statusOf(p.status).label}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {edit && <POModal po={edit === 'new' ? null : edit} count={pos?.length ?? 0} onClose={() => setEdit(null)} onSaved={() => (setEdit(null), load())} />}
    </>
  )
}

function POModal({ po, count, onClose, onSaved }: { po: PurchaseOrder | null; count: number; onClose: () => void; onSaved: () => void }) {
  const { api, run, data } = useStore()
  const suppliers = useMemo(() => [...new Set((data?.units ?? []).map((u) => u.supplier).filter(Boolean))].sort() as string[], [data])
  const [f, setF] = useState({
    number: po?.number ?? `PO-${String(1001 + count)}`,
    supplier: po?.supplier ?? '',
    status: po?.status ?? ('draft' as POStatus),
    order_date: po?.order_date ?? new Date().toISOString().slice(0, 10),
    pickup_at: po?.pickup_at ?? '',
    terms: po?.terms ?? '',
    notes: po?.notes ?? '',
  })
  const [lines, setLines] = useState<(Omit<POLine, 'vins'> & { vinsText: string })[]>(
    (po?.lines ?? [{ description: '', qty: 1, price: 0, vins: [] }]).map((l) => ({ description: l.description, qty: l.qty, price: l.price, vinsText: l.vins.join('\n') })),
  )
  const clean: POLine[] = lines
    .filter((l) => l.description.trim() || l.vinsText.trim())
    .map((l) => {
      const vins = [...new Set(l.vinsText.split(/[\s,;]+/).map(normId).filter(Boolean))]
      return { description: l.description.trim(), qty: Math.max(Number(l.qty) || 0, vins.length), price: Number(l.price) || 0, vins }
    })
  const total = poTotal({ lines: clean })
  const existing = new Set((data?.units ?? []).map((u) => u.vin))
  const allVins = clean.flatMap((l) => l.vins)
  const toAdd = allVins.filter((v) => !existing.has(v))
  const badVins = allVins.filter((v) => isVinShaped(v) && vinCheckDigitOk(v) === false)
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))
  const setLine = (i: number, k: string, v: string | number) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)))

  async function save(status = f.status) {
    const r = await run(() => api.savePO({ id: po?.id, ...f, status, pickup_at: f.pickup_at || null, terms: f.terms || null, notes: f.notes || null, lines: clean }), `Order ${f.number} saved`)
    if (r !== undefined) onSaved()
  }

  async function receive() {
    const units: ParsedUnit[] = clean.flatMap((l) =>
      l.vins.filter((v) => !existing.has(v)).map((v, i) => ({
        vin: v,
        id_kind: isVinShaped(v) ? 'vin' : 'serial',
        kind: /reefer/i.test(l.description) ? 'reefer' : /dry/i.test(l.description) ? 'dry_van' : /truck|tractor/i.test(l.description) ? 'truck' : 'trailer',
        description: l.description || null,
        supplier: f.supplier,
        client: null,
        forwarder: null,
        port: null,
        invoice: f.number,
        purchase_date: f.order_date,
        cost: l.price || null,
        issues: isVinShaped(v) && vinCheckDigitOk(v) === false ? ['vin_check'] : [],
        source_row: i,
      })),
    )
    const r = await run(async () => {
      if (units.length) await api.importUnits(units)
      await api.savePO({ id: po?.id, ...f, status: 'received', pickup_at: f.pickup_at || null, terms: f.terms || null, notes: f.notes || null, lines: clean })
      return units.length
    }, (k) => `Received ${f.number}: ${k} unit${k === 1 ? '' : 's'} added to Zarpe`)
    if (r !== undefined) onSaved()
  }

  return (
    <Modal
      title={po ? `Purchase order ${po.number}` : 'New purchase order'}
      onClose={onClose}
      width="max-w-3xl"
      footer={
        <>
          {po && (
            <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => confirm(`Delete ${po.number}?`) && run(() => api.deletePO(po.id), 'Order deleted').then(onSaved)} className="mr-auto">
              Delete
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          {f.status !== 'received' && allVins.length > 0 && (
            <Button icon={<PackageCheck className="h-4 w-4" />} onClick={receive}>Receive {toAdd.length} unit{toAdd.length === 1 ? '' : 's'}</Button>
          )}
          <Button variant="primary" onClick={() => save()} disabled={!f.supplier.trim() || !f.number.trim()}>Save</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Number"><Input value={f.number} onChange={(e) => set('number', e.target.value)} className="font-mono" /></Field>
        <Field label="Supplier" className="sm:col-span-2">
          <Input list="po-suppliers" value={f.supplier} onChange={(e) => set('supplier', e.target.value.toUpperCase())} placeholder="TEN LEASING" />
          <datalist id="po-suppliers">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Status">
          <Select value={f.status} onChange={(e) => set('status', e.target.value)}>
            {STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </Select>
        </Field>
        <Field label="Order date"><Input type="date" value={f.order_date} onChange={(e) => set('order_date', e.target.value)} /></Field>
        <Field label="Pick up at" className="sm:col-span-3"><Input value={f.pickup_at} onChange={(e) => set('pickup_at', e.target.value)} placeholder="Yard address" /></Field>
        <Field label="Payment terms" className="sm:col-span-2"><Input value={f.terms} onChange={(e) => set('terms', e.target.value)} placeholder="Net 15, wire" /></Field>
        <Field label="Notes" className="sm:col-span-2"><Input value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">Lines</h3>
          <span className="font-mono text-sm tabular-nums text-ink">{num(poUnits({ lines: clean }))} units · {usd(total)}</span>
        </div>
        <div className="space-y-3">
          {lines.map((l, i) => (
            <div key={i} className="grid gap-2 border border-line p-3 sm:grid-cols-[1fr_80px_120px_auto]">
              <Input value={l.description} onChange={(e) => setLine(i, 'description', e.target.value)} placeholder="2015 Utility 53ft reefer" />
              <Input value={l.qty} inputMode="numeric" onChange={(e) => setLine(i, 'qty', e.target.value)} className="font-mono" aria-label="Quantity" />
              <Input value={l.price} inputMode="decimal" onChange={(e) => setLine(i, 'price', e.target.value)} className="font-mono" aria-label="Price each" />
              <Button variant="ghost" size="sm" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove line" icon={<Trash2 className="h-4 w-4" />} />
              <Textarea rows={2} value={l.vinsText} onChange={(e) => setLine(i, 'vinsText', e.target.value)} placeholder="VINs, one per line (optional until pickup)" className="font-mono text-[12.5px] sm:col-span-4" />
            </div>
          ))}
        </div>
        <Button size="sm" variant="ghost" className="mt-2" icon={<Plus className="h-4 w-4" />} onClick={() => setLines((ls) => [...ls, { description: '', qty: 1, price: 0, vinsText: '' }])}>Add line</Button>
        {badVins.length > 0 && <p className="mt-2 text-sm text-amber-700">Check these VINs, the check digit doesn&apos;t match: {badVins.join(', ')}</p>}
        {allVins.length > 0 && toAdd.length < allVins.length && <p className="mt-1 text-xs text-muted">{allVins.length - toAdd.length} of these VINs are already in Zarpe and won&apos;t be added twice.</p>}
      </div>
    </Modal>
  )
}

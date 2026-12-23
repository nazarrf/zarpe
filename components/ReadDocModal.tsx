'use client'

// AI document reader. Drop a BL, booking, invoice or title; the AI drafts what it
// found; the person ticks what to apply. Nothing is saved until they press Apply.
import { useMemo, useRef, useState } from 'react'
import { FileScan, Sparkles, AlertTriangle, CheckCircle2, CircleDashed } from 'lucide-react'
import { useStore } from '@/lib/store'
import { readDocument } from '@/lib/ai/client'
import type { DocDraft } from '@/lib/ai/schemas'
import { COST_LINES, line, type CostKey, type UnitCosts } from '@/lib/money'
import { fmtDate, usd } from '@/lib/format'
import type { DocKind, Unit } from '@/lib/types'
import { Button, Callout, Modal, cx } from './ui'

const DOC_LABEL: Record<DocDraft['doc_type'], string> = {
  bill_of_lading: 'Bill of Lading',
  booking: 'Booking confirmation',
  supplier_invoice: 'Supplier invoice',
  title: 'Title',
  dock_receipt: 'Dock receipt',
  other: 'Document',
}
const DOC_KIND: Record<DocDraft['doc_type'], DocKind> = {
  bill_of_lading: 'bl',
  booking: 'other',
  supplier_invoice: 'invoice',
  title: 'title',
  dock_receipt: 'other',
  other: 'other',
}

function Option({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
      <input type="checkbox" checked={checked} onChange={onChange} className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-brand-600" />
      <span>{label}</span>
    </label>
  )
}

const clean = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '')

/** Exact VIN first; otherwise a unique unit whose VIN ends with the same last 6 (a common way VINs are written on paperwork). */
function matchUnit(vin: string, units: Unit[]): Unit | null {
  const v = clean(vin)
  if (!v) return null
  const exact = units.find((u) => u.vin === v)
  if (exact) return exact
  if (v.length < 6) return null
  const tail = units.filter((u) => u.vin.endsWith(v.slice(-6)))
  return tail.length === 1 ? tail[0] : null
}

export function ReadDocModal() {
  const { data, api, setModal, run, openUnit, openShipment } = useStore()
  const [file, setFile] = useState<File | null>(null)
  const [draft, setDraft] = useState<DocDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const close = () => setModal(null)

  const units = data?.units ?? []
  const matches = useMemo(() => (draft ? draft.units.map((d) => ({ d, u: matchUnit(d.vin, units) })) : []), [draft, units])
  const matched = matches.filter((m) => m.u) as { d: DocDraft['units'][number]; u: Unit }[]
  const ref = draft?.bl_number || draft?.booking_number || null
  const existing = ref ? data?.shipments.find((s) => clean(s.ref) === clean(ref)) : undefined
  const isShipping = draft && ['bill_of_lading', 'booking', 'dock_receipt'].includes(draft.doc_type)
  const unitAmountKey: CostKey = draft?.doc_type === 'supplier_invoice' ? 'purchase' : 'freight'
  const hasUnitAmounts = matched.some((m) => m.d.amount !== null)
  const chargeTotal = (draft?.charges ?? []).reduce((a, c) => a + c.amount, 0)
  // Charges cover every unit on the document, found in Zarpe or not.
  const shareOf = Math.max(draft?.units.length ?? 0, matched.length, 1)

  const [opt, setOpt] = useState({ shipment: true, costs: true, charges: true, attach: true })
  const toggle = (k: keyof typeof opt) => setOpt((o) => ({ ...o, [k]: !o[k] }))

  async function pick(f: File | undefined | null) {
    if (!f) return
    setFile(f)
    setDraft(null)
    setError(null)
    setBusy(true)
    try {
      setDraft(await readDocument(f))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function apply() {
    if (!draft || !file) return
    const ids = matched.map((m) => m.u.id)
    const done = await run(async () => {
      const steps: string[] = []
      if (isShipping && ref && opt.shipment) {
        const fields = {
          carrier: draft.carrier,
          vessel: draft.vessel,
          origin_port: draft.port_of_loading,
          dest_port: draft.port_of_discharge,
          etd: draft.etd,
          eta: draft.eta,
          cutoff: draft.cutoff,
        }
        const set = Object.fromEntries(Object.entries(fields).filter(([, v]) => v)) as Partial<typeof fields>
        if (existing) {
          await api.updateShipment(existing.id, set)
          if (ids.length) await api.setUnitsShipment(ids, existing.id)
          steps.push(`updated ${existing.ref}`)
        } else {
          await api.createShipment(
            { ref, client: draft.consignee, carrier: null, vessel: null, origin_port: null, dest_port: null, etd: null, eta: null, cutoff: null, free_until: null, status: 'booked', notes: `Read from ${file.name}`, ...set },
            ids,
          )
          steps.push(`created shipment ${ref}`)
        }
      }
      const split = opt.charges && chargeTotal && matched.length ? draft.charges.map((c) => ({ kind: c.kind as CostKey, each: Math.round((c.amount / shareOf) * 100) / 100 })) : []
      if ((opt.costs && hasUnitAmounts) || split.length) {
        for (const { d, u } of matched) {
          const costs: UnitCosts = { ...(u.costs ?? {}) }
          const add = (k: CostKey, amt: number) => {
            const cur = line(u, k)
            costs[k] = { ...(costs[k] ?? {}), est: cur.est, act: Math.round(((costs[k]?.act ?? (k === 'purchase' ? cur.act : null) ?? 0) + amt) * 100) / 100 }
          }
          if (opt.costs && d.amount !== null) {
            if (unitAmountKey === 'purchase') costs.purchase = { ...(costs.purchase ?? {}), est: line(u, 'purchase').est, act: d.amount }
            else add(unitAmountKey, d.amount)
          }
          for (const s of split) add(s.kind, s.each)
          await api.updateUnit(u.id, { costs })
        }
        steps.push(`costs on ${matched.length} unit${matched.length === 1 ? '' : 's'}`)
      }
      if (opt.attach && ids.length) {
        for (const id of ids) await api.uploadDoc(id, file, DOC_KIND[draft.doc_type])
        steps.push(`file attached to ${ids.length}`)
      }
      return steps
    }, (s) => (s.length ? `Applied: ${s.join(', ')}` : 'Nothing to apply'))
    if (done) close()
  }

  const nothingToApply = !matched.length && !(isShipping && ref)

  return (
    <Modal
      title="Read a document with AI"
      subtitle="Bill of Lading, booking, supplier invoice or title. You check everything before it is saved."
      onClose={close}
      width="max-w-3xl"
      footer={
        draft ? (
          <>
            <Button variant="ghost" onClick={() => { setDraft(null); setFile(null) }}>Read another</Button>
            <Button variant="primary" icon={<CheckCircle2 className="h-4 w-4" />} onClick={apply} disabled={nothingToApply}>
              Apply
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={close}>Cancel</Button>
        )
      }
    >
      {!draft && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]) }}
          className={cx('flex flex-col items-center justify-center border border-dashed px-6 py-12 text-center', drag ? 'border-brand-600 bg-brand-50' : 'border-line')}
        >
          {busy ? (
            <>
              <Sparkles className="h-8 w-8 animate-pulse text-brand-600" />
              <p className="mt-3 font-mono text-sm uppercase tracking-wide text-brand-700">Reading {file?.name}…</p>
              <p className="mt-1 text-sm text-muted">This takes 10 to 40 seconds.</p>
            </>
          ) : (
            <>
              <FileScan className="h-8 w-8 text-brand-600" />
              <p className="mt-3 text-[15px] font-medium text-ink">Drop a PDF or photo here</p>
              <p className="mt-1 text-sm text-muted">The AI pulls out VINs, BL number, vessel, dates, ports and amounts.</p>
              <Button className="mt-4" variant="primary" onClick={() => input.current?.click()}>Choose file</Button>
              <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            </>
          )}
          {error && <div className="mt-4 w-full text-left"><Callout tone="rose">{error}</Callout></div>}
        </div>
      )}

      {draft && (
        <div className="space-y-5">
          <div className="border-l-2 border-route bg-brand-50 px-4 py-3">
            <div className="font-mono text-xs uppercase tracking-wider text-brand-700">{DOC_LABEL[draft.doc_type]}</div>
            <p className="mt-1 text-sm text-ink">{draft.summary}</p>
          </div>

          {draft.warnings.length > 0 && (
            <Callout tone="amber">
              <ul className="space-y-1">{draft.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </Callout>
          )}

          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {(
              [
                ['BL', draft.bl_number],
                ['Booking', draft.booking_number],
                ['Carrier', draft.carrier],
                ['Vessel', draft.vessel],
                ['From', draft.port_of_loading],
                ['To', draft.port_of_discharge],
                ['Cut-off', draft.cutoff && fmtDate(draft.cutoff)],
                ['ETD', draft.etd && fmtDate(draft.etd)],
                ['ETA', draft.eta && fmtDate(draft.eta)],
                ['Consignee', draft.consignee],
                ['Supplier', draft.supplier],
                ['Invoice', [draft.invoice_number, draft.invoice_date && fmtDate(draft.invoice_date)].filter(Boolean).join(', ')],
                ['Total', draft.total_amount !== null ? `${usd(draft.total_amount)}${draft.currency && draft.currency !== 'USD' ? ' ' + draft.currency : ''}` : null],
              ] as [string, string | null][]
            )
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-muted">{k}</dt>
                  <dd className="truncate font-mono text-ink">{v}</dd>
                </div>
              ))}
          </dl>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">
              Units on the document <span className="text-muted">{matched.length} of {draft.units.length} found in Zarpe</span>
            </h3>
            <div className="divide-y divide-line border border-line">
              {matches.map(({ d, u }, i) => (
                <div key={i} className="flex items-center gap-3 px-3 py-2 text-sm">
                  {u ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <CircleDashed className="h-4 w-4 shrink-0 text-amber-500" />}
                  {u ? (
                    <button className="font-vin text-ink hover:text-brand-700" onClick={() => openUnit(u.id)}>{u.vin}</button>
                  ) : (
                    <span className="font-vin text-ink">{clean(d.vin)}</span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-muted">{u ? [u.client, u.status.replace('_', ' ')].filter(Boolean).join(' · ') : 'Not in Zarpe yet. Import it first, then read the document again.'}</span>
                  {d.amount !== null && <span className="font-mono tabular-nums text-ink">{usd(d.amount)}</span>}
                </div>
              ))}
              {!draft.units.length && <div className="px-3 py-3 text-sm text-muted">No VINs found on this document.</div>}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">Apply</h3>
            <div className="space-y-2.5">
              {isShipping && ref && (
                <Option
                  checked={opt.shipment}
                  onChange={() => toggle('shipment')}
                  label={existing ? `Update shipment ${existing.ref} and put the ${matched.length} found units on it` : `Create shipment ${ref} with the ${matched.length} found units`}
                />
              )}
              {hasUnitAmounts && (
                <Option checked={opt.costs} onChange={() => toggle('costs')} label={`Save each unit's amount as its actual ${COST_LINES.find((c) => c.key === unitAmountKey)!.en.toLowerCase()}`} />
              )}
              {chargeTotal > 0 && matched.length > 0 && (
                <Option checked={opt.charges} onChange={() => toggle('charges')} label={`Add ${usd(chargeTotal / shareOf)} of charges to each found unit (${usd(chargeTotal)} split across the ${shareOf} units on the document)`} />
              )}
              {matched.length > 0 && (
                <Option checked={opt.attach} onChange={() => toggle('attach')} label={`Attach ${file?.name} to the ${matched.length} units as ${DOC_KIND[draft.doc_type] === 'bl' ? 'their BL' : DOC_KIND[draft.doc_type]}`} />
              )}
              {existing && (
                <button className="text-xs text-brand-700 hover:underline" onClick={() => openShipment(existing.id)}>Open {existing.ref}</button>
              )}
              {nothingToApply && (
                <p className="flex items-center gap-2 text-sm text-muted"><AlertTriangle className="h-4 w-4 text-amber-500" /> None of these units are in Zarpe yet, so there is nothing to apply.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}

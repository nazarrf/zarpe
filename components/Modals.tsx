'use client'

import { useMemo, useState } from 'react'
import readXlsxFile, { readSheetNames } from 'read-excel-file'
import { format, subDays } from 'date-fns'
import { FileSpreadsheet } from 'lucide-react'
import { useStore } from '@/lib/store'
import { DEFAULT_IMPORT_KINDS, parsePagos, pickSheet, type ImportResult } from '@/lib/importPagos'
import { KINDS, STATUSES, statusInfo } from '@/lib/labels'
import { num } from '@/lib/format'
import type { SetStatusResult, ShipmentInput } from '@/lib/api'
import type { Status, UnitKind } from '@/lib/types'
import { Button, Callout, Field, Input, Modal, Select, Textarea, cx } from './ui'
import { ShipmentForm, emptyShipment } from './ShipmentForm'

// ── Import purchase sheet ────────────────────────────────────────────────
export function ImportModal() {
  const { data, api, run, setModal } = useStore()
  const close = () => setModal(null)
  const [file, setFile] = useState<File | null>(null)
  const [sheets, setSheets] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const [res, setRes] = useState<ImportResult | null>(null)
  const [kinds, setKinds] = useState<Set<UnitKind>>(new Set(DEFAULT_IMPORT_KINDS))
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(0)
  const [err, setErr] = useState<string | null>(null)

  async function read(f: File, name?: string) {
    setErr(null)
    setRes(null)
    try {
      const names = await readSheetNames(f)
      const pick = name ?? pickSheet(names)
      setSheets(names)
      setSheet(pick)
      setRes(parsePagos((await readXlsxFile(f, { sheet: pick })) as never))
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const picked = useMemo(() => (res ? res.units.filter((u) => kinds.has(u.kind)) : []), [res, kinds])
  const summary = useMemo(() => {
    if (!res) return null
    const have = new Set((data?.units ?? []).map((u) => u.vin))
    const byKind: Record<string, number> = {}
    for (const u of res.units) byKind[u.kind] = (byKind[u.kind] ?? 0) + 1
    return {
      fresh: picked.filter((u) => !have.has(u.vin)).length,
      issues: picked.filter((u) => u.issues.length > 0).length,
      freight: res.skipped.filter((s) => s.reason === 'freight').length,
      noIds: res.skipped.filter((s) => s.reason === 'no_ids'),
      byKind: Object.entries(byKind).sort((a, b) => b[1] - a[1]) as [UnitKind, number][],
    }
  }, [res, data, picked])

  async function go() {
    setBusy(true)
    const r = await run(() => api.importUnits(picked, setDone), `Imported ${num(picked.length)} units`)
    setBusy(false)
    if (r !== undefined) close()
  }

  return (
    <Modal
      title="Import purchase sheet"
      subtitle="PAGOS A PROVEEDOR (.xlsx). Re-importing updates details and never resets statuses."
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!picked.length} onClick={go}>
            {busy ? `Importing ${num(done)}/${num(picked.length)}` : `Import ${num(picked.length)} units`}
          </Button>
        </>
      }
    >
      <label className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-line px-4 py-6 text-center hover:border-brand-300 hover:bg-brand-50/30">
        <FileSpreadsheet className="h-7 w-7 text-slate-400" />
        <span className="mt-2 text-sm font-medium text-ink">{file ? file.name : 'Choose your .xlsx file'}</span>
        <span className="text-xs text-muted">{file ? 'Click to pick a different file' : 'The export tab is detected automatically'}</span>
        <input
          type="file"
          accept=".xlsx"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null
            setFile(f)
            if (f) read(f)
          }}
        />
      </label>

      {sheets.length > 1 && file && (
        <Field label="Tab" className="mt-4">
          <Select value={sheet} onChange={(e) => read(file, e.target.value)}>
            {sheets.map((s) => <option key={s} value={s}>{s.trim()}</option>)}
          </Select>
        </Field>
      )}

      {res?.error && <div className="mt-4"><Callout tone="rose">{res.error}</Callout></div>}
      {err && <div className="mt-4"><Callout tone="rose">{err}</Callout></div>}

      {res && summary && !res.error && (
        <div className="mt-5 space-y-4">
          <div>
            <p className="mb-2 text-[13px] font-medium text-ink">What to track</p>
            <div className="grid grid-cols-2 gap-2">
              {summary.byKind.map(([k, n]) => (
                <label key={k} className={cx('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm', kinds.has(k) ? 'border-brand-200 bg-brand-50/50' : 'border-line')}>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand-600"
                    checked={kinds.has(k)}
                    onChange={() =>
                      setKinds((s) => {
                        const x = new Set(s)
                        x.has(k) ? x.delete(k) : x.add(k)
                        return x
                      })
                    }
                  />
                  <span className="flex-1 text-ink">{KINDS[k].en}</span>
                  <span className="tabular-nums text-muted">{n}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 divide-x divide-line rounded-xl border border-line text-center">
            <Mini label="Will import" value={picked.length} />
            <Mini label="New" value={summary.fresh} />
            <Mini label="Need fixing" value={summary.issues} bad={summary.issues > 0} />
          </div>
          <p className="text-xs text-muted">
            Skipped {summary.freight} freight payments{summary.noIds.length > 0 && ` and ${summary.noIds.length} rows with no VIN or serial`}.
          </p>
        </div>
      )}
    </Modal>
  )
}

function Mini({ label, value, bad }: { label: string; value: number; bad?: boolean }) {
  return (
    <div className="px-2 py-3">
      <div className="text-xs text-muted">{label}</div>
      <div className={cx('mt-0.5 text-xl font-semibold tabular-nums', bad ? 'text-rose-600' : 'text-ink')}>{num(value)}</div>
    </div>
  )
}

// ── Update by VIN (paste from a BL, email or carrier report) ─────────────
export function VinsModal() {
  const { api, run, setModal } = useStore()
  const close = () => setModal(null)
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Status>('shipped')
  const [note, setNote] = useState('')
  const [res, setRes] = useState<SetStatusResult | null>(null)
  const [busy, setBusy] = useState(false)
  const vins = [...new Set(text.toUpperCase().split(/[^A-Z0-9]+/).filter((t) => t.length >= 6))]

  async function apply() {
    setBusy(true)
    const r = await run(() => api.setStatus(status, note, { vins }), (r) => `${r.updated} unit${r.updated === 1 ? '' : 's'} → ${statusInfo(status).en}`)
    if (r) setRes(r)
    setBusy(false)
  }

  return (
    <Modal
      title="Update by VIN"
      subtitle="Paste VINs from a Bill of Lading, email or carrier report. Full VINs or the last 6 both work."
      onClose={close}
      footer={
        <>
          <Button onClick={close}>{res ? 'Done' : 'Cancel'}</Button>
          <Button variant="primary" loading={busy} disabled={!vins.length} onClick={apply}>
            Update {vins.length || ''} VIN{vins.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    >
      <Textarea
        className="h-40 font-vin"
        placeholder={'1UYVS2535FU376923\n1GRAA0626EB710581\n376919'}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setRes(null)
        }}
      />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label="Mark as">
          <Select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.en}</option>)}
          </Select>
        </Field>
        <Field label="Note">
          <Input placeholder="BL #, booking, truck…" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      {res && (
        <div className="mt-4 space-y-2 rounded-xl border border-line p-3 text-sm">
          <p className="font-medium text-emerald-700">
            {res.updated} updated{res.matched > res.updated && ` · ${res.matched - res.updated} already had that status`}
          </p>
          {res.not_found.length > 0 && <p className="break-all text-rose-700"><span className="font-medium">Not found:</span> <span className="font-vin">{res.not_found.join(', ')}</span></p>}
          {res.ambiguous.length > 0 && <p className="break-all text-amber-800"><span className="font-medium">Matches more than one unit (use the full VIN):</span> <span className="font-vin">{res.ambiguous.join(', ')}</span></p>}
        </div>
      )}
    </Modal>
  )
}

// ── One-time status clean-up for older units ─────────────────────────────
export function CleanupModal() {
  const { data, api, run, setModal } = useStore()
  const close = () => setModal(null)
  const [before, setBefore] = useState(format(subDays(new Date(), 45), 'yyyy-MM-dd'))
  const [to, setTo] = useState<Status>('delivered')
  const [busy, setBusy] = useState(false)
  const ids = useMemo(
    () => (data?.units ?? []).filter((u) => u.status === 'purchased' && u.purchase_date && u.purchase_date <= before).map((u) => u.id),
    [data, before],
  )
  const left = (data?.units ?? []).filter((u) => u.status === 'purchased').length - ids.length

  async function go() {
    setBusy(true)
    const r = await run(() => api.setStatus(to, 'Status clean-up', { ids }), (r) => `${num(r.updated)} units → ${statusInfo(to).en}`)
    setBusy(false)
    if (r) close()
  }

  return (
    <Modal
      title="Clean up statuses"
      subtitle="Everything imported starts as Purchased. Move the older units forward in one step; you can still change any unit afterward."
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!ids.length} onClick={go}>
            Update {num(ids.length)} units
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Purchased on or before">
          <Input type="date" value={before} onChange={(e) => setBefore(e.target.value)} />
        </Field>
        <Field label="Mark them as">
          <Select value={to} onChange={(e) => setTo(e.target.value as Status)}>
            {STATUSES.filter((s) => s.key !== 'purchased').map((s) => <option key={s.key} value={s.key}>{s.en}</option>)}
          </Select>
        </Field>
      </div>
      <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
        <b className="text-ink">{num(ids.length)}</b> units still at Purchased were bought on or before {format(new Date(before + 'T12:00:00'), 'MMM d, yyyy')}.
        <br />
        <b className="text-ink">{num(left)}</b> newer units stay at Purchased.
      </div>
    </Modal>
  )
}

// ── Shipments ────────────────────────────────────────────────────────────
export function NewShipmentModal({ unitIds, onDone }: { unitIds: string[]; onDone?: () => void }) {
  const { data, api, run, setModal, clients, openShipment } = useStore()
  const close = () => setModal(null)
  const units = (data?.units ?? []).filter((u) => unitIds.includes(u.id))
  const sameClient = units.length && units.every((u) => u.client === units[0].client) ? units[0].client : null
  const samePort = units.length && units.every((u) => u.port === units[0].port) ? units[0].port : null
  const [form, setForm] = useState<ShipmentInput>({ ...emptyShipment(sameClient), origin_port: samePort })
  const [busy, setBusy] = useState(false)
  const dup = data?.shipments.some((s) => s.ref.toUpperCase() === form.ref.trim().toUpperCase())

  async function create() {
    setBusy(true)
    const id = await run(() => api.createShipment({ ...form, ref: form.ref.trim() }, unitIds), `Shipment ${form.ref.trim()} created`)
    setBusy(false)
    if (id) {
      onDone?.()
      close()
      openShipment(id)
    }
  }

  return (
    <Modal
      title="New shipment"
      subtitle={units.length ? `${units.length} unit${units.length === 1 ? '' : 's'} will be added` : 'You can add units after creating it.'}
      onClose={close}
      width="max-w-xl"
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!form.ref.trim() || dup} onClick={create}>
            Create shipment
          </Button>
        </>
      }
    >
      <ShipmentForm value={form} onChange={setForm} clients={clients.map((c) => c.name)} />
      {dup && <p className="mt-2 text-sm text-rose-600">A shipment with this number already exists.</p>}
    </Modal>
  )
}

export function AddToShipmentModal({ unitIds, onDone }: { unitIds: string[]; onDone?: () => void }) {
  const { data, api, run, setModal } = useStore()
  const close = () => setModal(null)
  const open = (data?.shipments ?? []).filter((s) => s.status !== 'arrived')
  const [id, setId] = useState(open[0]?.id ?? '')

  return (
    <Modal
      title="Add to shipment"
      subtitle={`${unitIds.length} unit${unitIds.length === 1 ? '' : 's'} selected`}
      onClose={close}
      footer={
        <>
          <Button onClick={() => setModal({ type: 'newShipment', unitIds, onDone })}>New shipment instead</Button>
          <Button variant="primary" disabled={!id} onClick={() => run(() => api.setUnitsShipment(unitIds, id), `${unitIds.length} added to shipment`).then((r) => (r !== undefined && onDone?.(), close()))}>
            Add
          </Button>
        </>
      }
    >
      {open.length === 0 ? (
        <p className="text-sm text-muted">No open shipments yet.</p>
      ) : (
        <Field label="Shipment">
          <Select value={id} onChange={(e) => setId(e.target.value)}>
            {open.map((s) => (
              <option key={s.id} value={s.id}>
                {s.ref}
                {s.client ? ` · ${s.client}` : ''}
                {s.dest_port ? ` → ${s.dest_port}` : ''}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </Modal>
  )
}

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Check, Copy, FileText, Image as ImageIcon, Trash2, UploadCloud, ChevronDown, Ship, ExternalLink, CircleAlert, CircleCheck, Circle } from 'lucide-react'
import { useStore } from '@/lib/store'
import { DOC_KINDS, FLOW, ISSUES, KINDS, STATUSES, statusInfo } from '@/lib/labels'
import { daysInStatus, displayVin, fmtDate, usd } from '@/lib/format'
import { isVinShaped, normId, vinCheckDigitOk } from '@/lib/vin'
import { COST_LINES, line, totals, type CostKey, type UnitCosts } from '@/lib/money'
import { proofFor } from '@/lib/proof'
import type { DocKind, Issue, Status, UnitDoc, UnitEvent } from '@/lib/types'
import { Button, Callout, Drawer, Input, Menu, MenuItem, Select, StatusBadge, Tabs, Textarea, cx } from './ui'

type Tab = 'overview' | 'money' | 'history' | 'docs'

export function UnitDrawer({ unitId }: { unitId: string }) {
  const { unitsById, openUnit } = useStore()
  const u = unitsById.get(unitId)
  const [tab, setTab] = useState<Tab>('overview')
  const [copied, setCopied] = useState(false)
  if (!u) return null

  return (
    <Drawer
      onClose={() => openUnit(null)}
      title={
        <span className="flex items-center gap-2">
          <span className="font-vin">{displayVin(u)}</span>
          {u.id_kind !== 'none' && (
            <button
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-ink"
              aria-label="Copy VIN"
              onClick={() => {
                navigator.clipboard?.writeText(u.vin)
                setCopied(true)
                setTimeout(() => setCopied(false), 1200)
              }}
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </button>
          )}
        </span>
      }
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge status={u.status} />
          <span>{[KINDS[u.kind].en, u.client].filter(Boolean).join(' · ')}</span>
        </span>
      }
    >
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'overview', label: 'Overview' },
          { key: 'money', label: 'Cost & margin' },
          { key: 'history', label: 'History' },
          { key: 'docs', label: 'Documents' },
        ]}
      />
      <div className="p-5">
        {tab === 'overview' && <Overview unitId={unitId} onDocs={() => setTab('docs')} />}
        {tab === 'money' && <Money unitId={unitId} />}
        {tab === 'history' && <History unitId={unitId} />}
        {tab === 'docs' && <Docs unitId={unitId} />}
      </div>
    </Drawer>
  )
}

function Overview({ unitId, onDocs }: { unitId: string; onDocs?: () => void }) {
  const { unitsById, shipmentsById, data, api, run, openShipment } = useStore()
  const u = unitsById.get(unitId)!
  const [note, setNote] = useState('')
  const [vin, setVin] = useState(u.id_kind === 'none' ? '' : u.vin)
  const idx = FLOW.indexOf(u.status)
  const next = idx >= 0 && idx < FLOW.length - 1 ? FLOW[idx + 1] : null
  const sh = u.shipment_id ? shipmentsById.get(u.shipment_id) : undefined

  const setStatus = (s: Status) => run(() => api.setStatus(s, note, { ids: [u.id] }), `Marked ${statusInfo(s).en}`).then(() => setNote(''))

  const fixable = u.issues.some((i) => ['vin_check', 'vin_length', 'missing_vin'].includes(i))
  const newVin = normId(vin)
  const check = isVinShaped(newVin) ? vinCheckDigitOk(newVin) : false
  const duplicate = newVin !== u.vin && data?.units.some((x) => x.vin === newVin)
  function saveVin() {
    const keep = u.issues.filter((i) => !['vin_check', 'vin_length', 'missing_vin'].includes(i))
    const issues: Issue[] = check === false && isVinShaped(newVin) ? [...keep, 'vin_check'] : keep
    run(() => api.updateUnit(u.id, { vin: newVin, id_kind: 'vin', issues }), 'VIN updated')
  }

  const rows: [string, React.ReactNode][] = [
    ['Description', u.description],
    ['Client', u.client],
    ['Supplier', u.supplier],
    ['Purchased', fmtDate(u.purchase_date)],
    ['Cost (approx.)', u.cost !== null ? usd(u.cost) : null],
    ['Margin', (() => { const t = totals(u); return t.margin === null ? null : <span className={t.margin < 0 ? 'text-rose-700' : 'text-emerald-700'}>{usd(t.margin)}{t.complete ? '' : ' (estimate)'}</span> })()],
    ['Port of loading', u.port],
    ['Forwarder', u.forwarder],
    ['Invoice', u.invoice],
    ['Days in status', `${daysInStatus(u)} days`],
    ['Sheet row', u.source_row ? `Row ${u.source_row}` : null],
  ]

  return (
    <div className="space-y-6">
      {/* Progress */}
      <div>
        <div className="flex items-center">
          {FLOW.map((s, i) => {
            const done = idx >= i
            return (
              <div key={s} className="flex flex-1 items-center last:flex-none">
                <div
                  title={statusInfo(s).en}
                  className={cx(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                    done ? 'bg-brand-600 text-onbrand' : 'border border-line bg-panel text-slate-400',
                    idx === i && 'ring-4 ring-brand-100',
                  )}
                >
                  {done && idx > i ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </div>
                {i < FLOW.length - 1 && <div className={cx('h-0.5 flex-1', idx > i ? 'bg-brand-600' : 'bg-line')} />}
              </div>
            )
          })}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-muted">
          {FLOW.map((s) => (
            <span key={s} className="w-12 text-center first:text-left last:text-right">{statusInfo(s).en}</span>
          ))}
        </div>
        {u.status === 'on_hold' && <p className="mt-2 text-sm font-medium text-rose-700">This unit is on hold.</p>}
      </div>

      {/* Move */}
      <div className="rounded-xl border border-line p-3">
        <Input placeholder="Note for this change (BL #, truck, who called…)" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="mt-2 flex flex-wrap gap-2">
          {next && (
            <Button variant="primary" onClick={() => setStatus(next)}>
              Mark as {statusInfo(next).en}
            </Button>
          )}
          <Menu button={(open) => <Button onClick={open}>Other status <ChevronDown className="h-4 w-4" /></Button>}>
            {(close) =>
              STATUSES.filter((s) => s.key !== u.status).map((s) => (
                <MenuItem key={s.key} onClick={() => (close(), setStatus(s.key))} icon={<span className={cx('h-2 w-2 rounded-full', s.dot)} />}>
                  {s.en}
                </MenuItem>
              ))
            }
          </Menu>
        </div>
      </div>

      {u.issues.length > 0 && (
        <Callout tone="rose">
          {u.issues.map((i) => (
            <p key={i}>{ISSUES[i]}</p>
          ))}
          {fixable && (
            <div className="mt-2 space-y-1.5">
              <div className="flex gap-2">
                <Input className="font-vin" placeholder="Correct VIN" value={vin} onChange={(e) => setVin(e.target.value)} />
                <Button variant="primary" disabled={newVin.length < 6 || newVin === u.vin || duplicate} onClick={saveVin}>
                  Save
                </Button>
              </div>
              {newVin.length === 17 && newVin !== u.vin && (
                <p className={cx('text-xs font-medium', duplicate || check === false ? 'text-rose-700' : 'text-emerald-700')}>
                  {duplicate ? 'Another unit already has this VIN.' : check === false ? 'This VIN still fails the check digit.' : 'Check digit OK.'}
                </p>
              )}
            </div>
          )}
        </Callout>
      )}

      <Paperwork unitId={unitId} onDocs={onDocs} />

      {/* Shipment */}
      <div>
        <h3 className="mb-2 text-[13px] font-semibold text-ink">Shipment</h3>
        <div className="flex gap-2">
          <Select
            className="flex-1"
            value={u.shipment_id ?? ''}
            onChange={(e) => run(() => api.setUnitsShipment([u.id], e.target.value || null), e.target.value ? 'Added to shipment' : 'Removed from shipment')}
          >
            <option value="">Not in a shipment</option>
            {data?.shipments.map((s) => (
              <option key={s.id} value={s.id}>
                {s.ref}
                {s.client ? ` · ${s.client}` : ''}
              </option>
            ))}
          </Select>
          {sh && (
            <Button icon={<Ship className="h-4 w-4" />} onClick={() => openShipment(sh.id)}>
              Open
            </Button>
          )}
        </div>
        {sh && (
          <p className="mt-1.5 text-xs text-muted">
            {[sh.vessel, sh.dest_port && `to ${sh.dest_port}`, sh.eta && `ETA ${fmtDate(sh.eta, 'MMM d')}`].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-[8.5rem_1fr] gap-x-3 gap-y-2.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="min-w-0 break-words text-ink">{v ?? '—'}</dd>
          </div>
        ))}
      </dl>

      <div>
        <h3 className="mb-2 text-[13px] font-semibold text-ink">Notes</h3>
        <Textarea
          className="h-24"
          defaultValue={u.notes ?? ''}
          placeholder="Anything about this unit — only your team sees this."
          onBlur={(e) => e.target.value !== (u.notes ?? '') && run(() => api.updateUnit(u.id, { notes: e.target.value || null }), 'Notes saved')}
        />
      </div>

      {u.id_kind === 'none' && (
        <button
          className="text-sm text-rose-600 hover:underline"
          onClick={() => confirm('Delete this placeholder unit?') && run(() => api.deleteUnit(u.id), 'Unit deleted')}
        >
          Delete this placeholder unit
        </button>
      )}
    </div>
  )
}

function History({ unitId }: { unitId: string }) {
  const { api, data, unitsById } = useStore()
  const [events, setEvents] = useState<UnitEvent[] | null>(null)
  const status = unitsById.get(unitId)?.status
  useEffect(() => {
    api.unitEvents(unitId).then(setEvents).catch(() => setEvents([]))
  }, [api, unitId, status])
  const who = (id: string | null) => data?.members.find((m) => m.user_id === id)?.email?.split('@')[0]
  if (!events) return <p className="text-sm text-muted">Loading…</p>
  return (
    <ol className="relative space-y-5 border-l border-line pl-5">
      {events.map((e) => (
        <li key={e.id} className="relative">
          <span className={cx('absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-panel', statusInfo(e.status).dot)} />
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={e.status} />
            <span className="text-xs text-muted">{format(parseISO(e.created_at), 'MMM d, yyyy · h:mm a')}</span>
          </div>
          {(e.note || who(e.user_id)) && (
            <p className="mt-1 text-sm text-slate-700">
              {e.note}
              {who(e.user_id) && <span className="text-muted">{e.note ? ' · ' : ''}by {who(e.user_id)}</span>}
            </p>
          )}
        </li>
      ))}
    </ol>
  )
}

function Docs({ unitId }: { unitId: string }) {
  const { api, toast, reload } = useStore()
  const [docs, setDocs] = useState<UnitDoc[] | null>(null)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [kind, setKind] = useState<DocKind>('photo')
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const d = await api.listDocs(unitId)
    setDocs(d)
    const t: Record<string, string> = {}
    for (const doc of d.filter((x) => /\.(jpe?g|png|webp|gif|heic)$/i.test(x.name)).slice(0, 12)) t[doc.id] = await api.docUrl(doc.path).catch(() => '')
    setThumbs(t)
  }, [api, unitId])

  useEffect(() => {
    load().catch((e) => toast(e.message, 'error'))
  }, [load, toast])

  async function upload(files: FileList | File[]) {
    setBusy(true)
    try {
      for (const f of Array.from(files)) {
        if (f.size > 25 * 1024 * 1024) throw new Error(`${f.name} is over 25 MB`)
        const k: DocKind = f.type.startsWith('image/') && kind === 'other' ? 'photo' : kind
        await api.uploadDoc(unitId, f, k)
      }
      toast(`${Array.from(files).length} file${Array.from(files).length === 1 ? '' : 's'} uploaded`)
      await load()
      await reload()
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    setBusy(false)
  }

  async function open(d: UnitDoc) {
    try {
      window.open(await api.docUrl(d.path), '_blank', 'noopener')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          if (e.dataTransfer.files.length) upload(e.dataTransfer.files)
        }}
        className={cx('rounded-xl border-2 border-dashed p-5 text-center transition-colors', drag ? 'border-brand-500 bg-brand-50' : 'border-line')}
      >
        <UploadCloud className="mx-auto h-6 w-6 text-slate-400" />
        <p className="mt-2 text-sm text-ink">Drop files here, or</p>
        <div className="mt-2 flex items-center justify-center gap-2">
          <Select className="w-40" value={kind} onChange={(e) => setKind(e.target.value as DocKind)} aria-label="Document type">
            {DOC_KINDS.map((k) => <option key={k.key} value={k.key}>{k.en}</option>)}
          </Select>
          <Button variant="primary" loading={busy} onClick={() => input.current?.click()}>
            Choose files
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted">Titles, Bills of Lading, photos, invoices · up to 25 MB each · only your team can see them</p>
        <input ref={input} type="file" multiple hidden accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" onChange={(e) => e.target.files && upload(e.target.files)} />
      </div>

      {docs === null ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : docs.length === 0 ? (
        <p className="text-center text-sm text-muted">No documents yet.</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-3 py-2.5">
              {thumbs[d.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumbs[d.id]} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                  {d.kind === 'photo' ? <ImageIcon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                </span>
              )}
              <button onClick={() => open(d)} className="min-w-0 flex-1 text-left">
                <div className="truncate text-sm font-medium text-ink hover:underline">{d.name}</div>
                <div className="text-xs text-muted">
                  {DOC_KINDS.find((k) => k.key === d.kind)?.en} · {d.size ? `${Math.max(1, Math.round(d.size / 1024))} KB · ` : ''}
                  {fmtDate(d.created_at, 'MMM d, yyyy')}
                </div>
              </button>
              <button onClick={() => open(d)} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink" aria-label="Open">
                <ExternalLink className="h-4 w-4" />
              </button>
              <button
                onClick={async () => {
                  if (!confirm(`Delete ${d.name}?`)) return
                  try {
                    await api.deleteDoc(d)
                    await load()
                    await reload()
                  } catch (e) {
                    toast((e as Error).message, 'error')
                  }
                }}
                className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label="Delete"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The papers this unit's status calls for, ticked off from its documents. */
function Paperwork({ unitId, onDocs }: { unitId: string; onDocs?: () => void }) {
  const { unitsById, data } = useStore()
  const u = unitsById.get(unitId)!
  const items = proofFor(u, data?.docKinds[unitId])
  return (
    <div>
      <h3 className="mb-2 text-[13px] font-semibold text-ink">Paperwork</h3>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {items.map((p) => (
          <li key={p.kind} className="flex items-start gap-3 px-3 py-2.5">
            {p.have ? (
              <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : p.needed ? (
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            ) : (
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink">
                {p.en}{' '}
                <span className={cx('text-xs', p.have ? 'text-emerald-700' : p.needed ? 'font-semibold text-rose-700' : 'text-muted')}>
                  {p.have ? 'on file' : p.needed ? 'missing' : 'not needed yet'}
                </span>
              </p>
              {!p.have && p.needed && <p className="mt-0.5 text-xs text-muted">{p.why}</p>}
            </div>
            {!p.have && onDocs && (
              <button onClick={onDocs} className="shrink-0 text-xs font-semibold text-brand-700 hover:underline">
                Upload
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Estimate and actual per cost line, sale price, and the margin that falls out. */
function Money({ unitId }: { unitId: string }) {
  const { unitsById, api, run } = useStore()
  const u = unitsById.get(unitId)!
  const t = totals(u)

  function saveLine(k: CostKey, field: 'est' | 'act', raw: string) {
    const v = raw.trim() === '' ? null : Number(raw.replace(/[^0-9.-]/g, ''))
    if (v !== null && Number.isNaN(v)) return
    const cur = line(u, k)
    if ((cur[field] ?? null) === v) return
    const costs: UnitCosts = { ...(u.costs ?? {}), [k]: { ...(u.costs?.[k] ?? {}), [field]: v } }
    run(() => api.updateUnit(u.id, { costs }), 'Cost saved')
  }
  function saveSale(raw: string) {
    const v = raw.trim() === '' ? null : Number(raw.replace(/[^0-9.-]/g, ''))
    if (v !== null && Number.isNaN(v)) return
    if ((u.sale_price ?? null) === v) return
    run(() => api.updateUnit(u.id, { sale_price: v }), 'Sale price saved')
  }
  const money = (x: number | null) => (x === null ? '' : String(x))

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-3">
        <Figure label="Sold for" value={t.sale === null ? '—' : usd(t.sale)} />
        <Figure label={t.complete ? 'Total cost' : 'Cost so far'} value={t.hasAny ? usd(t.best) : '—'} />
        <Figure
          label="Margin"
          value={t.margin === null ? '—' : usd(t.margin)}
          tone={t.margin === null ? undefined : t.margin < 0 ? 'bad' : 'good'}
          note={t.margin !== null && t.sale ? `${Math.round((t.margin / t.sale) * 100)}%${t.complete ? '' : ', with estimates'}` : undefined}
        />
      </div>

      <div>
        <label className="mb-1 block text-[13px] font-semibold text-ink" htmlFor={`sale-${u.id}`}>Sale price to the client</label>
        <Input id={`sale-${u.id}`} inputMode="decimal" key={`sale-${u.sale_price ?? ''}`} defaultValue={money(u.sale_price ?? null)} placeholder="$" onBlur={(e) => saveSale(e.target.value)} />
      </div>

      <div>
        <div className="mb-2 grid grid-cols-[1fr_7rem_7rem] gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
          <span>Cost</span>
          <span>Estimate</span>
          <span>Actual</span>
        </div>
        <div className="space-y-2">
          {COST_LINES.map((c) => {
            const l = line(u, c.key)
            const off = l.est !== null && l.act !== null && l.act > l.est
            return (
              <div key={c.key} className="grid grid-cols-[1fr_7rem_7rem] items-center gap-2">
                <span className="text-sm text-ink">{c.en}</span>
                <Input inputMode="decimal" aria-label={`${c.en} estimate`} key={`e-${c.key}-${l.est ?? ''}`} defaultValue={money(l.est)} placeholder="—" onBlur={(e) => saveLine(c.key, 'est', e.target.value)} />
                <Input
                  inputMode="decimal"
                  aria-label={`${c.en} actual`}
                  key={`a-${c.key}-${l.act ?? ''}`}
                  defaultValue={money(l.act)}
                  placeholder="—"
                  className={off ? 'border-rose-200 text-rose-700' : undefined}
                  onBlur={(e) => saveLine(c.key, 'act', e.target.value)}
                />
              </div>
            )
          })}
          <div className="grid grid-cols-[1fr_7rem_7rem] gap-2 border-t border-line pt-2 text-sm font-semibold text-ink">
            <span>Total</span>
            <span className="px-3 tabular">{t.est ? usd(t.est) : '—'}</span>
            <span className={cx('px-3 tabular', t.act > t.est && t.est > 0 && 'text-rose-700')}>{t.act ? usd(t.act) : '—'}</span>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">Put in an estimate when you buy, and the actual when the invoice comes. Red means it came in over the estimate. Only your team sees these numbers.</p>
      </div>
    </div>
  )
}

function Figure({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={cx('mt-1 font-serif text-[24px] italic leading-none', tone === 'bad' ? 'text-rose-700' : tone === 'good' ? 'text-emerald-700' : 'text-ink')}>{value}</p>
      {note && <p className="mt-1 text-[11px] text-muted">{note}</p>}
    </div>
  )
}

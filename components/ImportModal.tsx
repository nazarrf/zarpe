'use client'

import { useMemo, useState } from 'react'
import readXlsxFile, { readSheetNames } from 'read-excel-file'
import { FileSpreadsheet } from 'lucide-react'
import { useStore } from '@/lib/store'
import { DEFAULT_IMPORT_KINDS, parsePagos, pickSheet, type ImportResult } from '@/lib/importPagos'
import { FIELDS, detectHeader, guessMapping, parseCsv, parseGeneric, type Cell, type Field, type Mapping } from '@/lib/importGeneric'
import { KINDS } from '@/lib/labels'
import { num } from '@/lib/format'
import type { UnitKind } from '@/lib/types'
import { Button, Callout, Field as FormField, Modal, Select, cx } from './ui'

/**
 * Import units from a spreadsheet. The JES "PAGOS A PROVEEDOR" layout is read as is;
 * any other sheet goes through column matching.
 */
export function ImportModal() {
  const { data, api, run, setModal } = useStore()
  const close = () => setModal(null)
  const [file, setFile] = useState<File | null>(null)
  const [sheets, setSheets] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const [rows, setRows] = useState<Cell[][] | null>(null)
  const [pagos, setPagos] = useState<ImportResult | null>(null)
  const [cols, setCols] = useState<{ header: number; cols: string[] } | null>(null)
  const [map, setMap] = useState<Mapping>({})
  const [fallback, setFallback] = useState<UnitKind>('trailer')
  const [kinds, setKinds] = useState<Set<UnitKind>>(new Set(DEFAULT_IMPORT_KINDS))
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(0)
  const [err, setErr] = useState<string | null>(null)

  async function read(f: File, name?: string) {
    setErr(null)
    setRows(null)
    setPagos(null)
    setCols(null)
    try {
      let r: Cell[][]
      if (/\.(csv|txt)$/i.test(f.name)) {
        r = parseCsv(await f.text())
        setSheets([])
      } else {
        const names = await readSheetNames(f)
        const pick = name ?? pickSheet(names)
        setSheets(names)
        setSheet(pick)
        r = (await readXlsxFile(f, { sheet: pick })) as Cell[][]
      }
      setRows(r)
      const p = parsePagos(r as never)
      if (!p.error) return setPagos(p)
      const h = detectHeader(r)
      setCols(h)
      setMap(guessMapping(h.cols))
    } catch (e) {
      setErr(`Could not read this file. ${(e as Error).message}`)
    }
  }

  const res = useMemo(() => pagos ?? (rows && cols ? parseGeneric(rows, cols.header, map, fallback) : null), [pagos, rows, cols, map, fallback])
  const picked = useMemo(() => (res ? (pagos ? res.units.filter((u) => kinds.has(u.kind)) : res.units) : []), [res, pagos, kinds])
  const summary = useMemo(() => {
    if (!res) return null
    const have = new Set((data?.units ?? []).map((u) => u.vin))
    const byKind: Record<string, number> = {}
    for (const u of res.units) byKind[u.kind] = (byKind[u.kind] ?? 0) + 1
    return {
      fresh: picked.filter((u) => !have.has(u.vin)).length,
      issues: picked.filter((u) => u.issues.length > 0).length,
      freight: res.skipped.filter((s) => s.reason === 'freight').length,
      noIds: res.skipped.filter((s) => s.reason === 'no_ids').length,
      byKind: Object.entries(byKind).sort((a, b) => b[1] - a[1]) as [UnitKind, number][],
    }
  }, [res, data, picked])

  async function go() {
    setBusy(true)
    const r = await run(() => api.importUnits(picked, setDone), `Imported ${num(picked.length)} units`)
    setBusy(false)
    if (r !== undefined) close()
  }

  const sample = (f: Field) => {
    const i = map[f]
    if (i === undefined || !rows || !cols) return ''
    for (let r = cols.header + 1; r < Math.min(rows.length, cols.header + 30); r++) {
      const v = rows[r]?.[i]
      if (v !== null && v !== undefined && v !== '') return v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 40)
    }
    return ''
  }

  return (
    <Modal
      title="Import units"
      subtitle="Excel (.xlsx) or CSV. Importing again updates details and never resets statuses."
      onClose={close}
      width="max-w-xl"
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!picked.length} onClick={go}>
            {busy ? `Importing ${num(done)}/${num(picked.length)}` : `Import ${num(picked.length)} units`}
          </Button>
        </>
      }
    >
      <label className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-line px-4 py-6 text-center hover:border-brand-300 hover:bg-brand-50/40">
        <FileSpreadsheet className="h-7 w-7 text-muted" />
        <span className="mt-2 text-sm font-semibold text-ink">{file ? file.name : 'Choose your spreadsheet'}</span>
        <span className="text-xs text-muted">{file ? 'Click to pick a different file' : 'One row per unit, or several VINs in one cell'}</span>
        <input
          type="file"
          accept=".xlsx,.csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null
            setFile(f)
            if (f) read(f)
          }}
        />
      </label>

      {sheets.length > 1 && file && (
        <FormField label="Tab" className="mt-4">
          <Select value={sheet} onChange={(e) => read(file, e.target.value)}>
            {sheets.map((s) => <option key={s} value={s}>{s.trim()}</option>)}
          </Select>
        </FormField>
      )}

      {err && <div className="mt-4"><Callout tone="rose">{err}</Callout></div>}

      {cols && !pagos && (
        <div className="mt-5">
          <p className="text-[13px] font-bold text-ink">Match your columns</p>
          <p className="mt-0.5 text-xs text-muted">We guessed from your headings on row {cols.header + 1}. Only the VIN is required.</p>
          <div className="mt-3 space-y-2">
            {FIELDS.map((f) => (
              <div key={f.key} className="grid grid-cols-[9.5rem_1fr] items-center gap-2 sm:grid-cols-[11rem_1fr_9rem]">
                <label htmlFor={`map-${f.key}`} className="text-sm text-ink">{f.label}</label>
                <Select
                  id={`map-${f.key}`}
                  value={map[f.key] ?? ''}
                  onChange={(e) => setMap((m) => ({ ...m, [f.key]: e.target.value === '' ? undefined : Number(e.target.value) }))}
                >
                  <option value="">{f.key === 'vin' ? 'Choose a column' : 'Not in my sheet'}</option>
                  {cols.cols.map((c, i) => <option key={i} value={i}>{c}</option>)}
                </Select>
                <span className="hidden truncate font-vin text-xs text-muted sm:block">{sample(f.key)}</span>
              </div>
            ))}
            <div className="grid grid-cols-[9.5rem_1fr] items-center gap-2 border-t border-line pt-2 sm:grid-cols-[11rem_1fr_9rem]">
              <label htmlFor="map-fallback" className="text-sm text-ink">If the type is unclear</label>
              <Select id="map-fallback" value={fallback} onChange={(e) => setFallback(e.target.value as UnitKind)}>
                {(Object.keys(KINDS) as UnitKind[]).map((k) => <option key={k} value={k}>{k === 'trailer' ? 'Trailer' : KINDS[k].en}</option>)}
              </Select>
            </div>
          </div>
        </div>
      )}

      {res?.error && cols && map.vin === undefined && <div className="mt-4"><Callout>{res.error}</Callout></div>}

      {res && summary && !res.error && (
        <div className="mt-5 space-y-4">
          {pagos && (
            <div>
              <p className="mb-2 text-[13px] font-bold text-ink">What to track</p>
              <div className="grid grid-cols-2 gap-2">
                {summary.byKind.map(([k, n]) => (
                  <label key={k} className={cx('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm', kinds.has(k) ? 'border-brand-200 bg-brand-50/60' : 'border-line')}>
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
          )}
          <div className="grid grid-cols-3 divide-x divide-line rounded-xl border border-line text-center">
            <Mini label="Will import" value={picked.length} />
            <Mini label="New" value={summary.fresh} />
            <Mini label="Need fixing" value={summary.issues} bad={summary.issues > 0} />
          </div>
          {(summary.freight > 0 || summary.noIds > 0) && (
            <p className="text-xs text-muted">
              Skipped {[summary.freight > 0 && `${summary.freight} freight payments`, summary.noIds > 0 && `${summary.noIds} rows with no VIN or serial`].filter(Boolean).join(' and ')}.
            </p>
          )}
        </div>
      )}
    </Modal>
  )
}

function Mini({ label, value, bad }: { label: string; value: number; bad?: boolean }) {
  return (
    <div className="px-2 py-3">
      <div className="text-xs text-muted">{label}</div>
      <div className={cx('mt-0.5 text-xl font-semibold tabular-nums', bad ? 'text-rose-700' : 'text-ink')}>{num(value)}</div>
    </div>
  )
}

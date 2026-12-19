// Turns the JES "PAGOS A PROVEEDOR" export tab into one unit per VIN / serial number.
// Pure function over rows (array of cell arrays) so it runs in the browser and in tests.

import { isVinShaped, normId, vinCheckDigitOk } from './vin'
import type { Issue, UnitKind } from './types'

export type ParsedUnit = {
  vin: string
  id_kind: 'vin' | 'serial' | 'none'
  kind: UnitKind
  description: string | null
  supplier: string | null
  client: string | null
  forwarder: string | null
  port: string | null
  invoice: string | null
  purchase_date: string | null
  cost: number | null
  issues: Issue[]
  source_row: number
}

export type Skipped = { row: number; text: string; reason: 'freight' | 'no_ids' | 'empty' }

export type ImportResult = {
  units: ParsedUnit[]
  skipped: Skipped[]
  rowsRead: number
  error?: string
}

type Cell = string | number | boolean | Date | null | undefined

const clean = (v: Cell): string | null => {
  if (v === null || v === undefined) return null
  const s = String(v).replace(/\s+/g, ' ').trim()
  return s === '' ? null : s
}
const num = (v: Cell): number => (typeof v === 'number' && isFinite(v) ? v : Number(String(v ?? '').replace(/[$,\s]/g, '')) || 0)

function toISODate(v: Cell): { date: string | null; bad: boolean } {
  let d: Date | null = null
  if (v instanceof Date) d = v
  else if (typeof v === 'string') {
    const m = v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
    if (m) {
      let y = Number(m[3])
      if (y < 100) y += 2000
      if (y >= 1990 && y <= 2100) d = new Date(Date.UTC(y, Number(m[1]) - 1, Number(m[2])))
    }
    if (!d) return { date: null, bad: true }
  } else if (v == null) return { date: null, bad: false }
  if (!d || isNaN(d.getTime())) return { date: null, bad: true }
  const iso = d.toISOString().slice(0, 10)
  const year = d.getUTCFullYear()
  const future = d.getTime() > Date.now() + 45 * 86_400_000
  return { date: iso, bad: year < 1990 || future }
}

function classify(desc: string, c: { trailer: number; chassis: number; rv: number; units: number }): UnitKind {
  const d = desc.toUpperCase()
  if (/DRY VAN/.test(d) && /REEFER\b(?! UNIT)/.test(d)) return 'trailer'
  if (/DRY VAN/.test(d)) return 'dry_van'
  if (c.rv > 0 || /\bRV\b|PRISM|JAYCO|MOTORHOME|WINNEBAGO/.test(d)) return 'rv'
  if (/CLIP ?ONS?|GEN ?SETS?|GENERADOR/.test(d)) return 'genset'
  if (c.units > 0 || /REEFER UNITS?|THERMO KING|CARRIER|SPECTRUM|EQUIPOS DE FRIO/.test(d)) return 'reefer_unit'
  if (c.trailer > 0 || c.chassis > 0 || /REEFER|53X102|48X102|57X102/.test(d)) return /REEFER|C600|GREAT DANE/.test(d) ? 'reefer' : 'trailer'
  if (/TRUCK|CAMION|TRACTOR/.test(d)) return 'truck'
  return 'other'
}

const TRAILERISH: UnitKind[] = ['reefer', 'dry_van', 'trailer', 'rv', 'truck']

/** Pulls VINs / serials out of the text after "VIN#" or "SERIAL NUMBER". */
function extractIds(desc: string): string[] {
  const m = desc.match(/(?:VIN\s*#?|SERIAL\s*(?:NUMBER|#)?)\s*[:#]?\s*([\s\S]*)$/i)
  // Some rows have the VIN with no "VIN#" label, e.g. "USED 2023 PRISM ELITE 24S W1X8E33Y1MN176393"
  const tail = m ? m[1] : desc
  const out: string[] = []
  for (const part of tail.split(/[,;]/)) {
    const collapsed = normId(part)
    if (isVinShaped(collapsed)) {
      out.push(collapsed)
      continue
    }
    // Not a clean 17-char VIN: look for serial-like words (6–17 chars, at least 4 digits).
    for (const w of part.toUpperCase().split(/[\s/]+/)) {
      const t = w.replace(/[^A-Z0-9]/g, '')
      if (t.length >= 6 && t.length <= 18 && (t.match(/\d/g) ?? []).length >= 4) out.push(t)
    }
  }
  if (!m) return out.filter((t) => isVinShaped(t)) // unlabeled: only trust full VINs
  return out
}

/** Finds the export sheet's header row and maps columns by their names. */
function findColumns(rows: Cell[][]) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = rows[i].map((c) => (typeof c === 'string' ? c.trim().toUpperCase() : ''))
    const desc = r.findIndex((c) => c === 'TRAILER MOVEMENTS' || c.startsWith('DESCRIP'))
    const date = r.findIndex((c) => c === 'FECHA')
    if (desc >= 0 && date >= 0) {
      const at = (pred: (c: string) => boolean) => r.findIndex(pred)
      return {
        header: i,
        date,
        supplier: desc - 1 > date ? desc - 1 : -1,
        desc,
        trailer: at((c) => c === 'CANT TRAILER'),
        chassis: at((c) => c === 'CHASSIS'),
        rv: at((c) => c === 'CANT RV'),
        units: at((c) => c.startsWith('CANT UNIDADES')),
        other: at((c) => c === 'CANT OTROS'),
        total: at((c) => c === 'TOTAL'),
        client: at((c) => c === 'CLIENTE'),
        forwarder: at((c) => c.startsWith('EMPRESA DE ENVIO')),
        port: at((c) => c === 'PUERTO'),
        invoice: at((c) => c.startsWith('INVOICE')),
      }
    }
  }
  return null
}

export function parsePagos(rows: Cell[][]): ImportResult {
  const col = findColumns(rows)
  if (!col) return { units: [], skipped: [], rowsRead: 0, error: 'Could not find the header row (FECHA / TRAILER MOVEMENTS).' }
  const get = (r: Cell[], i: number) => (i >= 0 ? r[i] : null)

  const byId = new Map<string, ParsedUnit>()
  const skipped: Skipped[] = []
  let rowsRead = 0

  for (let i = col.header + 1; i < rows.length; i++) {
    const r = rows[i]
    const rowNo = i + 1 // spreadsheet row number
    const descRaw = r[col.desc]
    const desc = descRaw == null ? '' : String(descRaw)
    if (!desc.trim() && !r.some((c) => c !== null && c !== undefined && c !== '')) continue
    if (/^\s*TOTALES?\s*$/i.test(desc)) break
    rowsRead++

    if (/TRAILER MOVEMENTS/i.test(desc)) {
      skipped.push({ row: rowNo, text: desc.trim(), reason: 'freight' })
      continue
    }
    if (!desc.trim()) {
      skipped.push({ row: rowNo, text: '', reason: 'empty' })
      continue
    }

    const counts = {
      trailer: num(get(r, col.trailer)),
      chassis: num(get(r, col.chassis)),
      rv: num(get(r, col.rv)),
      units: num(get(r, col.units)),
    }
    const kind = classify(desc, counts)
    const ids = extractIds(desc)
    const expected = counts.trailer + counts.chassis + counts.rv + counts.units
    const trailerish = TRAILERISH.includes(kind)
    const placeholders = trailerish ? Math.max(0, expected - ids.length) : 0
    if (ids.length === 0 && placeholders === 0) {
      skipped.push({ row: rowNo, text: desc.trim().slice(0, 80), reason: 'no_ids' })
      continue
    }

    const total = num(get(r, col.total))
    const n = Math.max(expected, ids.length + placeholders, 1)
    const { date, bad: badDate } = toISODate(get(r, col.date) as Cell)
    const base = {
      kind,
      description: clean(desc.split(/VIN\s*#|SERIAL\s*NUMBER/i)[0].replace(/^\s*\d+\s+(?=\D)/, '')),
      supplier: clean(get(r, col.supplier)),
      client: clean(get(r, col.client))?.toUpperCase() ?? null,
      forwarder: clean(get(r, col.forwarder)),
      port: clean(get(r, col.port))?.toUpperCase() ?? null,
      invoice: clean(get(r, col.invoice)),
      purchase_date: date,
      cost: total > 0 ? Math.round((total / n) * 100) / 100 : null,
      source_row: rowNo,
    }

    for (const id of ids) {
      const issues: Issue[] = []
      const vinLike = isVinShaped(id)
      if (vinLike && vinCheckDigitOk(id) === false) issues.push('vin_check')
      if (!vinLike && trailerish && /^[A-Z0-9]{14,18}$/.test(id)) issues.push('vin_length')
      if (badDate) issues.push('date')
      const existing = byId.get(id)
      if (existing) {
        if (!existing.issues.includes('duplicate')) existing.issues.push('duplicate')
        continue
      }
      byId.set(id, { ...base, vin: id, id_kind: vinLike || trailerish ? 'vin' : 'serial', issues })
    }
    for (let k = 1; k <= placeholders; k++) {
      const id = `NOVIN-R${rowNo}-${k}`
      byId.set(id, { ...base, vin: id, id_kind: 'none', issues: ['missing_vin', ...(badDate ? (['date'] as Issue[]) : [])] })
    }
  }

  const units = [...byId.values()]
  resolveMixedTrailers(units)
  return { units, skipped, rowsRead }
}

/**
 * Rows like "31 USED REEFER AND DRY VAN" don't say which VIN is which. Learn from the
 * rest of the sheet: if a VIN prefix (manufacturer + model code, first 5 chars) is
 * almost always a reefer or almost always a dry van, use that.
 */
function resolveMixedTrailers(units: ParsedUnit[]) {
  const seen = new Map<string, { reefer: number; dry_van: number }>()
  for (const u of units) {
    if (u.id_kind !== 'vin' || (u.kind !== 'reefer' && u.kind !== 'dry_van')) continue
    const k = u.vin.slice(0, 5)
    const c = seen.get(k) ?? { reefer: 0, dry_van: 0 }
    c[u.kind]++
    seen.set(k, c)
  }
  for (const u of units) {
    if (u.kind !== 'trailer' || u.id_kind !== 'vin') continue
    const c = seen.get(u.vin.slice(0, 5))
    if (!c) continue
    const total = c.reefer + c.dry_van
    if (total >= 3 && c.reefer / total >= 0.85) u.kind = 'reefer'
    else if (total >= 3 && c.dry_van / total >= 0.85) u.kind = 'dry_van'
  }
}

/** The kinds most exporters track by VIN. Others are opt-in at import time. */
export const DEFAULT_IMPORT_KINDS: UnitKind[] = ['reefer', 'dry_van', 'trailer']

/** Picks the most recent "JES EXPORT <year>" sheet, else the first sheet. */
export function pickSheet(names: string[]): string {
  const scored = names
    .map((n) => ({ n, m: n.toUpperCase().match(/EXPORT\s*(\d{4})/) }))
    .filter((x) => x.m)
    .sort((a, b) => Number(b.m![1]) - Number(a.m![1]))
  return scored[0]?.n ?? names[0]
}

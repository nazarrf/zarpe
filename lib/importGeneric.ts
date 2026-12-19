// Imports any company's unit spreadsheet: find the header row, guess which column is
// which, let the user correct the guess, then build one unit per VIN.

import { isVinShaped, normId, vinCheckDigitOk } from './vin'
import type { ImportResult, ParsedUnit } from './importPagos'
import type { Issue, UnitKind } from './types'

export type Cell = string | number | boolean | Date | null | undefined
export type Field = 'vin' | 'client' | 'supplier' | 'description' | 'kind' | 'purchase_date' | 'port' | 'forwarder' | 'invoice' | 'cost'
export type Mapping = Partial<Record<Field, number>>

export const FIELDS: { key: Field; label: string; words: RegExp }[] = [
  { key: 'vin', label: 'VIN or serial number', words: /\bvin\b|serial|serie|chasis|chassis/ },
  { key: 'client', label: 'Client', words: /client|cliente|customer|buyer|comprador|consignee|consignatario/ },
  { key: 'supplier', label: 'Supplier', words: /supplier|proveedor|seller|vendor|vendedor|dealer/ },
  { key: 'description', label: 'Description', words: /descrip|detalle|detail|unit|unidad|model|modelo|equipo|equipment/ },
  { key: 'kind', label: 'Type', words: /\btype\b|\btipo\b|categor/ },
  { key: 'purchase_date', label: 'Purchase date', words: /date|fecha/ },
  { key: 'port', label: 'Port of loading', words: /port|puerto/ },
  { key: 'forwarder', label: 'Forwarder or shipping line', words: /forwarder|naviera|carrier|envio|envío|shipping/ },
  { key: 'invoice', label: 'Invoice', words: /invoice|factura/ },
  { key: 'cost', label: 'Cost', words: /cost|costo|price|precio|total|amount|monto|valor/ },
]

const text = (v: Cell) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).replace(/\s+/g, ' ').trim())

/** Small CSV reader (quotes, commas or semicolons). */
export function parseCsv(src: string): string[][] {
  const s = src.replace(/^﻿/, '')
  const first = s.split(/\r?\n/, 1)[0] ?? ''
  const sep = (first.match(/;/g) ?? []).length > (first.match(/,/g) ?? []).length ? ';' : first.includes('\t') && !first.includes(',') ? '\t' : ','
  const rows: string[][] = []
  let row: string[] = [], cur = '', q = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) {
      if (c === '"' && s[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === sep) { row.push(cur); cur = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cur); rows.push(row); row = []; cur = ''
    } else cur += c
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row) }
  return rows
}

/** The header is the row in the first 25 whose cells look most like column names. */
export function detectHeader(rows: Cell[][]): { header: number; cols: string[] } {
  let best = 0, bestScore = -1
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const cells = rows[i].map(text)
    const named = cells.filter((c) => c && FIELDS.some((f) => f.words.test(c.toLowerCase()))).length
    const score = named * 10 + cells.filter((c) => c && !/^\d/.test(c)).length
    if (named > 0 && score > bestScore) { best = i; bestScore = score }
  }
  return { header: best, cols: (rows[best] ?? []).map((c, i) => text(c) || `Column ${i + 1}`) }
}

export function guessMapping(cols: string[]): Mapping {
  const m: Mapping = {}
  const used = new Set<number>()
  for (const f of FIELDS) {
    const i = cols.findIndex((c, idx) => !used.has(idx) && f.words.test(c.toLowerCase()))
    if (i >= 0) { m[f.key] = i; used.add(i) }
  }
  return m
}

function toDate(v: Cell): { date: string | null; bad: boolean } {
  if (v === null || v === undefined || v === '') return { date: null, bad: false }
  let d: Date | null = null
  if (v instanceof Date) d = v
  else {
    const s = String(v).trim()
    const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
    const us = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/)
    if (iso) d = new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3]))
    else if (us) {
      const y = +us[3] < 100 ? +us[3] + 2000 : +us[3]
      // 13/02/2026 can only be day-first; otherwise read as month/day like US sheets.
      const [mo, da] = +us[1] > 12 ? [+us[2], +us[1]] : [+us[1], +us[2]]
      d = new Date(Date.UTC(y, mo - 1, da))
    }
  }
  if (!d || isNaN(d.getTime())) return { date: null, bad: true }
  const y = d.getUTCFullYear()
  return { date: d.toISOString().slice(0, 10), bad: y < 1990 || d.getTime() > Date.now() + 45 * 86_400_000 }
}

function kindOf(s: string, fallback: UnitKind): UnitKind {
  const d = s.toUpperCase()
  if (/DRY ?VAN|FURGON|FURGÓN/.test(d)) return 'dry_van'
  if (/GEN ?SET|GENERA/.test(d)) return 'genset'
  if (/REEFER UNIT|THERMO KING|EQUIPO DE FRIO/.test(d)) return 'reefer_unit'
  if (/REEFER|REFRIGERA/.test(d)) return 'reefer'
  if (/MOTORHOME|\bRV\b|CASA RODANTE/.test(d)) return 'rv'
  if (/TRUCK|TRACTOR|CAMION|CAMIÓN/.test(d)) return 'truck'
  if (/TRAILER|REMOLQUE|FLATBED|CHASSIS/.test(d)) return 'trailer'
  return fallback
}

export function parseGeneric(rows: Cell[][], header: number, map: Mapping, fallbackKind: UnitKind): ImportResult {
  if (map.vin === undefined) return { units: [], skipped: [], rowsRead: 0, error: 'Choose which column has the VIN.' }
  const get = (r: Cell[], f: Field) => (map[f] === undefined ? null : r[map[f]!])
  const str = (r: Cell[], f: Field) => text(get(r, f)) || null
  const byId = new Map<string, ParsedUnit>()
  const skipped: ImportResult['skipped'] = []
  let rowsRead = 0

  for (let i = header + 1; i < rows.length; i++) {
    const r = rows[i]
    if (!r || !r.some((c) => text(c))) continue
    rowsRead++
    const ids = [...new Set(text(get(r, 'vin')).toUpperCase().split(/[,;\n/]+| {2,}/).map(normId).map((t) => t.replace(/[^A-Z0-9-]/g, '')).filter((t) => t.length >= 5 && t.length <= 20 && /\d/.test(t)))]
    if (!ids.length) {
      skipped.push({ row: i + 1, text: r.map(text).filter(Boolean).join(' ').slice(0, 80), reason: 'no_ids' })
      continue
    }
    const { date, bad } = toDate(get(r, 'purchase_date'))
    const desc = str(r, 'description')
    const rawCost = Number(String(get(r, 'cost') ?? '').replace(/[$,\s]/g, '')) || 0
    for (const id of ids) {
      const vinLike = isVinShaped(id)
      const issues: Issue[] = []
      if (vinLike && vinCheckDigitOk(id) === false) issues.push('vin_check')
      if (!vinLike && /^[A-Z0-9]{14,18}$/.test(id)) issues.push('vin_length')
      if (bad) issues.push('date')
      const ex = byId.get(id)
      if (ex) {
        if (!ex.issues.includes('duplicate')) ex.issues.push('duplicate')
        continue
      }
      byId.set(id, {
        vin: id,
        id_kind: vinLike || id.length >= 14 ? 'vin' : 'serial',
        kind: kindOf(`${str(r, 'kind') ?? ''} ${desc ?? ''}`, fallbackKind),
        description: desc,
        supplier: str(r, 'supplier'),
        client: str(r, 'client')?.toUpperCase() ?? null,
        forwarder: str(r, 'forwarder'),
        port: str(r, 'port')?.toUpperCase() ?? null,
        invoice: str(r, 'invoice'),
        purchase_date: date,
        cost: rawCost > 0 ? Math.round((rawCost / ids.length) * 100) / 100 : null,
        issues,
        source_row: i + 1,
      })
    }
  }
  return { units: [...byId.values()], skipped, rowsRead }
}

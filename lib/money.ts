// Cost per unit: an estimate and an actual for each line, so the team can see
// margin before the last invoice arrives. Purchase falls back to the imported cost.
import type { Unit } from './types'

export const COST_LINES = [
  { key: 'purchase', en: 'Purchase price', es: 'Compra' },
  { key: 'inland', en: 'Trucking to port', es: 'Transporte a puerto' },
  { key: 'freight', en: 'Ocean freight', es: 'Flete marítimo' },
  { key: 'fees', en: 'Port and export fees', es: 'Gastos de puerto y exportación' },
  { key: 'repairs', en: 'Repairs and prep', es: 'Reparaciones' },
  { key: 'other', en: 'Other', es: 'Otros' },
] as const

export type CostKey = (typeof COST_LINES)[number]['key']
export type CostLine = { est?: number | null; act?: number | null }
export type UnitCosts = Partial<Record<CostKey, CostLine>>

const n = (x: unknown) => (x === null || x === undefined || x === '' || Number.isNaN(Number(x)) ? null : Number(x))

/** The line as entered, with purchase defaulting to the unit's imported cost as an actual. */
export function line(u: Unit, k: CostKey): { est: number | null; act: number | null } {
  const l = u.costs?.[k] ?? {}
  const act = n(l.act)
  return { est: n(l.est), act: k === 'purchase' && act === null && l.act === undefined ? n(u.cost) : act }
}

export type Totals = { est: number; act: number; best: number; complete: boolean; hasAny: boolean; sale: number | null; margin: number | null }

/** best = actual where known, otherwise the estimate. complete = every line with an estimate also has an actual. */
export function totals(u: Unit): Totals {
  let est = 0
  let act = 0
  let best = 0
  let complete = true
  let hasAny = false
  for (const { key } of COST_LINES) {
    const l = line(u, key)
    if (l.est !== null) est += l.est
    if (l.act !== null) act += l.act
    if (l.est !== null && l.act === null) complete = false
    const b = l.act ?? l.est
    if (b !== null) {
      best += b
      hasAny = true
    }
  }
  const sale = n(u.sale_price)
  return { est, act, best, complete, hasAny, sale, margin: sale !== null && hasAny ? sale - best : null }
}

export type MoneyRollup = { units: number; priced: number; sale: number; cost: number; margin: number }

export function rollup(units: Unit[]): MoneyRollup {
  const r: MoneyRollup = { units: units.length, priced: 0, sale: 0, cost: 0, margin: 0 }
  for (const u of units) {
    const t = totals(u)
    if (t.margin === null || t.sale === null) continue
    r.priced++
    r.sale += t.sale
    r.cost += t.best
    r.margin += t.margin
  }
  return r
}

export const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

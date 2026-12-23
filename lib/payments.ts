// Supplier payments: what each unit cost, what has been paid to the supplier,
// and what is still owed. Mirrors JES's PAGOS A PROVEEDOR sheet.
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { line } from './money'
import type { Unit } from './types'

/** amount is always USD. A payment made in another currency keeps the original too. */
export type Payment = { date: string; amount: number; ref?: string | null; currency?: string; orig?: number; rate?: number }

/** Currencies on Latin American export lanes. Rates are entered by the person (1 USD = rate). */
export const CURRENCIES = ['USD', 'EUR', 'MXN', 'GTQ', 'HNL', 'NIO', 'CRC', 'PAB', 'DOP', 'COP', 'PEN', 'CLP', 'BOB', 'PYG', 'UYU', 'ARS', 'BRL'] as const

/** Turns an amount typed in a currency into USD with the given rate (local units per 1 USD). */
export const toUsd = (amount: number, currency: string, rate: number) => (currency === 'USD' || !rate ? amount : Math.round((amount / rate) * 100) / 100)

const r2 = (n: number) => Math.round(n * 100) / 100

/** What the unit costs to buy: actual purchase price, else the estimate. */
export function owed(u: Unit): number {
  const l = line(u, 'purchase')
  return l.act ?? l.est ?? 0
}
export const paid = (u: Unit) => r2((u.payments ?? []).reduce((a, p) => a + (Number(p.amount) || 0), 0))
export const balance = (u: Unit) => r2(Math.max(0, owed(u) - paid(u)))

export type SupplierRow = {
  name: string
  units: Unit[]
  owed: number
  paid: number
  balance: number
  unpaid: number // units with something left to pay
  oldestDays: number | null // days since purchase of the oldest unit still owed
  lastPaid: string | null
}

export function bySupplier(units: Unit[], today = new Date()): SupplierRow[] {
  const m = new Map<string, SupplierRow>()
  for (const u of units) {
    const name = u.supplier?.trim() || 'No supplier'
    const row = m.get(name) ?? { name, units: [], owed: 0, paid: 0, balance: 0, unpaid: 0, oldestDays: null, lastPaid: null }
    row.units.push(u)
    row.owed += owed(u)
    row.paid += paid(u)
    const b = balance(u)
    row.balance += b
    if (b > 0) {
      row.unpaid++
      if (u.purchase_date) {
        const d = differenceInCalendarDays(today, parseISO(u.purchase_date))
        row.oldestDays = Math.max(row.oldestDays ?? 0, d)
      }
    }
    for (const p of u.payments ?? []) if (!row.lastPaid || p.date > row.lastPaid) row.lastPaid = p.date
    m.set(name, row)
  }
  return [...m.values()]
    .map((r) => ({ ...r, owed: r2(r.owed), paid: r2(r.paid), balance: r2(r.balance) }))
    .sort((a, b) => b.balance - a.balance || b.owed - a.owed)
}

/** Spread a payment over the supplier's units, oldest purchase first, never paying a unit past what it costs. */
export function allocate(units: Unit[], amount: number): { unit: Unit; amount: number }[] {
  let left = r2(amount)
  const out: { unit: Unit; amount: number }[] = []
  const queue = units.filter((u) => balance(u) > 0).sort((a, b) => (a.purchase_date ?? '9999').localeCompare(b.purchase_date ?? '9999') || a.vin.localeCompare(b.vin))
  for (const u of queue) {
    if (left <= 0) break
    const take = r2(Math.min(left, balance(u)))
    out.push({ unit: u, amount: take })
    left = r2(left - take)
  }
  return out
}

// ── Receivables: what clients owe for units sold to them ──────────────────
export const billed = (u: Unit) => Number(u.sale_price) || 0
export const receivedOf = (u: Unit) => r2((u.received ?? []).reduce((a, p) => a + (Number(p.amount) || 0), 0))
export const due = (u: Unit) => r2(Math.max(0, billed(u) - receivedOf(u)))

export type ClientMoney = { name: string; units: Unit[]; billed: number; received: number; due: number; unpaid: number; oldestDays: number | null }

export function byClient(units: Unit[], today = new Date()): Map<string, ClientMoney> {
  const m = new Map<string, ClientMoney>()
  for (const u of units) {
    if (!u.client) continue
    const row = m.get(u.client) ?? { name: u.client, units: [], billed: 0, received: 0, due: 0, unpaid: 0, oldestDays: null }
    row.units.push(u)
    row.billed += billed(u)
    row.received += receivedOf(u)
    const d = due(u)
    row.due += d
    if (d > 0) {
      row.unpaid++
      const since = u.purchase_date ?? u.created_at.slice(0, 10)
      row.oldestDays = Math.max(row.oldestDays ?? 0, differenceInCalendarDays(today, parseISO(since)))
    }
    m.set(u.client, row)
  }
  for (const r of m.values()) Object.assign(r, { billed: r2(r.billed), received: r2(r.received), due: r2(r.due) })
  return m
}

/** Spread a client payment over their units, furthest along first (delivered, then shipped…), never past the sale price. */
export function allocateReceived(units: Unit[], amount: number): { unit: Unit; amount: number }[] {
  const rank: Record<string, number> = { delivered: 0, shipped: 1, at_port: 2, in_transit: 3, pickup: 4, purchased: 5, on_hold: 6 }
  let left = r2(amount)
  const out: { unit: Unit; amount: number }[] = []
  for (const u of units.filter((x) => due(x) > 0).sort((a, b) => rank[a.status] - rank[b.status] || a.status_at.localeCompare(b.status_at))) {
    if (left <= 0) break
    const take = r2(Math.min(left, due(u)))
    out.push({ unit: u, amount: take })
    left = r2(left - take)
  }
  return out
}

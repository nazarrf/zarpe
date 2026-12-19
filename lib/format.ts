import { differenceInCalendarDays, format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { STALE_DAYS } from './labels'
import type { Unit } from './types'

export const fmtDate = (iso: string | null | undefined, p = 'MMM d, yyyy') => (iso ? format(parseISO(iso), p) : '—')
export const fmtShort = (iso: string | null | undefined) => fmtDate(iso, 'MMM d')
export const ago = (iso: string) => formatDistanceToNowStrict(parseISO(iso), { addSuffix: true })
export const daysSince = (iso: string) => Math.max(0, differenceInCalendarDays(new Date(), parseISO(iso)))
export const daysUntil = (iso: string) => differenceInCalendarDays(parseISO(iso), new Date())
export const num = (n: number) => n.toLocaleString('en-US')
export const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

/**
 * Days a unit has sat in its current status. For "Purchased" we count from the purchase
 * date (the import date says nothing about how long it's been waiting for pickup).
 */
export function daysInStatus(u: Unit): number {
  if (u.status === 'purchased' && u.purchase_date) return daysSince(u.purchase_date)
  return daysSince(u.status_at)
}

export function isStale(u: Unit): boolean {
  const limit = STALE_DAYS[u.status]
  return limit !== undefined && daysInStatus(u) > limit
}

export const displayVin = (u: Pick<Unit, 'vin' | 'id_kind'>) => (u.id_kind === 'none' ? 'No VIN' : u.vin)

import type { DocKind, Issue, ShipmentStatus, Status, UnitKind } from './types'

export type Lang = 'en' | 'es'

/** Pipeline order. on_hold sits outside the flow. */
export const STATUSES: { key: Status; en: string; es: string; badge: string; dot: string; bar: string }[] = [
  { key: 'purchased', en: 'Purchased', es: 'Comprado', badge: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400', bar: '#94A3B8' },
  { key: 'pickup', en: 'Pickup', es: 'Por recoger', badge: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500', bar: '#F59E0B' },
  { key: 'in_transit', en: 'In transit', es: 'En tránsito', badge: 'bg-sky-50 text-sky-800 ring-sky-200', dot: 'bg-sky-500', bar: '#0EA5E9' },
  { key: 'at_port', en: 'At port', es: 'En puerto', badge: 'bg-violet-50 text-violet-800 ring-violet-200', dot: 'bg-violet-500', bar: '#8B5CF6' },
  { key: 'shipped', en: 'Shipped', es: 'Embarcado', badge: 'bg-brand-50 text-brand-800 ring-brand-100', dot: 'bg-brand-600', bar: '#1F45D1' },
  { key: 'delivered', en: 'Delivered', es: 'Entregado', badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200', dot: 'bg-emerald-500', bar: '#10B981' },
  { key: 'on_hold', en: 'On hold', es: 'En espera', badge: 'bg-rose-50 text-rose-800 ring-rose-200', dot: 'bg-rose-500', bar: '#F43F5E' },
]
export const FLOW: Status[] = ['purchased', 'pickup', 'in_transit', 'at_port', 'shipped', 'delivered']
export const statusInfo = (s: Status) => STATUSES.find((x) => x.key === s) ?? STATUSES[0]

/** Days in a status before a unit counts as "stuck". */
export const STALE_DAYS: Partial<Record<Status, number>> = { purchased: 21, pickup: 7, in_transit: 10, at_port: 14, on_hold: 7 }

export const KINDS: Record<UnitKind, { en: string; es: string }> = {
  reefer: { en: 'Reefer', es: 'Reefer' },
  dry_van: { en: 'Dry van', es: 'Furgón seco' },
  trailer: { en: 'Reefer / dry van', es: 'Remolque' },
  rv: { en: 'RV', es: 'Casa rodante' },
  truck: { en: 'Truck', es: 'Camión' },
  reefer_unit: { en: 'Reefer unit', es: 'Equipo de frío' },
  genset: { en: 'Genset', es: 'Generador' },
  other: { en: 'Other', es: 'Otro' },
}

export const ISSUES: Record<Issue, string> = {
  vin_check: 'VIN fails the check digit (likely a typo)',
  vin_length: 'VIN is not 17 characters',
  missing_vin: 'No VIN in the sheet for this unit',
  duplicate: 'Same VIN appears more than once in the sheet',
  date: 'Purchase date looks wrong',
  count_mismatch: 'Unit count and VINs don’t match',
}

export const SHIPMENT_STATUSES: { key: ShipmentStatus; en: string; es: string; badge: string; unitStatus: Status | null; hint: string }[] = [
  { key: 'booked', en: 'Booked', es: 'Reservado', badge: 'bg-slate-100 text-slate-700 ring-slate-200', unitStatus: null, hint: 'Space booked with the line' },
  { key: 'loading', en: 'At port / loading', es: 'En puerto', badge: 'bg-violet-50 text-violet-800 ring-violet-200', unitStatus: 'at_port', hint: 'Units are marked At port' },
  { key: 'sailed', en: 'Sailed', es: 'Zarpó', badge: 'bg-brand-50 text-brand-800 ring-brand-100', unitStatus: 'shipped', hint: 'Units are marked Shipped' },
  { key: 'arrived', en: 'Arrived', es: 'Llegó', badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200', unitStatus: 'delivered', hint: 'Units are marked Delivered' },
]
export const shipmentInfo = (s: ShipmentStatus) => SHIPMENT_STATUSES.find((x) => x.key === s) ?? SHIPMENT_STATUSES[0]

export const DOC_KINDS: { key: DocKind; en: string }[] = [
  { key: 'title', en: 'Title' },
  { key: 'bl', en: 'Bill of Lading' },
  { key: 'photo', en: 'Photo' },
  { key: 'invoice', en: 'Invoice' },
  { key: 'other', en: 'Other' },
]

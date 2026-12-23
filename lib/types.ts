import type { UnitCosts } from './money'
import type { Payment } from './payments'

export type Status = 'purchased' | 'pickup' | 'in_transit' | 'at_port' | 'shipped' | 'delivered' | 'on_hold'
export type UnitKind = 'reefer' | 'dry_van' | 'trailer' | 'rv' | 'truck' | 'reefer_unit' | 'genset' | 'other'
export type Issue = 'vin_check' | 'vin_length' | 'missing_vin' | 'duplicate' | 'date' | 'count_mismatch'
export type ShipmentStatus = 'booked' | 'loading' | 'sailed' | 'arrived'
export type DocKind = 'title' | 'bl' | 'photo' | 'invoice' | 'other'

export type Unit = {
  id: string
  org_id: string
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
  status: Status
  status_at: string
  notes: string | null
  issues: Issue[]
  source_row: number | null
  shipment_id: string | null
  created_at: string
  /** Added in supabase/v4-money-deadlines.sql; missing on older databases. */
  costs?: UnitCosts | null
  sale_price?: number | null
  /** Payments to the supplier for this unit (v4). */
  payments?: Payment[] | null
}

export type Shipment = {
  id: string
  org_id: string
  ref: string
  client: string | null
  carrier: string | null
  vessel: string | null
  origin_port: string | null
  dest_port: string | null
  etd: string | null
  eta: string | null
  /** Last day to deliver cargo to the terminal (v4). */
  cutoff?: string | null
  /** Free time at the destination ends; storage and demurrage start after this (v4). */
  free_until?: string | null
  status: ShipmentStatus
  notes: string | null
  created_at: string
}

export type UnitEvent = { id: string; unit_id: string; status: Status; note: string | null; user_id: string | null; created_at: string }

export type UnitDoc = { id: string; unit_id: string; kind: DocKind; name: string; path: string; size: number | null; created_at: string }

export type Share = { id: string; client: string; token: string; revoked: boolean; created_at: string }

export type Member = { user_id: string; email: string | null; role: 'owner' | 'member'; created_at: string }

export type Invite = { id: string; email: string; role: 'owner' | 'member'; accepted_at: string | null; created_at: string }

export type Org = { id: string; name: string; plan?: string; trial_ends_at?: string }

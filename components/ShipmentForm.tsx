'use client'

import type { ShipmentInput } from '@/lib/api'
import { Field, Input, Textarea } from './ui'

export const emptyShipment = (client: string | null = null): ShipmentInput => ({
  ref: '',
  client,
  carrier: null,
  vessel: null,
  origin_port: null,
  dest_port: null,
  etd: null,
  eta: null,
  cutoff: null,
  free_until: null,
  status: 'booked',
  notes: null,
})

export function ShipmentForm({ value, onChange, clients }: { value: ShipmentInput; onChange: (v: ShipmentInput) => void; clients: string[] }) {
  const set = (k: keyof ShipmentInput) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value.trim() === '' ? null : e.target.value })
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="BL / booking number" className="col-span-2">
        <Input value={value.ref} onChange={(e) => onChange({ ...value, ref: e.target.value.toUpperCase() })} placeholder="ATL2601234" required />
      </Field>
      <Field label="Client" className="col-span-2 sm:col-span-1">
        <Input list="shipment-clients" value={value.client ?? ''} onChange={(e) => onChange({ ...value, client: e.target.value.toUpperCase() || null })} placeholder="Client" />
        <datalist id="shipment-clients">
          {clients.map((c) => <option key={c} value={c} />)}
        </datalist>
      </Field>
      <Field label="Shipping line / forwarder" className="col-span-2 sm:col-span-1">
        <Input value={value.carrier ?? ''} onChange={set('carrier')} placeholder="Seaboard, Alltranslog…" />
      </Field>
      <Field label="Vessel / voyage" className="col-span-2">
        <Input value={value.vessel ?? ''} onChange={set('vessel')} placeholder="Vessel name, voyage" />
      </Field>
      <Field label="Port of loading">
        <Input value={value.origin_port ?? ''} onChange={set('origin_port')} placeholder="Jacksonville" />
      </Field>
      <Field label="Destination port">
        <Input value={value.dest_port ?? ''} onChange={set('dest_port')} placeholder="Iquique" />
      </Field>
      <Field label="ETD">
        <Input type="date" value={value.etd ?? ''} onChange={set('etd')} />
      </Field>
      <Field label="ETA">
        <Input type="date" value={value.eta ?? ''} onChange={set('eta')} />
      </Field>
      <Field label="Terminal cut-off" hint="Last day to deliver to the terminal">
        <Input type="date" value={value.cutoff ?? ''} onChange={set('cutoff')} />
      </Field>
      <Field label="Free time ends" hint="At destination, before storage charges">
        <Input type="date" value={value.free_until ?? ''} onChange={set('free_until')} />
      </Field>
      <Field label="Notes" className="col-span-2">
        <Textarea className="h-16" value={value.notes ?? ''} onChange={set('notes')} placeholder="Booking details, container count…" />
      </Field>
    </div>
  )
}

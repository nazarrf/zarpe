// Dates that cost money: missing the terminal cut-off rolls the cargo to the next
// vessel, and every day past free time at destination adds storage and demurrage.
import { daysUntil, fmtShort } from './format'
import type { Shipment } from './types'

export type Deadline = { shipment: Shipment; kind: 'cutoff' | 'free_until' | 'eta'; date: string; days: number; text: string; urgent: boolean }

/** Deadlines worth a warning, soonest first. Looks a week ahead and keeps anything already late. */
export function deadlines(shipments: Shipment[], within = 7): Deadline[] {
  const out: Deadline[] = []
  for (const s of shipments) {
    if (s.cutoff && (s.status === 'booked' || s.status === 'loading')) {
      const d = daysUntil(s.cutoff)
      if (d <= within)
        out.push({ shipment: s, kind: 'cutoff', date: s.cutoff, days: d, urgent: d <= 2, text: d < 0 ? `Cut-off passed ${fmtShort(s.cutoff)}` : d === 0 ? 'Cut-off today' : `Cut-off in ${d} day${d === 1 ? '' : 's'}` })
    }
    if (s.free_until && s.status === 'arrived') {
      const d = daysUntil(s.free_until)
      if (d <= within)
        out.push({ shipment: s, kind: 'free_until', date: s.free_until, days: d, urgent: d <= 2, text: d < 0 ? `Free time ended ${fmtShort(s.free_until)}, storage running` : d === 0 ? 'Free time ends today' : `Free time ends in ${d} day${d === 1 ? '' : 's'}` })
    }
    if (s.eta && s.status === 'sailed' && daysUntil(s.eta) < 0)
      out.push({ shipment: s, kind: 'eta', date: s.eta, days: daysUntil(s.eta), urgent: false, text: `ETA ${fmtShort(s.eta)} passed, not marked arrived` })
  }
  return out.sort((a, b) => a.days - b.days)
}

// Shapes the AI must answer in. Shared by the server routes and the browser.
import { z } from 'zod'

const s = z.string().nullable()

export const DocDraft = z.object({
  doc_type: z.enum(['bill_of_lading', 'booking', 'supplier_invoice', 'title', 'dock_receipt', 'other']),
  summary: z.string().describe('One plain sentence on what this document is.'),
  bl_number: s.describe('Bill of Lading number, if any.'),
  booking_number: s,
  carrier: s.describe('Shipping line or forwarder.'),
  vessel: s.describe('Vessel name and voyage.'),
  port_of_loading: s,
  port_of_discharge: s,
  etd: s.describe('Departure date as YYYY-MM-DD.'),
  eta: s.describe('Arrival date as YYYY-MM-DD.'),
  cutoff: s.describe('Terminal or cargo cut-off date as YYYY-MM-DD.'),
  consignee: s.describe('Buyer or consignee name.'),
  supplier: s.describe('Seller or supplier name, for invoices.'),
  invoice_number: s,
  invoice_date: s.describe('YYYY-MM-DD.'),
  currency: s.describe('Three-letter currency code, e.g. USD.'),
  total_amount: z.number().nullable(),
  units: z
    .array(
      z.object({
        vin: z.string().describe('VIN or serial number exactly as printed, uppercase, no spaces.'),
        description: s.describe('Year, make, model or type, e.g. 2015 Utility 53ft reefer.'),
        amount: z.number().nullable().describe('Price or charge for this unit, if listed.'),
      }),
    )
    .describe('Every vehicle, trailer or machine listed, one entry each.'),
  charges: z
    .array(z.object({ label: z.string(), amount: z.number(), kind: z.enum(['freight', 'inland', 'fees', 'repairs', 'purchase', 'other']) }))
    .describe('Charges that are not per unit: freight, trucking, port fees, documentation.'),
  warnings: z.array(z.string()).describe('Anything unclear, unreadable or suspicious, e.g. a VIN that looks mistyped.'),
})
export type DocDraft = z.infer<typeof DocDraft>

export const STATUS_KEYS = ['purchased', 'pickup', 'in_transit', 'at_port', 'shipped', 'delivered', 'on_hold'] as const

export const AskAnswer = z.object({
  answer: z.string().describe('The reply to show the user, in their language, short and plain. Markdown lists allowed.'),
  vins: z.array(z.string()).describe('VINs the answer is about, so the app can list them. Empty if none.'),
  shipments: z.array(z.string()).describe('BL or booking numbers the answer is about. Empty if none.'),
  action: z
    .object({
      type: z.literal('set_status'),
      status: z.enum(STATUS_KEYS),
      vins: z.array(z.string()),
      note: z.string(),
      reason: z.string().describe('Why, in one sentence, shown to the user before they confirm.'),
    })
    .nullable()
    .describe('Only when the user asked to change something. The user confirms before anything is saved.'),
})
export type AskAnswer = z.infer<typeof AskAnswer>

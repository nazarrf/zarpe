// Canned AI answers for the local demo, which runs without an AI key.
import type { AskAnswer, DocDraft } from './schemas'

export function demoDraft(name: string): DocDraft {
  return {
    doc_type: 'bill_of_lading',
    summary: `Demo reading of ${name}: a bill of lading for 3 reefer trailers, Miami to Iquique.`,
    bl_number: 'MDLT261312',
    booking_number: 'BK-889120',
    carrier: 'CMA CGM',
    vessel: 'CMA CGM ATLAS 412S',
    port_of_loading: 'MIAMI',
    port_of_discharge: 'IQUIQUE',
    etd: '2026-12-28',
    eta: '2027-01-14',
    cutoff: '2026-12-24',
    consignee: 'LABBE',
    supplier: null,
    invoice_number: null,
    invoice_date: null,
    currency: 'USD',
    total_amount: 7350,
    units: [
      { vin: '1UYVS2530DU678701', description: '2013 Utility 53ft reefer', amount: null },
      { vin: '1UYVS2537AM918905', description: '2010 Utility 53ft reefer', amount: null },
      { vin: '1UYVS2539BU175621', description: '2011 Utility 53ft reefer', amount: null },
    ],
    charges: [
      { label: 'Ocean freight, 3 x flat rack', amount: 6900, kind: 'freight' },
      { label: 'BL and documentation fee', amount: 450, kind: 'fees' },
    ],
    warnings: ['1UYVS2539BU175621: the last digit is hard to read on the scan.'],
  }
}

export function demoAnswer(question: string, data: string): AskAnswer {
  const rows = data.split('\n').filter((l) => /^[A-Z0-9]{6,}\t/.test(l))
  const q = question.toLowerCase()
  if (/title|papers|t[ií]tulo/.test(q)) {
    const vins = rows.filter((r) => r.split('\t')[10]?.includes('title') && /at_port|shipped/.test(r.split('\t')[3])).map((r) => r.split('\t')[0])
    return {
      answer: `${vins.length} units at the port or at sea have no title on file. Customs needs the original title at the port 72 hours before sailing, so start with the ones at port.\n\n(Demo answer. With the AI key on, this reads your real data.)`,
      vins: vins.slice(0, 12),
      shipments: [],
      action: null,
    }
  }
  if (/mark|move|marca|cambia/.test(q)) {
    const vins = rows.filter((r) => r.split('\t')[3] === 'in_transit').slice(0, 3).map((r) => r.split('\t')[0])
    return {
      answer: `I can mark these ${vins.length} in-transit units as at port. Confirm below to save.\n\n(Demo answer.)`,
      vins,
      shipments: [],
      action: { type: 'set_status', status: 'at_port', vins, note: 'Marked by Ask Zarpe', reason: 'You asked to move these in-transit units to the port.' },
    }
  }
  return {
    answer: `You have ${rows.length} units on the books. Ask me things like "which units at port have no title?", "what is my margin for LABBE?" or "mark the in-transit units for TKSERVICE as at port".\n\n(Demo answer. With the AI key on, this reads your real data.)`,
    vins: [],
    shipments: [],
    action: null,
  }
}

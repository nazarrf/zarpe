'use client'
// Browser side of the AI features: builds the data summary and calls the routes.
import { supabase, supabaseConfigured } from '@/lib/supabase'
import type { Snapshot } from '@/lib/api'
import { daysInStatus } from '@/lib/format'
import { totals } from '@/lib/money'
import { missingProof } from '@/lib/proof'
import { deadlines } from '@/lib/deadlines'
import type { AskAnswer, DocDraft } from './schemas'

const isDemo = process.env.NEXT_PUBLIC_DEMO === '1'

async function authHeader(): Promise<Record<string, string>> {
  if (isDemo || !supabaseConfigured) return {}
  const { data } = await supabase().auth.getSession()
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}
}

async function call<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { ...(init.headers ?? {}), ...(await authHeader()) } })
  const body = await res.json().catch(() => ({ error: 'The AI service did not answer. Try again.' }))
  if (!res.ok || body.error) throw new Error(body.error ?? `Request failed (${res.status})`)
  return body as T
}

export async function readDocument(file: File): Promise<DocDraft> {
  const fd = new FormData()
  fd.append('file', file)
  return (await call<{ draft: DocDraft }>('/api/ai/read', { method: 'POST', body: fd })).draft
}

export type Turn = { role: 'user' | 'assistant'; text: string }

export async function ask(question: string, data: string, history: Turn[]): Promise<AskAnswer> {
  return (
    await call<{ answer: AskAnswer }>('/api/ai/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, data, history }),
    })
  ).answer
}

const cell = (v: unknown) => (v === null || v === undefined || v === '' ? '-' : String(v).replace(/[\t\n]+/g, ' '))

/** A compact, tab-separated copy of what this person can already see, for the assistant to read. */
export function summarize(data: Snapshot, today = new Date()): string {
  const shipRef = new Map(data.shipments.map((s) => [s.id, s.ref]))
  const units = data.units.map((u) => {
    const t = totals(u)
    return [
      u.vin,
      u.kind,
      u.description,
      u.status,
      daysInStatus(u),
      u.client,
      u.supplier,
      u.port,
      u.purchase_date,
      u.shipment_id ? shipRef.get(u.shipment_id) : null,
      missingProof(u, data.docKinds?.[u.id]).map((p) => p.kind).join(',') || null,
      t.hasAny ? Math.round(t.best) : u.cost,
      u.sale_price,
      t.margin !== null && t.margin !== undefined && u.sale_price ? Math.round(t.margin) : null,
    ]
      .map(cell)
      .join('\t')
  })
  const ships = data.shipments.map((s) =>
    [s.ref, s.status, s.client, s.carrier, s.vessel, s.origin_port, s.dest_port, s.etd, s.eta, s.cutoff, s.free_until, data.units.filter((u) => u.shipment_id === s.id).length]
      .map(cell)
      .join('\t'),
  )
  const dl = deadlines(data.shipments).map((d) => `${d.shipment.ref}: ${d.text}`)
  return [
    `Today: ${today.toISOString().slice(0, 10)}`,
    `UNITS (${units.length})`,
    'vin\tkind\tdescription\tstatus\tdays\tclient\tsupplier\tloading_port\tpurchased\tshipment\tpapers_missing\tcost\tsale_price\tmargin',
    ...units,
    '',
    `SHIPMENTS (${ships.length})`,
    'ref\tstatus\tclient\tcarrier\tvessel\tfrom\tto\tetd\teta\tcutoff\tfree_until\tunits',
    ...ships,
    '',
    'DEADLINES (next 7 days)',
    ...(dl.length ? dl : ['none']),
  ].join('\n')
}

export type Tracked = {
  status: 'pending' | 'tracking' | 'failed'
  id?: string
  error?: string
  shipment?: { carrier: string | null; vessel: string | null; voyage: string | null; origin_port: string | null; dest_port: string | null; etd: string | null; departed: boolean; eta: string | null; arrived: boolean; checked_at: string | null }
}

/** Starts live tracking for a BL or booking number. */
export const startTracking = (number: string) =>
  call<Tracked>('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ number }) })

/** Latest carrier data for a tracking started earlier. */
export const checkTracking = (id: string) => call<Tracked>(`/api/track?id=${encodeURIComponent(id)}`, { method: 'GET' })

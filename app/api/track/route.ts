// Live vessel tracking through Terminal49 (https://terminal49.com).
// POST { number } starts tracking a BL or booking number; GET ?id= checks it and
// returns the carrier's latest vessel, ETD and ETA. The API key stays on the server.
import { json, requireUser } from '@/lib/ai/server'

export const runtime = 'nodejs'

const BASE = 'https://api.terminal49.com/v2'
const key = () => process.env.TERMINAL49_API_KEY

async function t49(path: string, init?: RequestInit) {
  const r = await fetch(BASE + path, {
    ...init,
    headers: { Authorization: `Token ${key()}`, 'Content-Type': 'application/vnd.api+json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  })
  const body = await r.json().catch(() => null)
  return { ok: r.ok, status: r.status, body }
}

type ShipAttrs = Record<string, string | null | undefined>
const pick = (a: ShipAttrs) => ({
  carrier: a.shipping_line_name ?? a.shipping_line_scac ?? null,
  vessel: a.pod_vessel_name ?? null,
  voyage: a.pod_voyage_number ?? null,
  origin_port: a.port_of_lading_name ?? null,
  dest_port: a.port_of_discharge_name ?? null,
  etd: (a.pol_atd_at ?? a.pol_etd_at ?? null)?.slice(0, 10) ?? null,
  departed: !!a.pol_atd_at,
  eta: (a.pod_ata_at ?? a.pod_eta_at ?? null)?.slice(0, 10) ?? null,
  arrived: !!a.pod_ata_at,
  checked_at: a.line_tracking_last_succeeded_at ?? null,
})

const demo = (number: string) => ({
  status: 'tracking',
  id: `demo-${number}`,
  shipment: { carrier: 'Maersk', vessel: 'MAERSK KENSINGTON', voyage: '252S', origin_port: 'Miami', dest_port: 'San Antonio', etd: '2026-12-20', departed: true, eta: '2027-01-04', arrived: false, checked_at: new Date().toISOString() },
})

export async function POST(req: Request) {
  const denied = await requireUser(req)
  if (denied) return denied
  const body = (await req.json().catch(() => null)) as { number?: string; type?: string } | null
  const number = body?.number?.trim().toUpperCase().replace(/\s+/g, '')
  if (!number || number.length < 6 || number.length > 30) return json({ error: 'Enter the BL or booking number.' }, 400)
  if (!key()) {
    if (process.env.NEXT_PUBLIC_DEMO === '1') return json(demo(number))
    return json({ error: 'Live tracking is not switched on yet.', off: true }, 503)
  }
  const r = await t49('/tracking_requests', {
    method: 'POST',
    body: JSON.stringify({ data: { type: 'tracking_request', attributes: { request_type: body?.type === 'booking' ? 'booking_number' : 'bill_of_lading', request_number: number, auto_detect_vocc_scac: true } } }),
  })
  if (!r.ok) {
    const msg = r.body?.errors?.[0]?.detail ?? r.body?.errors?.[0]?.title
    return json({ error: msg ? `Tracking said: ${msg}` : 'The tracking service could not take that number.' }, 502)
  }
  return json({ status: 'pending', id: r.body?.data?.id })
}

export async function GET(req: Request) {
  const denied = await requireUser(req)
  if (denied) return denied
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!/^[\w-]{6,64}$/.test(id)) return json({ error: 'Missing tracking id.' }, 400)
  if (id.startsWith('demo-')) return json(demo(id.slice(5)))
  if (!key()) return json({ error: 'Live tracking is not switched on yet.', off: true }, 503)
  const r = await t49(`/tracking_requests/${encodeURIComponent(id)}?include=tracked_object`)
  if (!r.ok) return json({ error: 'Could not reach the tracking service.' }, 502)
  const a = r.body?.data?.attributes ?? {}
  if (a.status === 'failed') return json({ status: 'failed', error: `The carrier did not find it (${String(a.failed_reason ?? 'unknown').replace(/_/g, ' ')}).` })
  const shipId = r.body?.data?.relationships?.tracked_object?.data?.id
  if (!shipId) return json({ status: 'pending', id })
  const s = await t49(`/shipments/${encodeURIComponent(shipId)}`)
  if (!s.ok) return json({ status: 'pending', id })
  return json({ status: 'tracking', id, shipment: pick(s.body?.data?.attributes ?? {}) })
}

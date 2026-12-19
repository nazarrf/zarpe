// Builds public/demo.json from the real purchase sheet with SAMPLE statuses/shipments,
// for local screenshots only. Never deployed.
import readXlsxFile, { readSheetNames } from 'read-excel-file/node'
import { writeFileSync } from 'node:fs'
import { parsePagos, pickSheet, DEFAULT_IMPORT_KINDS } from '../lib/importPagos'
import type { Status, Unit, Shipment, UnitEvent, ShipmentStatus } from '../lib/types'

const DAY = 86400000
const now = Date.now()
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

async function main() {
  const file = process.argv[2]
  const sheet = pickSheet(await readSheetNames(file))
  const parsed = parsePagos((await readXlsxFile(file, { sheet })) as never).units.filter((u) => DEFAULT_IMPORT_KINDS.includes(u.kind))
  const FLOW: Status[] = ['purchased', 'pickup', 'in_transit', 'at_port', 'shipped', 'delivered']
  const units: Unit[] = []
  const events: UnitEvent[] = []
  parsed.forEach((p, i) => {
    const bought = p.purchase_date ? Date.parse(p.purchase_date) : now - 20 * DAY
    const age = (now - bought) / DAY
    let target = age > 80 ? 5 : age > 60 ? 4 + (rnd() < 0.5 ? 1 : 0) : age > 45 ? 3 + (rnd() < 0.6 ? 1 : 0) : age > 32 ? 2 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 2)
    if (rnd() < 0.15 && target < 5) target = rnd() < 0.5 ? 0 : 1 // some never picked up → "needs attention"
    const u: Unit = { ...p, id: 'u' + i, org_id: 'demo', status: FLOW[target], status_at: '', notes: null, shipment_id: null, created_at: new Date(now - 30 * DAY).toISOString() }
    if (rnd() < 0.015 && target > 0 && target < 4) u.status = 'on_hold'
    let t = bought
    for (let k = 0; k <= target; k++) {
      if (k > 0) t += (3 + rnd() * 9) * DAY
      if (t > now) t = now - rnd() * DAY
      events.push({ id: `e${i}-${k}`, unit_id: u.id, status: FLOW[k], note: k === 0 ? 'Imported' : null, user_id: 'me', created_at: new Date(t).toISOString() })
    }
    if (u.status === 'on_hold') events.push({ id: `e${i}-h`, unit_id: u.id, status: 'on_hold', note: 'Title pending from supplier', user_id: 'me', created_at: new Date(now - 9 * DAY).toISOString() })
    u.status_at = events[events.length - 1].created_at
    units.push(u)
  })
  // Sample shipments: group units at port / shipped / delivered by client + port.
  const vessels = ['MV Atlantic Star', 'MV Pacific Trader', 'MV Andes Express', 'MV Caribe Bridge', 'MV Southern Cross', 'MV Rio Grande']
  const groups = new Map<string, Unit[]>()
  for (const u of units) if (['at_port', 'shipped', 'delivered'].includes(u.status) && u.client) {
    const k = `${u.client}|${u.port ?? ''}|${u.status}`
    groups.set(k, [...(groups.get(k) ?? []), u])
  }
  const shipments: Shipment[] = []
  let n = 0
  for (const [k, us] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 9)) {
    const [client, port, st] = k.split('|')
    const status: ShipmentStatus = st === 'at_port' ? 'loading' : st === 'shipped' ? 'sailed' : 'arrived'
    const etd = now + (status === 'loading' ? 6 : status === 'sailed' ? -8 : -40) * DAY
    const s: Shipment = {
      id: 's' + n, org_id: 'demo', ref: (n % 2 ? 'MDLT26' : 'ATL26') + String(1201 + n * 37), client, carrier: n % 2 ? 'ModalTrade' : 'Alltranslog',
      vessel: vessels[n % vessels.length], origin_port: port || 'JACKSONVILLE', dest_port: ['IQUIQUE', 'SAN ANTONIO', 'CALLAO', 'BUENAVENTURA'][n % 4],
      etd: new Date(etd).toISOString().slice(0, 10), eta: new Date(etd + 18 * DAY).toISOString().slice(0, 10), status, notes: null,
      created_at: new Date(etd - 10 * DAY).toISOString(),
    }
    shipments.push(s)
    for (const u of us.slice(0, 24)) u.shipment_id = s.id
    n++
  }
  events.sort((a, b) => b.created_at.localeCompare(a.created_at))
  const shippedAt: Record<string, string> = {}
  for (const e of [...events].reverse()) if (e.status === 'shipped') shippedAt[e.unit_id] ??= e.created_at
  const recent = events.slice(0, 40).map((e, i) => (i % 3 === 0 && e.status !== 'purchased' ? { ...e, note: ['Truck picked up in Laredo', 'Gate-in Blount Island', 'BL ' + (shipments[0]?.ref ?? '')][i % 3] } : e))
  const top = [...groups.keys()][0]?.split('|')[0] ?? units[0].client
  const snap = {
    units, shipments, events, recent, shippedAt,
    shares: [{ id: 'sh1', client: top, token: 'demo', revoked: false, created_at: new Date().toISOString() }],
    members: [{ user_id: 'me', email: 'fabian@jesinternationalgroupinc.com', role: 'owner', created_at: '2026-10-29T19:00:00Z' }],
    invites: [{ id: 'i1', email: 'samir@jesinternationalgroupinc.com', role: 'member', accepted_at: null, created_at: new Date().toISOString() }],
  }
  writeFileSync('public/demo.json', JSON.stringify(snap))
  const byShip = new Map(shipments.map((s) => [s.id, s]))
  const portalUnits = units.filter((u) => u.client === top).map((u) => {
    const s = u.shipment_id ? byShip.get(u.shipment_id) : undefined
    return {
      vin: u.vin, kind: u.kind, description: u.description, status: u.status, status_at: u.status_at, port: u.port,
      shipment: s ? { ref: s.ref, vessel: s.vessel, carrier: s.carrier, dest_port: s.dest_port, etd: s.etd, eta: s.eta, status: s.status } : null,
      history: events.filter((e) => e.unit_id === u.id).reverse().map((e) => ({ status: e.status, at: e.created_at })),
    }
  })
  writeFileSync('public/demo-portal.json', JSON.stringify({ org: 'Jes International Group', client: top, units: portalUnits }))
  const by: Record<string, number> = {}
  for (const u of units) by[u.status] = (by[u.status] ?? 0) + 1
  console.log('units', units.length, by, 'shipments', shipments.length, 'top client', top, portalUnits.length)
}
main()

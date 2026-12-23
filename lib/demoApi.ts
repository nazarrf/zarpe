// In-memory backend used only when NEXT_PUBLIC_DEMO=1 (screenshots and local testing).
import type { Api, Snapshot } from './api'
import type { Shipment, Unit, UnitDoc, UnitEvent } from './types'

let n = 0
const id = (p: string) => `${p}${Date.now().toString(36)}${(n++).toString(36)}`

export function demoApi(seed: Snapshot & { events?: UnitEvent[] }): Api {
  const s: Snapshot = structuredClone(seed)
  s.docKinds ??= {}
  const events: UnitEvent[] = structuredClone(seed.events ?? seed.recent)
  const docs: (UnitDoc & { url: string })[] = []
  const log = (u: Unit, note: string | null) => {
    const e: UnitEvent = { id: id('e'), unit_id: u.id, status: u.status, note, user_id: 'me', created_at: new Date().toISOString() }
    events.unshift(e)
    if (u.status === 'shipped') s.shippedAt[u.id] ??= e.created_at
  }
  return {
    async load() {
      return structuredClone({ ...s, recent: events.slice(0, 40) })
    },
    async setStatus(status, note, { ids, vins }) {
      const hit = new Set(ids ?? [])
      const nf: string[] = []
      const amb: string[] = []
      for (const raw of vins ?? []) {
        const v = raw.toUpperCase()
        const m = s.units.filter((u) => u.vin === v || (v.length >= 6 && u.vin.endsWith(v)))
        if (!m.length) nf.push(v)
        else if (m.length > 1 && !m.some((u) => u.vin === v)) amb.push(v)
        else hit.add((m.find((u) => u.vin === v) ?? m[0]).id)
      }
      let updated = 0
      for (const u of s.units)
        if (hit.has(u.id) && u.status !== status) {
          u.status = status
          u.status_at = new Date().toISOString()
          log(u, note || null)
          updated++
        }
      return { updated, matched: hit.size, not_found: nf, ambiguous: amb }
    },
    async importUnits(parsed, onProgress) {
      for (const p of parsed) {
        const ex = s.units.find((u) => u.vin === p.vin)
        if (ex) Object.assign(ex, p)
        else {
          const u: Unit = { ...p, id: id('u'), org_id: 'demo', status: 'purchased', status_at: new Date().toISOString(), notes: null, shipment_id: null, created_at: new Date().toISOString() }
          s.units.push(u)
          log(u, 'Imported')
        }
      }
      onProgress?.(parsed.length)
    },
    async updateUnit(uid, patch) {
      Object.assign(s.units.find((u) => u.id === uid)!, patch)
    },
    async deleteUnit(uid) {
      s.units = s.units.filter((u) => u.id !== uid)
    },
    async unitEvents(uid) {
      return events.filter((e) => e.unit_id === uid)
    },
    async createShipment(input, unitIds) {
      const sh: Shipment = { ...input, id: id('s'), org_id: 'demo', created_at: new Date().toISOString() }
      s.shipments.unshift(sh)
      await this.setUnitsShipment(unitIds, sh.id)
      return sh.id
    },
    async updateShipment(sid, patch) {
      Object.assign(s.shipments.find((x) => x.id === sid)!, patch)
    },
    async setUnitsShipment(unitIds, sid) {
      for (const u of s.units) if (unitIds.includes(u.id)) u.shipment_id = sid
    },
    async deleteShipment(sid) {
      s.shipments = s.shipments.filter((x) => x.id !== sid)
      for (const u of s.units) if (u.shipment_id === sid) u.shipment_id = null
    },
    async listDocs(uid) {
      return docs.filter((d) => d.unit_id === uid)
    },
    async uploadDoc(uid, file, kind) {
      docs.unshift({ id: id('d'), unit_id: uid, kind, name: file.name, path: file.name, size: file.size, created_at: new Date().toISOString(), url: URL.createObjectURL(file) })
      ;(s.docKinds[uid] ??= []).push(kind)
    },
    async docUrl(path) {
      return docs.find((d) => d.path === path)?.url ?? '#'
    },
    async deleteDoc(doc) {
      docs.splice(docs.findIndex((d) => d.id === doc.id), 1)
      const k = s.docKinds[doc.unit_id] ?? []
      k.splice(k.indexOf(doc.kind), 1)
    },
    async createShare(client) {
      const ex = s.shares.find((x) => x.client === client)
      if (ex) ex.revoked = false
      else s.shares.push({ id: id('sh'), client, token: 'demo-' + id(''), revoked: false, created_at: new Date().toISOString() })
    },
    async setShareRevoked(sid, revoked) {
      s.shares.find((x) => x.id === sid)!.revoked = revoked
    },
    async invite(email) {
      s.invites.push({ id: id('i'), email, role: 'member', accepted_at: null, created_at: new Date().toISOString() })
    },
    async cancelInvite(iid) {
      s.invites = s.invites.filter((x) => x.id !== iid)
    },
    async removeMember(uid) {
      s.members = s.members.filter((m) => m.user_id !== uid)
    },
    async renameOrg() {},
  }
}

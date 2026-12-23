// In-memory backend used only when NEXT_PUBLIC_DEMO=1 (screenshots and local testing).
import type { Api, Snapshot } from './api'
import type { Activity, PartnerLink, PurchaseOrder, Shipment, Unit, UnitDoc, UnitEvent } from './types'

let n = 0
const id = (p: string) => `${p}${Date.now().toString(36)}${(n++).toString(36)}`

export function demoApi(seed: Snapshot & { events?: UnitEvent[] }): Api {
  const s: Snapshot = structuredClone(seed)
  s.docKinds ??= {}
  const events: UnitEvent[] = structuredClone(seed.events ?? seed.recent)
  const docs: (UnitDoc & { url: string })[] = []
  const pos: PurchaseOrder[] = structuredClone((seed as { pos?: PurchaseOrder[] }).pos ?? [])
  const links: PartnerLink[] = []
  let actN = 0
  const byId = new Map(s.units.map((u) => [u.id, u]))
  // Seed the log from past status changes so the screen isn't empty.
  const acts: Activity[] = events.slice(0, 60).map((e) => ({
    id: ++actN, user_id: e.user_id, email: 'fabian@jesinternationalgroupinc.com', entity: 'unit', entity_id: e.unit_id,
    label: byId.get(e.unit_id)?.vin ?? null, action: 'changed', changes: { status: [null, e.status] }, created_at: e.created_at,
  }))
  const act = (entity: string, entity_id: string, label: string | null, action: Activity['action'], before?: object, after?: object) => {
    let changes: Activity['changes'] = null
    if (before && after) {
      changes = {}
      for (const [k, v] of Object.entries(after)) {
        const o = (before as Record<string, unknown>)[k]
        if (JSON.stringify(o) !== JSON.stringify(v)) changes[k] = [o ?? null, v]
      }
      if (!Object.keys(changes).length) return
    }
    acts.unshift({ id: ++actN, user_id: 'me', email: 'fabian@jesinternationalgroupinc.com', entity, entity_id, label, action, changes, created_at: new Date().toISOString() })
  }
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
          act('unit', u.id, u.vin, 'changed', { status: u.status }, { status })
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
      const u = s.units.find((x) => x.id === uid)!
      act('unit', u.id, u.vin, 'changed', structuredClone(u), patch)
      Object.assign(u, patch)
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
      act('shipment', sh.id, sh.ref, 'created')
      await this.setUnitsShipment(unitIds, sh.id)
      return sh.id
    },
    async updateShipment(sid, patch) {
      const sh = s.shipments.find((x) => x.id === sid)!
      act('shipment', sh.id, sh.ref, 'changed', structuredClone(sh), patch)
      Object.assign(sh, patch)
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
      act('document', uid, file.name, 'created')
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
    async activity({ entityId, limit = 200 } = {}) {
      return structuredClone(acts.filter((a) => !entityId || a.entity_id === entityId).slice(0, limit))
    },
    async listPOs() {
      return structuredClone(pos)
    },
    async savePO({ id: pid, ...po }) {
      if (pid) {
        const ex = pos.find((x) => x.id === pid)!
        act('purchase_order', pid, ex.number, 'changed', structuredClone(ex), po)
        Object.assign(ex, po)
        return pid
      }
      const row: PurchaseOrder = { ...po, id: id('po'), created_at: new Date().toISOString() }
      pos.unshift(row)
      act('purchase_order', row.id, row.number, 'created')
      return row.id
    },
    async listPartnerLinks() {
      return structuredClone(links)
    },
    async createPartnerLink(kind, name) {
      const ex = links.find((l) => l.kind === kind && l.name === name)
      if (ex) ex.revoked = false
      else links.push({ id: id('pl'), kind, name, token: `demo-${kind}-${encodeURIComponent(name)}`, revoked: false, created_at: new Date().toISOString() })
    },
    async setPartnerRevoked(lid, revoked) {
      links.find((l) => l.id === lid)!.revoked = revoked
    },
    async deletePO(pid) {
      const i = pos.findIndex((x) => x.id === pid)
      if (i >= 0) act('purchase_order', pid, pos[i].number, 'deleted')
      if (i >= 0) pos.splice(i, 1)
    },
  }
}

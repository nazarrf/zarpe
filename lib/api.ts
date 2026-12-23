import { supabase } from './supabase'
import type { ParsedUnit } from './importPagos'
import type { DocKind, Invite, Member, Share, Shipment, Status, Unit, UnitDoc, UnitEvent, Activity, PurchaseOrder, PartnerLink } from './types'

export type SetStatusResult = { updated: number; matched: number; not_found: string[]; ambiguous: string[] }

export type ShipmentInput = Pick<Shipment, 'ref' | 'client' | 'carrier' | 'vessel' | 'origin_port' | 'dest_port' | 'etd' | 'eta' | 'cutoff' | 'free_until' | 'status' | 'notes'>

export type Snapshot = {
  units: Unit[]
  shipments: Shipment[]
  shares: Share[]
  members: Member[]
  invites: Invite[]
  recent: UnitEvent[] // latest status changes, newest first
  shippedAt: Record<string, string> // unit id → first time it was marked shipped
  docKinds: Record<string, DocKind[]> // unit id → kinds of documents on file
}

/** Everything the app can do. A demo implementation backs the screenshots and tests. */
export type Api = {
  load(): Promise<Snapshot>
  setStatus(status: Status, note: string, opts: { ids?: string[]; vins?: string[] }): Promise<SetStatusResult>
  importUnits(units: ParsedUnit[], onProgress?: (done: number) => void): Promise<void>
  updateUnit(id: string, patch: Partial<Unit>): Promise<void>
  deleteUnit(id: string): Promise<void>
  unitEvents(unitId: string): Promise<UnitEvent[]>
  createShipment(s: ShipmentInput, unitIds: string[]): Promise<string>
  updateShipment(id: string, patch: Partial<ShipmentInput>): Promise<void>
  setUnitsShipment(unitIds: string[], shipmentId: string | null): Promise<void>
  deleteShipment(id: string): Promise<void>
  listDocs(unitId: string): Promise<UnitDoc[]>
  uploadDoc(unitId: string, file: File, kind: DocKind): Promise<void>
  docUrl(path: string): Promise<string>
  deleteDoc(doc: UnitDoc): Promise<void>
  createShare(client: string): Promise<void>
  setShareRevoked(id: string, revoked: boolean): Promise<void>
  invite(email: string): Promise<void>
  cancelInvite(id: string): Promise<void>
  removeMember(userId: string): Promise<void>
  renameOrg(name: string): Promise<void>
  /** Activity log (v5). null when the database doesn't have it yet. */
  activity(opts?: { entityId?: string; limit?: number }): Promise<Activity[] | null>
  /** Purchase orders (v5). null when the database doesn't have them yet. */
  listPOs(): Promise<PurchaseOrder[] | null>
  savePO(po: Omit<PurchaseOrder, 'id' | 'created_at'> & { id?: string }): Promise<string>
  deletePO(id: string): Promise<void>
  /** Supplier and forwarder links (v6). null when the database doesn't have them yet. */
  listPartnerLinks(): Promise<PartnerLink[] | null>
  createPartnerLink(kind: PartnerLink['kind'], name: string): Promise<void>
  setPartnerRevoked(id: string, revoked: boolean): Promise<void>
}

/** A missing v5 table shows up as one of these errors; the app then hides or explains the feature. */
const missingTable = (msg: string) => /relation .* does not exist|could not find the table|schema cache/i.test(msg)

/** cutoff and free_until arrive with v4-money-deadlines.sql. Leave them out when blank so an older database still accepts the row. */
function withoutEmptyV4<T extends Partial<ShipmentInput>>(s: T): T {
  const out = { ...s }
  if (!out.cutoff) delete out.cutoff
  if (!out.free_until) delete out.free_until
  return out
}

/** Turns a missing-column error from an older database into a plain message. */
function explain(msg: string) {
  return /column .*(costs|sale_price|cutoff|free_until|payments|received|purchase_orders|activity|profile|partner_links)/i.test(msg) || /(costs|sale_price|cutoff|free_until|payments|received|purchase_orders|activity|profile|partner_links).*schema cache/i.test(msg)
    ? 'This needs a quick database update (v4) before it can be saved. Ask your Zarpe admin.'
    : msg
}

const must = <T,>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(explain(r.error.message))
  return r.data
}

async function pageAll<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const rows = must(await q(from, from + 999)) ?? []
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}

const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))

const safeName = (s: string) => s.normalize('NFKD').replace(/[^\w.-]+/g, '_').slice(-80)

export function supabaseApi(orgId: string): Api {
  const sb = () => supabase()
  return {
    async load() {
      const [units, shipments, shares, members, invites, recent, shipped, docs] = await Promise.all([
        pageAll<Unit>((a, b) => sb().from('units').select('*').eq('org_id', orgId).order('purchase_date', { ascending: false, nullsFirst: false }).order('vin').range(a, b)),
        pageAll<Shipment>((a, b) => sb().from('shipments').select('*').eq('org_id', orgId).order('created_at', { ascending: false }).range(a, b)),
        sb().from('shares').select('*').eq('org_id', orgId).order('client').then(must),
        sb().from('org_members').select('user_id,email,role,created_at').eq('org_id', orgId).order('created_at').then(must),
        sb().from('org_invites').select('id,email,role,accepted_at,created_at').eq('org_id', orgId).is('accepted_at', null).order('created_at').then(must),
        sb().from('unit_events').select('id,unit_id,status,note,user_id,created_at').eq('org_id', orgId).order('created_at', { ascending: false }).limit(40).then(must),
        pageAll<{ unit_id: string; created_at: string }>((a, b) => sb().from('unit_events').select('unit_id,created_at').eq('org_id', orgId).eq('status', 'shipped').order('created_at').range(a, b)),
        pageAll<{ unit_id: string; kind: DocKind }>((a, b) => sb().from('unit_docs').select('unit_id,kind').eq('org_id', orgId).range(a, b)),
      ])
      const shippedAt: Record<string, string> = {}
      for (const e of shipped) shippedAt[e.unit_id] ??= e.created_at
      const docKinds: Record<string, DocKind[]> = {}
      for (const d of docs) (docKinds[d.unit_id] ??= []).push(d.kind)
      return {
        units: units.map((u) => ({ ...u, cost: u.cost === null ? null : Number(u.cost), sale_price: u.sale_price == null ? null : Number(u.sale_price) })),
        shipments,
        shares: shares as Share[],
        members: members as Member[],
        invites: invites as Invite[],
        recent: recent as UnitEvent[],
        shippedAt,
        docKinds,
      }
    },
    async setStatus(status, note, { ids, vins }) {
      return must(
        await sb().rpc('set_status', { p_org: orgId, p_status: status, p_note: note || null, p_ids: ids ?? null, p_vins: vins ?? null }),
      ) as SetStatusResult
    },
    async importUnits(units, onProgress) {
      // Upsert by VIN. Status is never sent, so re-importing can't reset progress.
      let done = 0
      for (const c of chunks(units, 250)) {
        must(await sb().from('units').upsert(c.map((u) => ({ ...u, org_id: orgId })), { onConflict: 'org_id,vin' }))
        onProgress?.((done += c.length))
      }
    },
    async updateUnit(id, patch) {
      must(await sb().from('units').update(patch).eq('id', id))
    },
    async deleteUnit(id) {
      must(await sb().from('units').delete().eq('id', id))
    },
    async unitEvents(unitId) {
      return must(await sb().from('unit_events').select('id,unit_id,status,note,user_id,created_at').eq('unit_id', unitId).order('created_at', { ascending: false })) as UnitEvent[]
    },
    async createShipment(s, unitIds) {
      const row = must(await sb().from('shipments').insert({ ...withoutEmptyV4(s), org_id: orgId }).select('id').single()) as { id: string }
      if (unitIds.length) await this.setUnitsShipment(unitIds, row.id)
      return row.id
    },
    async updateShipment(id, patch) {
      must(await sb().from('shipments').update(withoutEmptyV4(patch)).eq('id', id))
    },
    async setUnitsShipment(unitIds, shipmentId) {
      for (const c of chunks(unitIds, 200)) must(await sb().from('units').update({ shipment_id: shipmentId }).in('id', c))
    },
    async deleteShipment(id) {
      must(await sb().from('shipments').delete().eq('id', id))
    },
    async listDocs(unitId) {
      return must(await sb().from('unit_docs').select('id,unit_id,kind,name,path,size,created_at').eq('unit_id', unitId).order('created_at', { ascending: false })) as UnitDoc[]
    },
    async uploadDoc(unitId, file, kind) {
      const path = `${orgId}/${unitId}/${crypto.randomUUID().slice(0, 8)}-${safeName(file.name)}`
      const up = await sb().storage.from('unit-docs').upload(path, file, { contentType: file.type || undefined })
      if (up.error) throw new Error(up.error.message)
      must(await sb().from('unit_docs').insert({ org_id: orgId, unit_id: unitId, kind, name: file.name, path, size: file.size }))
    },
    async docUrl(path) {
      const r = await sb().storage.from('unit-docs').createSignedUrl(path, 3600)
      if (r.error) throw new Error(r.error.message)
      return r.data.signedUrl
    },
    async deleteDoc(doc) {
      await sb().storage.from('unit-docs').remove([doc.path])
      must(await sb().from('unit_docs').delete().eq('id', doc.id))
    },
    async createShare(client) {
      must(await sb().from('shares').upsert({ org_id: orgId, client, revoked: false }, { onConflict: 'org_id,client' }))
    },
    async setShareRevoked(id, revoked) {
      must(await sb().from('shares').update({ revoked }).eq('id', id))
    },
    async invite(email) {
      must(await sb().from('org_invites').upsert({ org_id: orgId, email: email.trim().toLowerCase() }, { onConflict: 'org_id,email' }))
    },
    async cancelInvite(id) {
      must(await sb().from('org_invites').delete().eq('id', id))
    },
    async removeMember(userId) {
      must(await sb().rpc('remove_member', { p_org: orgId, p_user: userId }))
    },
    async renameOrg(name) {
      must(await sb().from('orgs').update({ name: name.trim() }).eq('id', orgId))
    },
    async activity({ entityId, limit = 200 } = {}) {
      let q = sb().from('activity').select('id,user_id,email,entity,entity_id,label,action,changes,created_at').eq('org_id', orgId)
      if (entityId) q = q.eq('entity_id', entityId)
      const r = await q.order('created_at', { ascending: false }).limit(limit)
      if (r.error) {
        if (missingTable(r.error.message)) return null
        throw new Error(r.error.message)
      }
      return r.data as Activity[]
    },
    async listPOs() {
      const r = await sb().from('purchase_orders').select('*').eq('org_id', orgId).order('created_at', { ascending: false })
      if (r.error) {
        if (missingTable(r.error.message)) return null
        throw new Error(r.error.message)
      }
      return r.data as PurchaseOrder[]
    },
    async savePO({ id, ...po }) {
      if (id) {
        must(await sb().from('purchase_orders').update(po).eq('id', id))
        return id
      }
      return (must(await sb().from('purchase_orders').insert({ ...po, org_id: orgId }).select('id').single()) as { id: string }).id
    },
    async deletePO(id) {
      must(await sb().from('purchase_orders').delete().eq('id', id))
    },
    async listPartnerLinks() {
      const r = await sb().from('partner_links').select('id,kind,name,token,revoked,created_at').eq('org_id', orgId).order('name')
      if (r.error) {
        if (missingTable(r.error.message)) return null
        throw new Error(r.error.message)
      }
      return r.data as PartnerLink[]
    },
    async createPartnerLink(kind, name) {
      must(await sb().from('partner_links').upsert({ org_id: orgId, kind, name, revoked: false }, { onConflict: 'org_id,kind,name' }))
    },
    async setPartnerRevoked(id, revoked) {
      must(await sb().from('partner_links').update({ revoked }).eq('id', id))
    },
  }
}

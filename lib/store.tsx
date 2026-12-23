'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Api, Snapshot } from './api'
import { shipmentInfo } from './labels'
import type { Org, Shipment, ShipmentStatus, Unit } from './types'

export type ModalState =
  | { type: 'import' }
  | { type: 'vins' }
  | { type: 'cleanup' }
  | { type: 'readDoc' }
  | { type: 'newShipment'; unitIds: string[]; onDone?: () => void }
  | { type: 'addToShipment'; unitIds: string[]; onDone?: () => void }
  | null

export type Toast = { id: number; text: string; tone: 'ok' | 'error' }

export type ClientStat = { name: string; total: number; active: number; atPort: number; shipped: number; delivered: number; lastAt: string }

type Ctx = {
  org: Org
  me: { id: string; email: string }
  api: Api
  data: Snapshot | null
  reload: () => Promise<void>
  /** Runs a change, reloads, and shows a toast. Returns undefined on failure. */
  run: <T>(f: () => Promise<T>, success?: string | ((r: T) => string)) => Promise<T | undefined>
  toast: (text: string, tone?: Toast['tone']) => void
  toasts: Toast[]
  modal: ModalState
  setModal: (m: ModalState) => void
  unitId: string | null
  openUnit: (id: string | null) => void
  shipmentId: string | null
  openShipment: (id: string | null) => void
  unitsById: Map<string, Unit>
  shipmentsById: Map<string, Shipment>
  clients: ClientStat[]
  setShipmentStatus: (s: Shipment, status: ShipmentStatus) => Promise<void>
}

const C = createContext<Ctx | null>(null)

export function useStore() {
  const c = useContext(C)
  if (!c) throw new Error('useStore outside provider')
  return c
}

let toastId = 0

export function StoreProvider({ org, me, api, children }: { org: Org; me: Ctx['me']; api: Api; children: ReactNode }) {
  const [data, setData] = useState<Snapshot | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [modal, setModal] = useState<ModalState>(null)
  const [unitId, openUnit] = useState<string | null>(null)
  const [shipmentId, openShipment] = useState<string | null>(null)

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = ++toastId
    setToasts((t) => [...t, { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 7000 : 3500)
  }, [])

  const reload = useCallback(async () => {
    try {
      setData(await api.load())
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }, [api, toast])

  useEffect(() => {
    reload()
  }, [reload])

  const run = useCallback(
    async <T,>(f: () => Promise<T>, success?: string | ((r: T) => string)) => {
      try {
        const r = await f()
        await reload()
        if (success) toast(typeof success === 'function' ? success(r) : success)
        return r
      } catch (e) {
        toast((e as Error).message, 'error')
        await reload()
        return undefined
      }
    },
    [reload, toast],
  )

  const unitsById = useMemo(() => new Map((data?.units ?? []).map((u) => [u.id, u])), [data])
  const shipmentsById = useMemo(() => new Map((data?.shipments ?? []).map((s) => [s.id, s])), [data])

  const clients = useMemo(() => {
    const m = new Map<string, ClientStat>()
    for (const u of data?.units ?? []) {
      if (!u.client) continue
      const c = m.get(u.client) ?? { name: u.client, total: 0, active: 0, atPort: 0, shipped: 0, delivered: 0, lastAt: u.status_at }
      c.total++
      if (u.status === 'delivered') c.delivered++
      else c.active++
      if (u.status === 'at_port') c.atPort++
      if (u.status === 'shipped') c.shipped++
      if (u.status_at > c.lastAt) c.lastAt = u.status_at
      m.set(u.client, c)
    }
    return [...m.values()].sort((a, b) => b.active - a.active || b.total - a.total)
  }, [data])

  /** Changing a shipment's status moves all its units along (e.g. Sailed → Shipped). */
  const setShipmentStatus = useCallback(
    async (s: Shipment, status: ShipmentStatus) => {
      const target = shipmentInfo(status).unitStatus
      const ids = (data?.units ?? []).filter((u) => u.shipment_id === s.id).map((u) => u.id)
      await run(
        async () => {
          await api.updateShipment(s.id, { status })
          if (target && ids.length) return api.setStatus(target, `BL ${s.ref} · ${shipmentInfo(status).en}`, { ids })
          return null
        },
        (r) => (r && r.updated ? `${shipmentInfo(status).en} · ${r.updated} unit${r.updated === 1 ? '' : 's'} updated` : `Shipment marked ${shipmentInfo(status).en}`),
      )
    },
    [api, data, run],
  )

  const value: Ctx = {
    org,
    me,
    api,
    data,
    reload,
    run,
    toast,
    toasts,
    modal,
    setModal,
    unitId,
    openUnit,
    shipmentId,
    openShipment,
    unitsById,
    shipmentsById,
    clients,
    setShipmentStatus,
  }
  return <C.Provider value={value}>{children}</C.Provider>
}

import { KINDS, statusInfo } from './labels'
import { daysInStatus, displayVin } from './format'
import type { Shipment, Unit } from './types'

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function unitsToCsv(units: Unit[], shipments: Shipment[]): string {
  const ship = new Map(shipments.map((s) => [s.id, s]))
  const head = ['VIN', 'Type', 'Description', 'Client', 'Supplier', 'Purchased', 'Port of loading', 'Status', 'Days in status', 'BL / booking', 'Vessel', 'ETA', 'Invoice', 'Notes']
  const rows = units.map((u) => {
    const s = u.shipment_id ? ship.get(u.shipment_id) : undefined
    return [
      displayVin(u), KINDS[u.kind].en, u.description, u.client, u.supplier, u.purchase_date, u.port,
      statusInfo(u.status).en, daysInStatus(u), s?.ref, s?.vessel, s?.eta, u.invoice, u.notes,
    ]
  })
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\n')
}

export function download(name: string, text: string) {
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

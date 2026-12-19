'use client'

import { AlertTriangle, Clock } from 'lucide-react'
import { ISSUES, STALE_DAYS, statusInfo } from '@/lib/labels'
import { daysInStatus } from '@/lib/format'
import type { Unit } from '@/lib/types'
import { Pill } from './ui'

/** Why a unit needs attention, as a small pill. */
export function Reason({ u }: { u: Unit }) {
  if (u.issues.includes('missing_vin')) return <Pill tone="rose"><AlertTriangle className="h-3 w-3" />No VIN</Pill>
  if (u.issues.includes('vin_check') || u.issues.includes('vin_length')) return <Pill tone="rose"><AlertTriangle className="h-3 w-3" />VIN typo</Pill>
  if (u.issues.length) return <Pill tone="amber"><AlertTriangle className="h-3 w-3" />{ISSUES[u.issues[0]].split(' ').slice(0, 3).join(' ')}</Pill>
  const d = daysInStatus(u)
  if (STALE_DAYS[u.status] !== undefined && d > STALE_DAYS[u.status]!)
    return <Pill tone="amber"><Clock className="h-3 w-3" />{d}d {u.status === 'purchased' ? 'since purchase' : `at ${statusInfo(u.status).en.toLowerCase()}`}</Pill>
  return null
}


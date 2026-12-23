'use client'
// Live tracking card in the shipment drawer: follows the BL with the carrier
// and offers to copy the latest vessel, ETD and ETA onto the shipment.
import { useEffect, useState } from 'react'
import { Radar, RefreshCw } from 'lucide-react'
import { Button, cx } from '@/components/ui'
import { checkTracking, startTracking, type Tracked } from '@/lib/ai/client'
import { fmtDate } from '@/lib/format'
import type { Shipment } from '@/lib/types'

const keyFor = (id: string) => `zarpe.track.${id}`

export function LiveTrack({ s, onApply }: { s: Shipment; onApply: (patch: Partial<Shipment>) => void }) {
  const [t, setT] = useState<Tracked | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function refresh(id: string) {
    setBusy(true); setErr('')
    try { setT(await checkTracking(id)) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  useEffect(() => {
    setT(null); setErr('')
    const id = typeof window !== 'undefined' ? localStorage.getItem(keyFor(s.id)) : null
    if (id) void refresh(id)
  }, [s.id])

  async function start() {
    setBusy(true); setErr('')
    try {
      const r = await startTracking(s.ref)
      if (r.id) localStorage.setItem(keyFor(s.id), r.id)
      setT(r)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  const live = t?.shipment
  const changes: Partial<Shipment> = {}
  if (live) {
    if (live.vessel && live.vessel !== s.vessel) changes.vessel = live.vessel
    if (live.etd && live.etd !== s.etd) changes.etd = live.etd
    if (live.eta && live.eta !== s.eta) changes.eta = live.eta
    if (live.carrier && !s.carrier) changes.carrier = live.carrier
  }
  const n = Object.keys(changes).length

  return (
    <div className="mt-4 border border-line bg-shoal p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-mono text-xs uppercase tracking-wide text-muted">
          <Radar className={cx('h-4 w-4', live ? 'text-emerald-700' : 'text-muted')} /> Live tracking
        </span>
        {t?.id ? (
          <button onClick={() => refresh(t.id!)} disabled={busy} className="flex items-center gap-1 text-xs text-brand-700 hover:underline disabled:opacity-50">
            <RefreshCw className={cx('h-3 w-3', busy && 'animate-spin')} /> Check now
          </button>
        ) : (
          <Button size="sm" onClick={start} disabled={busy}>{busy ? 'Starting…' : `Track ${s.ref}`}</Button>
        )}
      </div>
      {!t && !err && <p className="mt-2 text-xs text-muted">Follows this BL with the carrier and keeps vessel, ETD and ETA up to date.</p>}
      {t?.status === 'pending' && <p className="mt-2 text-xs text-muted">Asking the carrier. This usually takes a few minutes; check back soon.</p>}
      {t?.status === 'failed' && <p className="mt-2 text-xs text-rose-700">{t.error}</p>}
      {err && <p className="mt-2 text-xs text-rose-700">{err}</p>}
      {live && (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs">
            <div><div className="text-muted">VESSEL</div><div className="text-ink">{live.vessel ?? '—'}{live.voyage ? ` / ${live.voyage}` : ''}</div></div>
            <div><div className="text-muted">{live.departed ? 'SAILED' : 'ETD'}</div><div className="text-ink">{live.etd ? fmtDate(live.etd, 'MMM d') : '—'}</div></div>
            <div><div className="text-muted">{live.arrived ? 'ARRIVED' : 'ETA'}</div><div className={cx(s.eta && live.eta && live.eta > s.eta ? 'text-rose-700' : 'text-ink')}>{live.eta ? fmtDate(live.eta, 'MMM d') : '—'}</div></div>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
            <span>{live.carrier}{live.checked_at ? ` · checked ${fmtDate(live.checked_at, 'MMM d, h:mm a')}` : ''}</span>
            {n > 0 && <Button size="sm" onClick={() => onApply(changes)}>Update shipment ({n})</Button>}
          </div>
        </>
      )}
    </div>
  )
}

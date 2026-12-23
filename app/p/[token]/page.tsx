'use client'

// Partner page for a supplier or a forwarder, opened from a link with no login.
// Suppliers mark units ready for pickup or titles sent; forwarders enter the
// booking and mark units at port or shipped. Everything lands in unit history.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { es as esLocale } from 'date-fns/locale'
import { Check } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { statusInfo, type Lang } from '@/lib/labels'
import type { Status } from '@/lib/types'
import { StatusBadge, cx } from '@/components/ui'

type PUnit = {
  vin: string; description: string | null; status: Status; status_at: string; purchase_date: string | null; price: number | null; paid: number | null; port: string | null
  shipment: { ref: string; vessel: string | null; dest_port: string | null; etd: string | null; eta: string | null; cutoff: string | null } | null
  partner_note: string | null
}
type Portal = { org: string; kind: 'supplier' | 'forwarder'; name: string; units: PUnit[] }

const T = {
  es: {
    supplier: 'Portal de proveedor', forwarder: 'Portal de agente de carga', units: 'unidades', select: 'Seleccione unidades y elija una acción.', all: 'Todas',
    ready: 'Listas para recoger', title: 'Título enviado', atPort: 'En puerto', shipped: 'Embarcadas', booking: 'Asignar a booking / BL', note: 'Nota',
    ref: 'BL o booking', vessel: 'Buque', etd: 'Salida', eta: 'Llegada', send: 'Enviar', done: 'Listo. Actualizado.', invalid: 'Este enlace no es válido o fue desactivado.',
    paid: 'Pagado', due: 'Pendiente', bought: 'Compra', none: 'No hay unidades pendientes.', sel: 'seleccionadas',
  },
  en: {
    supplier: 'Supplier portal', forwarder: 'Forwarder portal', units: 'units', select: 'Select units, then choose an action.', all: 'All',
    ready: 'Ready for pickup', title: 'Title sent', atPort: 'At port', shipped: 'Shipped', booking: 'Assign to booking / BL', note: 'Note',
    ref: 'BL or booking', vessel: 'Vessel', etd: 'Departure', eta: 'Arrival', send: 'Send', done: 'Done. Updated.', invalid: 'This link is not valid or was turned off.',
    paid: 'Paid', due: 'Due', bought: 'Bought', none: 'No open units.', sel: 'selected',
  },
}
const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

async function demoPortal(token: string): Promise<Portal | null> {
  const m = token.match(/^demo-(supplier|forwarder)-(.+)$/)
  if (!m) return null
  const d = await fetch('/demo.json').then((r) => r.json())
  const name = decodeURIComponent(m[2])
  const kind = m[1] as Portal['kind']
  const ships = new Map(d.shipments.map((s: { id: string }) => [s.id, s]))
  const units = d.units
    .filter((u: { supplier: string; forwarder: string; status: string }) => (kind === 'supplier' ? u.supplier : u.forwarder) === name && u.status !== 'delivered')
    .map((u: Record<string, unknown>) => ({
      ...u,
      price: kind === 'supplier' ? u.cost : null,
      paid: kind === 'supplier' ? ((u.payments as { amount: number }[]) ?? []).reduce((a, p) => a + p.amount, 0) : null,
      shipment: kind === 'forwarder' && u.shipment_id ? ships.get(u.shipment_id as string) : null,
      partner_note: null,
    }))
  return { org: 'Jes International Group', kind, name, units }
}

export default function PartnerPortal({ params }: { params: { token: string } }) {
  const [p, setP] = useState<Portal | null | 'invalid'>(null)
  const [lang, setLang] = useState<Lang>('es')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [mode, setMode] = useState<string | null>(null)
  const [form, setForm] = useState({ note: '', ref: '', vessel: '', etd: '', eta: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const t = T[lang]
  const demo = process.env.NEXT_PUBLIC_DEMO === '1'

  const load = useCallback(() => {
    if (demo) return demoPortal(params.token).then((r) => setP(r ?? 'invalid'))
    return supabase()
      .rpc('partner_portal', { p_token: params.token })
      .then(({ data }) => setP((data as Portal | null) ?? 'invalid'))
  }, [demo, params.token])
  useEffect(() => {
    load()
  }, [load])

  const units = useMemo(() => (p && p !== 'invalid' ? p.units : []), [p])
  if (p === null) return <div className="p-10 font-mono text-sm text-muted">Loading…</div>
  if (p === 'invalid') return <div className="p-10 text-sm text-ink">{t.invalid}</div>

  const actions = p.kind === 'supplier' ? [['ready', t.ready], ['title_sent', t.title], ['note', t.note]] : [['booking', t.booking], ['at_port', t.atPort], ['shipped', t.shipped], ['note', t.note]]
  const toggle = (v: string) => setSel((s) => { const n = new Set(s); if (n.has(v)) n.delete(v); else n.add(v); return n })

  async function send() {
    if (!mode || !sel.size) return
    setBusy(true)
    setMsg(null)
    try {
      if (!demo) {
        const { error } = await supabase().rpc('partner_update', {
          p_token: params.token, p_vins: [...sel], p_action: mode, p_note: form.note || null,
          p_ref: form.ref || null, p_vessel: form.vessel || null, p_etd: form.etd || null, p_eta: form.eta || null,
        })
        if (error) throw new Error(error.message)
      }
      setMsg({ ok: true, text: t.done })
      setSel(new Set())
      setMode(null)
      setForm({ note: '', ref: '', vessel: '', etd: '', eta: '' })
      await load()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const fmt = (d: string | null) => (d ? format(parseISO(d), 'd MMM yyyy', lang === 'es' ? { locale: esLocale } : undefined) : '—')
  const input = 'h-9 w-full border border-line bg-canvas px-2.5 font-mono text-sm text-ink focus:border-brand-600 focus:outline-none'

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <span className="flex h-7 w-7 items-center justify-center bg-route font-mono font-semibold text-onbrand">Z</span>
          <div className="min-w-0">
            <div className="font-mono text-xs uppercase tracking-wider text-brand-700">{p.kind === 'supplier' ? t.supplier : t.forwarder} · {p.org}</div>
            <div className="truncate font-semibold text-ink">{p.name}</div>
          </div>
          <div className="ml-auto flex border border-line font-mono text-xs">
            {(['es', 'en'] as Lang[]).map((l) => (
              <button key={l} onClick={() => setLang(l)} className={cx('px-2 py-1 uppercase', lang === l ? 'bg-brand-600 text-onbrand' : 'text-muted')}>{l}</button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 pb-40">
        <p className="mb-3 text-sm text-muted">{units.length} {t.units}. {t.select}</p>
        {msg && <div className={cx('mb-3 border-l-2 px-3 py-2 text-sm', msg.ok ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-rose-500 bg-rose-50 text-rose-800')}>{msg.text}</div>}
        {units.length === 0 ? (
          <p className="text-sm text-muted">{t.none}</p>
        ) : (
          <div className="border border-line bg-panel">
            <div className="flex items-center gap-3 border-b border-line px-3 py-2 text-xs text-muted">
              <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={sel.size === units.length} onChange={() => setSel(sel.size === units.length ? new Set() : new Set(units.map((u) => u.vin)))} aria-label={t.all} />
              <span className="font-mono uppercase">{t.all}</span>
            </div>
            <ul className="divide-y divide-line">
              {units.map((u) => (
                <li key={u.vin}>
                  <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-slate-50">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" checked={sel.has(u.vin)} onChange={() => toggle(u.vin)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-vin text-[14px] text-ink">{u.vin}</span>
                        <StatusBadge status={u.status} lang={lang} />
                      </span>
                      <span className="block text-[13px] text-muted">
                        {[u.description, p.kind === 'supplier' ? `${t.bought} ${fmt(u.purchase_date)}` : u.port, u.shipment && `${u.shipment.ref}${u.shipment.vessel ? ` · ${u.shipment.vessel}` : ''}${u.shipment.eta ? ` · ETA ${fmt(u.shipment.eta)}` : ''}`].filter(Boolean).join(' · ')}
                      </span>
                      {u.partner_note && <span className="block text-xs text-brand-700">{u.partner_note}</span>}
                    </span>
                    {p.kind === 'supplier' && u.price != null && (
                      <span className="text-right font-mono text-[13px] tabular-nums">
                        <span className="block text-ink">{usd(u.price)}</span>
                        <span className={cx('block text-xs', (u.paid ?? 0) >= u.price ? 'text-emerald-500' : 'text-brand-700')}>
                          {(u.paid ?? 0) >= u.price ? t.paid : `${t.due} ${usd(u.price - (u.paid ?? 0))}`}
                        </span>
                      </span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>

      {sel.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-brand-600 bg-panel">
          <div className="mx-auto max-w-5xl space-y-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-2 font-mono text-sm text-brand-700">{sel.size} {t.sel}</span>
              {actions.map(([k, label]) => (
                <button key={k} onClick={() => setMode(k)} className={cx('border px-3 py-1.5 text-sm', mode === k ? 'border-brand-600 bg-brand-600 text-onbrand' : 'border-line text-ink hover:border-brand-600')}>{label}</button>
              ))}
            </div>
            {mode && (
              <div className="grid gap-2 sm:grid-cols-6">
                {mode === 'booking' && (
                  <>
                    <input className={cx(input, 'sm:col-span-2')} placeholder={t.ref} value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value.toUpperCase() })} />
                    <input className={cx(input, 'sm:col-span-2')} placeholder={t.vessel} value={form.vessel} onChange={(e) => setForm({ ...form, vessel: e.target.value })} />
                    <input type="date" className={input} aria-label={t.etd} value={form.etd} onChange={(e) => setForm({ ...form, etd: e.target.value })} />
                    <input type="date" className={input} aria-label={t.eta} value={form.eta} onChange={(e) => setForm({ ...form, eta: e.target.value })} />
                  </>
                )}
                <input className={cx(input, 'sm:col-span-5')} placeholder={t.note} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                <button onClick={send} disabled={busy || (mode === 'booking' && !form.ref.trim())} className="flex h-9 items-center justify-center gap-1.5 bg-brand-600 px-4 text-sm font-semibold text-onbrand disabled:opacity-50">
                  <Check className="h-4 w-4" /> {t.send}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

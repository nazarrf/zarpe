'use client'

// Export cost calculator: what a unit will cost landed at the buyer's port, and
// the price to quote for a target margin. Rates are the company's own (saved in
// this browser); freight also shows what past shipments actually cost.
import { useEffect, useMemo, useState } from 'react'
import { Calculator, Copy, Check } from 'lucide-react'
import { useStore } from '@/lib/store'
import { line } from '@/lib/money'
import { usd } from '@/lib/format'
import { Button, Field, Input, PageHeader, Select, Spinner, cx } from '@/components/ui'

type Rates = { inlinePerMile: number; roro: number; flatrack: number; container: number; aes: number; title: number; port: number; forwarder: number; insurancePct: number }
const EXAMPLE: Rates = { inlinePerMile: 2.5, roro: 0, flatrack: 0, container: 0, aes: 0, title: 0, port: 0, forwarder: 0, insurancePct: 0 }
const METHODS = [
  { key: 'roro', en: 'Ro-Ro (drive on)', per: 1 },
  { key: 'flatrack', en: '40ft flat rack', per: 1 },
  { key: 'container', en: '40ft container', per: 1 },
] as const
type Method = (typeof METHODS)[number]['key']

const rateKey = (org: string) => `zarpe.rates.${org}`
const n = (s: string | number) => Number(String(s).replace(/[$,\s%]/g, '')) || 0

export default function CalculatorPage() {
  const { data, org } = useStore()
  const [rates, setRates] = useState<Rates | null>(null)
  const [f, setF] = useState({ units: '1', price: '', repairs: '', miles: '', method: 'roro' as Method, dest: '', margin: '15', incoterm: 'CIF' as 'CIF' | 'FOB' })
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    try {
      setRates({ ...EXAMPLE, ...JSON.parse(localStorage.getItem(rateKey(org.id)) ?? '{}') })
    } catch {
      setRates(EXAMPLE)
    }
  }, [org.id])

  // What freight actually cost per unit, by destination port, from units with an actual freight cost.
  const history = useMemo(() => {
    const m = new Map<string, { sum: number; n: number }>()
    if (!data) return m
    const dest = new Map(data.shipments.map((s) => [s.id, s.dest_port?.toUpperCase().trim()]))
    for (const u of data.units) {
      const a = line(u, 'freight').act
      const d = u.shipment_id ? dest.get(u.shipment_id) : undefined
      if (a && d) {
        const r = m.get(d) ?? { sum: 0, n: 0 }
        r.sum += a
        r.n++
        m.set(d, r)
      }
    }
    return m
  }, [data])
  const ports = useMemo(() => [...new Set((data?.shipments ?? []).map((s) => s.dest_port?.toUpperCase().trim()).filter(Boolean))].sort() as string[], [data])

  if (!data || !rates) return <Spinner />

  const setRate = (k: keyof Rates, v: string) => {
    const r = { ...rates, [k]: n(v) }
    setRates(r)
    localStorage.setItem(rateKey(org.id), JSON.stringify(r))
  }
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))

  const hist = f.dest ? history.get(f.dest.toUpperCase().trim()) : undefined
  const histAvg = hist ? hist.sum / hist.n : null
  const freight = rates[f.method] || histAvg || 0
  const units = Math.max(1, Math.round(n(f.units)))
  const buy = n(f.price)
  const lines = [
    { k: 'Purchase price', v: buy },
    { k: 'Repairs and prep', v: n(f.repairs) },
    { k: 'Trucking to port', v: n(f.miles) * rates.inlinePerMile },
    { k: 'AES filing', v: rates.aes },
    { k: 'Title and paperwork', v: rates.title },
    { k: 'Port and terminal', v: rates.port },
    { k: 'Forwarder', v: rates.forwarder },
  ]
  const fob = lines.reduce((a, l) => a + l.v, 0)
  const ocean = f.incoterm === 'CIF' ? freight : 0
  const insurance = f.incoterm === 'CIF' ? ((buy + ocean) * rates.insurancePct) / 100 : 0
  const cost = fob + ocean + insurance
  const m = n(f.margin) / 100
  const quote = m < 1 ? cost / (1 - m) : cost
  const profit = quote - cost

  const quoteText = `Cotización ${f.incoterm}${f.dest ? ` ${f.dest}` : ''}: ${units} unidad${units === 1 ? '' : 'es'} a ${usd(Math.ceil(quote / 50) * 50)} c/u. Total ${usd(Math.ceil(quote / 50) * 50 * units)}.`

  return (
    <>
      <PageHeader title="Cost calculator" subtitle="Price a unit before you buy it: landed cost at the buyer's port and the price to quote for your margin." />
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <section className="border border-line bg-panel p-4">
            <h2 className="mb-3 text-sm">This deal</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Units"><Input value={f.units} inputMode="numeric" onChange={(e) => set('units', e.target.value)} className="font-mono" /></Field>
              <Field label="Price per unit"><Input value={f.price} inputMode="decimal" onChange={(e) => set('price', e.target.value)} placeholder="8,200" className="font-mono" /></Field>
              <Field label="Repairs per unit"><Input value={f.repairs} inputMode="decimal" onChange={(e) => set('repairs', e.target.value)} placeholder="0" className="font-mono" /></Field>
              <Field label="Miles to port"><Input value={f.miles} inputMode="numeric" onChange={(e) => set('miles', e.target.value)} placeholder="350" className="font-mono" /></Field>
              <Field label="Ship by">
                <Select value={f.method} onChange={(e) => set('method', e.target.value)}>{METHODS.map((x) => <option key={x.key} value={x.key}>{x.en}</option>)}</Select>
              </Field>
              <Field label="Destination port">
                <Input list="calc-ports" value={f.dest} onChange={(e) => set('dest', e.target.value.toUpperCase())} placeholder="IQUIQUE" />
                <datalist id="calc-ports">{ports.map((p) => <option key={p} value={p} />)}</datalist>
              </Field>
              <Field label="Quote as">
                <Select value={f.incoterm} onChange={(e) => set('incoterm', e.target.value)}>
                  <option value="CIF">CIF (freight and insurance included)</option>
                  <option value="FOB">FOB (at the US port)</option>
                </Select>
              </Field>
              <Field label="Target margin %"><Input value={f.margin} inputMode="decimal" onChange={(e) => set('margin', e.target.value)} className="font-mono" /></Field>
            </div>
          </section>

          <section className="border border-line bg-panel p-4">
            <h2 className="mb-1 text-sm">Your rates</h2>
            <p className="mb-3 text-xs text-muted">Per unit, in USD. Saved for next time. Leave ocean freight at 0 to use what past shipments to that port actually cost.</p>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {(
                [
                  ['inlinePerMile', 'Trucking $/mile'],
                  ['roro', 'Ro-Ro freight'],
                  ['flatrack', 'Flat rack freight'],
                  ['container', 'Container freight'],
                  ['insurancePct', 'Insurance %'],
                  ['aes', 'AES filing'],
                  ['title', 'Title / notary'],
                  ['port', 'Port / terminal'],
                  ['forwarder', 'Forwarder fee'],
                ] as [keyof Rates, string][]
              ).map(([k, label]) => (
                <Field key={k} label={label}><Input defaultValue={rates[k] || ''} inputMode="decimal" onBlur={(e) => setRate(k, e.target.value)} placeholder="0" className="font-mono" /></Field>
              ))}
            </div>
          </section>
        </div>

        <aside className="h-fit border border-brand-300 bg-panel">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <Calculator className="h-4 w-4 text-brand-600" />
            <span className="font-mono text-xs uppercase tracking-wider text-brand-700">Per unit</span>
          </div>
          <dl className="divide-y divide-line font-mono text-[13px]">
            {lines.filter((l) => l.v).map((l) => (
              <div key={l.k} className="flex justify-between px-4 py-1.5"><dt className="text-muted">{l.k}</dt><dd className="tabular-nums text-ink">{usd(l.v)}</dd></div>
            ))}
            <div className="flex justify-between px-4 py-1.5"><dt className="text-ink">FOB cost</dt><dd className="tabular-nums text-ink">{usd(fob)}</dd></div>
            {f.incoterm === 'CIF' && (
              <>
                <div className="flex justify-between px-4 py-1.5">
                  <dt className="text-muted">Ocean freight{!rates[f.method] && histAvg ? <span className="ml-1 text-[11px] text-sky-500">(your avg, {hist!.n} units)</span> : null}</dt>
                  <dd className={cx('tabular-nums', freight ? 'text-ink' : 'text-amber-500')}>{freight ? usd(freight) : 'set a rate'}</dd>
                </div>
                {insurance > 0 && <div className="flex justify-between px-4 py-1.5"><dt className="text-muted">Insurance</dt><dd className="tabular-nums text-ink">{usd(insurance)}</dd></div>}
              </>
            )}
            <div className="flex justify-between bg-shoal px-4 py-2"><dt className="font-semibold text-ink">Landed cost</dt><dd className="font-semibold tabular-nums text-ink">{usd(cost)}</dd></div>
            <div className="flex justify-between px-4 py-2"><dt className="text-muted">Profit at {f.margin || 0}%</dt><dd className="tabular-nums text-emerald-500">{usd(profit)}</dd></div>
          </dl>
          <div className="border-t border-line px-4 py-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-muted">Quote {f.incoterm} per unit</div>
            <div className="mt-1 font-mono text-[34px] leading-none tabular-nums text-brand-700">{usd(quote)}</div>
            {units > 1 && <div className="mt-2 font-mono text-sm text-muted">{units} units: <span className="text-ink">{usd(quote * units)}</span>, profit {usd(profit * units)}</div>}
            <Button
              className="mt-4 w-full"
              icon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              disabled={!buy}
              onClick={async () => {
                await navigator.clipboard.writeText(quoteText).catch(() => window.prompt('Copy', quoteText))
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              }}
            >
              {copied ? 'Copied' : 'Copy quote for WhatsApp (ES)'}
            </Button>
          </div>
        </aside>
      </div>
    </>
  )
}

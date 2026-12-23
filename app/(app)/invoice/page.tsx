'use client'

// Proforma and commercial invoices, in English or Spanish, built from a shipment
// or a selection of units. Every field is editable on the page, then printed or
// saved as PDF from the browser's print dialog.
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Printer } from 'lucide-react'
import { useStore } from '@/lib/store'
import { loadProfile, saveProfile, type CompanyProfile } from '@/lib/company'
import { KINDS } from '@/lib/labels'
import { fmtDate } from '@/lib/format'
import { Button, Field, Input, PageHeader, Select, Spinner, Textarea, cx } from '@/components/ui'
import type { Unit } from '@/lib/types'
import { CURRENCIES } from '@/lib/payments'

type Kind = 'proforma' | 'commercial'
type Lang = 'en' | 'es'

const T = {
  en: {
    proforma: 'Proforma Invoice', commercial: 'Commercial Invoice', no: 'Invoice no.', date: 'Date', seller: 'Seller / Exporter', buyer: 'Buyer / Consignee',
    shipping: 'Shipping', incoterm: 'Incoterm', pol: 'Port of loading', pod: 'Port of discharge', vessel: 'Vessel', bl: 'BL / Booking', item: '#', desc: 'Description',
    vin: 'VIN / Serial', qty: 'Qty', price: 'Unit price', amount: 'Amount', total: 'Total', terms: 'Payment terms', bank: 'Bank details', taxId: 'Tax ID',
    validity: 'This proforma is valid for 15 days.', origin: 'Country of origin: USA. Used equipment.', sign: 'Authorized signature',
  },
  es: {
    proforma: 'Factura Proforma', commercial: 'Factura Comercial', no: 'Factura n.º', date: 'Fecha', seller: 'Vendedor / Exportador', buyer: 'Comprador / Consignatario',
    shipping: 'Embarque', incoterm: 'Incoterm', pol: 'Puerto de carga', pod: 'Puerto de descarga', vessel: 'Buque', bl: 'BL / Reserva', item: '#', desc: 'Descripción',
    vin: 'VIN / Serie', qty: 'Cant.', price: 'Precio unitario', amount: 'Importe', total: 'Total', terms: 'Condiciones de pago', bank: 'Datos bancarios', taxId: 'ID fiscal',
    validity: 'Esta proforma es válida por 15 días.', origin: 'País de origen: EE. UU. Equipo usado.', sign: 'Firma autorizada',
  },
}



export default function InvoicePage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Invoice />
    </Suspense>
  )
}

function Invoice() {
  const { data, org, shipmentsById, unitsById } = useStore()
  const sp = useSearchParams()
  const shipment = sp.get('shipment') ? shipmentsById.get(sp.get('shipment')!) : undefined
  const units: Unit[] = useMemo(() => {
    if (!data) return []
    if (shipment) return data.units.filter((u) => u.shipment_id === shipment.id)
    return (sp.get('units') ?? '').split(',').map((id) => unitsById.get(id)).filter(Boolean) as Unit[]
  }, [data, shipment, sp, unitsById])

  const [kind, setKind] = useState<Kind>((sp.get('type') as Kind) || 'proforma')
  const [lang, setLang] = useState<Lang>((sp.get('lang') as Lang) || 'es')
  const [profile, setProfile] = useState<CompanyProfile | null>(null)
  const [buyer, setBuyer] = useState('')
  const [incoterm, setIncoterm] = useState('FOB Miami')
  const [number, setNumber] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [cur, setCur] = useState('USD')
  const [rate, setRate] = useState('')
  const fx = cur === 'USD' ? 1 : Number(rate) || 0
  // Prices are entered in USD; the paper shows them in the chosen currency.
  const money = (n: number) => `${cur === 'USD' ? '$' : cur + ' '}${(n * fx).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

  useEffect(() => {
    const p = loadProfile(org.id, org.name)
    setProfile(p)
    setNumber(`${kind === 'proforma' ? 'PF' : 'CI'}-${p.nextNumber}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org.id])
  useEffect(() => setBuyer((b) => b || shipment?.client || units[0]?.client || ''), [shipment, units])
  useEffect(() => {
    if (shipment?.origin_port) setIncoterm((i) => (i === 'FOB Miami' ? `FOB ${shipment.origin_port}` : i))
  }, [shipment])

  if (!data || !profile) return <Spinner />
  const t = T[lang]
  const set = (k: keyof CompanyProfile, v: string) => {
    const p = { ...profile, [k]: v }
    setProfile(p)
    saveProfile(org.id, p)
  }
  const priceOf = (u: Unit) => Number((prices[u.id] ?? String(u.sale_price ?? '')).replace(/[$,\s]/g, '')) || 0
  const total = units.reduce((a, u) => a + priceOf(u), 0)
  const describe = (u: Unit) => u.description || (lang === 'es' ? KINDS[u.kind].es : KINDS[u.kind].en)

  function print() {
    const p = { ...profile!, nextNumber: profile!.nextNumber + 1 }
    saveProfile(org.id, p)
    setProfile(p)
    window.print()
  }

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Invoice"
          subtitle={shipment ? `From shipment ${shipment.ref}, ${units.length} units` : `${units.length} selected units`}
          actions={<Button variant="primary" icon={<Printer className="h-4 w-4" />} onClick={print} disabled={!units.length}>Print or save PDF</Button>}
        />
        <div className="mb-5 grid gap-4 border border-line bg-panel p-4 md:grid-cols-4">
          <Field label="Type">
            <Select value={kind} onChange={(e) => { const k = e.target.value as Kind; setKind(k); setNumber(`${k === 'proforma' ? 'PF' : 'CI'}-${profile.nextNumber}`) }}>
              <option value="proforma">Proforma</option>
              <option value="commercial">Commercial invoice</option>
            </Select>
          </Field>
          <Field label="Language">
            <Select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              <option value="es">Español</option>
              <option value="en">English</option>
            </Select>
          </Field>
          <Field label="Number"><Input value={number} onChange={(e) => setNumber(e.target.value)} className="font-mono" /></Field>
          <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Your legal name"><Input value={profile.legalName} onChange={(e) => set('legalName', e.target.value)} /></Field>
          <Field label="Your tax ID / EIN"><Input value={profile.taxId} onChange={(e) => set('taxId', e.target.value)} /></Field>
          <Field label="Phone"><Input value={profile.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
          <Field label="Email"><Input value={profile.email} onChange={(e) => set('email', e.target.value)} /></Field>
          <Field label="Your address" className="md:col-span-2"><Textarea rows={2} value={profile.address} onChange={(e) => set('address', e.target.value)} /></Field>
          <Field label="Buyer name and address" className="md:col-span-2"><Textarea rows={2} value={buyer} onChange={(e) => setBuyer(e.target.value)} /></Field>
          <Field label="Bank details" className="md:col-span-2"><Textarea rows={2} value={profile.bank} onChange={(e) => set('bank', e.target.value)} /></Field>
          <Field label="Payment terms"><Textarea rows={2} value={profile.terms} onChange={(e) => set('terms', e.target.value)} placeholder="50% deposit, balance before release of BL" /></Field>
          <Field label="Incoterm"><Input value={incoterm} onChange={(e) => setIncoterm(e.target.value)} /></Field>
          <Field label="Currency on the invoice">
            <Select value={cur} onChange={(e) => setCur(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>
          </Field>
          {cur !== 'USD' && <Field label={`1 USD = ? ${cur}`}><Input value={rate} onChange={(e) => setRate(e.target.value)} className="font-mono" placeholder="Rate" /></Field>}
        </div>
        <p className="mb-3 text-sm text-muted">Your company details are remembered for next time. Prices start from each unit&apos;s sale price; edit them on the invoice below.</p>
      </div>

      {/* The paper. White on purpose: this is what gets printed and sent. */}
      <article className="invoice-paper mx-auto max-w-[850px] bg-white p-10 font-sans text-[12.5px] leading-snug text-neutral-900 print:max-w-none print:p-0">
        <div className="flex items-start justify-between gap-6 border-b-2 border-neutral-900 pb-4">
          <div>
            <div className="text-[18px] font-bold text-neutral-900">{profile.legalName}</div>
            <div className="mt-1 whitespace-pre-line text-neutral-600">{profile.address}</div>
            <div className="text-neutral-600">{[profile.phone, profile.email].filter(Boolean).join(' · ')}</div>
            {profile.taxId && <div className="text-neutral-600">{t.taxId}: {profile.taxId}</div>}
          </div>
          <div className="text-right">
            <div className="font-mono text-[20px] font-semibold uppercase tracking-wide text-neutral-900">{kind === 'proforma' ? t.proforma : t.commercial}</div>
            <div className="mt-2 font-mono">{t.no} {number}</div>
            <div className="font-mono">{t.date}: {fmtDate(date)}</div>
          </div>
        </div>

        <section className="grid grid-cols-2 gap-6 border-b border-neutral-300 py-4">
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-neutral-500">{t.buyer}</div>
            <div className="mt-1 whitespace-pre-line font-medium">{buyer || '—'}</div>
          </div>
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-neutral-500">{t.shipping}</div>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3">
              <dt className="text-neutral-500">{t.incoterm}</dt><dd>{incoterm}</dd>
              <dt className="text-neutral-500">{t.pol}</dt><dd>{shipment?.origin_port ?? units[0]?.port ?? '—'}</dd>
              <dt className="text-neutral-500">{t.pod}</dt><dd>{shipment?.dest_port ?? '—'}</dd>
              {shipment?.vessel && <><dt className="text-neutral-500">{t.vessel}</dt><dd>{shipment.vessel}</dd></>}
              {shipment?.ref && <><dt className="text-neutral-500">{t.bl}</dt><dd className="font-mono">{shipment.ref}</dd></>}
            </dl>
          </div>
        </section>

        <table className="invoice-table mt-4 w-full border-collapse">
          <thead>
            <tr className="border-b border-neutral-900 text-left text-neutral-600">
              <th className="py-1.5 pr-2">{t.item}</th>
              <th className="py-1.5 pr-2">{t.desc}</th>
              <th className="py-1.5 pr-2">{t.vin}</th>
              <th className="py-1.5 pr-2 text-right">{t.qty}</th>
              <th className="py-1.5 pr-2 text-right">{t.price}</th>
              <th className="py-1.5 text-right">{t.amount}</th>
            </tr>
          </thead>
          <tbody>
            {units.map((u, i) => (
              <tr key={u.id} className="border-b border-neutral-200">
                <td className="py-1.5 pr-2 text-neutral-500">{i + 1}</td>
                <td className="py-1.5 pr-2">{describe(u)}</td>
                <td className="py-1.5 pr-2 font-mono">{u.vin}</td>
                <td className="py-1.5 pr-2 text-right">1</td>
                <td className="py-1.5 pr-2 text-right">
                  <input
                    value={prices[u.id] ?? (u.sale_price ? String(u.sale_price) : '')}
                    onChange={(e) => setPrices((p) => ({ ...p, [u.id]: e.target.value }))}
                    placeholder="0.00"
                    aria-label={`Price for ${u.vin}`}
                    className={cx('w-24 border-0 bg-transparent text-right font-mono text-neutral-900 focus:outline-none print:hidden', !priceOf(u) && 'bg-amber-100')}
                  />
                  <span className="hidden font-mono print:inline">{money(priceOf(u))}</span>
                </td>
                <td className="py-1.5 text-right font-mono">{money(priceOf(u))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5} className="pt-3 text-right font-semibold uppercase">{t.total} {cur}</td>
              <td className="pt-3 text-right font-mono text-[15px] font-bold">{money(total)}</td>
            </tr>
          </tfoot>
        </table>

        <section className="mt-8 grid grid-cols-2 gap-6 text-[11.5px]">
          <div>
            {profile.terms && (<><div className="font-semibold uppercase tracking-wider text-neutral-500">{t.terms}</div><p className="mt-1 whitespace-pre-line">{profile.terms}</p></>)}
            {profile.bank && (<><div className="mt-3 font-semibold uppercase tracking-wider text-neutral-500">{t.bank}</div><p className="mt-1 whitespace-pre-line font-mono">{profile.bank}</p></>)}
          </div>
          <div className="flex flex-col justify-end">
            <p className="text-neutral-600">{t.origin}</p>
            {kind === 'proforma' && <p className="text-neutral-600">{t.validity}</p>}
            <div className="mt-12 border-t border-neutral-900 pt-1 text-neutral-500">{t.sign}</div>
          </div>
        </section>
      </article>
    </>
  )
}

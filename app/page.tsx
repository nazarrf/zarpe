'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check } from 'lucide-react'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { CONTACT_EMAIL, PLANS, TRIAL_DAYS } from '@/lib/config'
import { Contours, Logo } from '@/components/AuthScreen'

type Lang = 'en' | 'es'

const T = {
  en: {
    signIn: 'Sign in',
    start: `Start ${TRIAL_DAYS}-day free trial`,
    noCard: 'No demo, no sales call, no card. Sign up and load your sheet in minutes.',
    h1: 'Know where every unit is, from the yard to the destination port',
    sub: 'Zarpe tracks every trailer, truck and machine you export by VIN. Your team updates a shipment once, and your clients see it live in Spanish or English.',
    example: 'Example of the overview your team sees',
    from: 'Jacksonville and Miami',
    to: 'Iquique, San Antonio, Callao',
    stops: ['Purchased', 'Pickup', 'In transit', 'At port', 'Shipped', 'Delivered'],
    featuresTitle: 'Built for people who export equipment',
    features: [
      ['Import the spreadsheet you already have', 'Upload your Excel or CSV and pick which column is the VIN. Zarpe checks every VIN and flags the typos before they reach a Bill of Lading.'],
      ['Move a whole Bill of Lading at once', 'Group units under a BL or booking. Mark it sailed or arrived and every unit in it updates with it.'],
      ['A live page for each client', 'Send one link by WhatsApp. Clients see their units, vessels and ETAs in Spanish or English. Your costs and suppliers are never shown.'],
      ['Titles, BLs and photos with each unit', 'Keep documents attached to the VIN they belong to, with a full history of who moved the unit and when.'],
      ['Know your margin on every unit', 'Estimate trucking, freight and fees when you buy, enter the actual when the invoice comes, and see the profit per unit, per shipment and per client.'],
      ['Never miss a title, a cut-off or free time', 'Zarpe flags units at port without a title, shipped without a BL, and shipments close to the terminal cut-off or the end of free time.'],
    ],
    pricingTitle: 'Simple monthly pricing',
    pricingSub: `Try everything free for ${TRIAL_DAYS} days. Cancel any time.`,
    month: 'per month',
    closing: 'Stop answering “where is my trailer?”',
    closingSub: 'Load your units today and send your first client link this afternoon.',
    questions: 'Questions?',
    footer: 'Built inside a Miami export company.',
  },
  es: {
    signIn: 'Ingresar',
    start: `Probar gratis ${TRIAL_DAYS} días`,
    noCard: 'Sin demo, sin llamadas, sin tarjeta. Regístrese y cargue su planilla en minutos.',
    h1: 'Sepa dónde está cada unidad, desde el patio hasta el puerto de destino',
    sub: 'Zarpe sigue por VIN cada remolque, camión y equipo que usted exporta. Su equipo actualiza el embarque una vez y sus clientes lo ven en vivo, en español o inglés.',
    example: 'Ejemplo del resumen que ve su equipo',
    from: 'Jacksonville y Miami',
    to: 'Iquique, San Antonio, Callao',
    stops: ['Comprado', 'Por recoger', 'En tránsito', 'En puerto', 'Embarcado', 'Entregado'],
    featuresTitle: 'Hecho para quienes exportan equipos',
    features: [
      ['Importe la planilla que ya tiene', 'Suba su Excel o CSV e indique cuál columna es el VIN. Zarpe revisa cada VIN y marca los errores antes de que lleguen a un BL.'],
      ['Mueva un BL completo de una vez', 'Agrupe unidades bajo un BL o reserva. Márquelo como zarpado o llegado y todas sus unidades se actualizan.'],
      ['Una página en vivo para cada cliente', 'Envíe un enlace por WhatsApp. El cliente ve sus unidades, buques y fechas de llegada. Nunca se muestran sus costos ni proveedores.'],
      ['Títulos, BL y fotos en cada unidad', 'Guarde los documentos junto al VIN que corresponde, con el historial de quién movió la unidad y cuándo.'],
      ['Conozca su margen en cada unidad', 'Estime transporte, flete y gastos al comprar, ingrese el costo real cuando llegue la factura y vea la ganancia por unidad, embarque y cliente.'],
      ['No se le pasa un título, un cut-off ni el tiempo libre', 'Zarpe avisa si una unidad está en puerto sin título, embarcada sin BL, o si un embarque se acerca al cut-off o al fin del tiempo libre.'],
    ],
    pricingTitle: 'Precio mensual simple',
    pricingSub: `Pruebe todo gratis por ${TRIAL_DAYS} días. Cancele cuando quiera.`,
    month: 'al mes',
    closing: 'Deje de responder “¿dónde está mi tráiler?”',
    closingSub: 'Cargue sus unidades hoy y envíe su primer enlace a un cliente esta tarde.',
    questions: '¿Preguntas?',
    footer: 'Creado dentro de una empresa exportadora de Miami.',
  },
}

const SAMPLE = [3, 3, 16, 22, 26, 285]

export default function Home() {
  const router = useRouter()
  const [lang, setLang] = useState<Lang>('en')
  const t = T[lang]

  useEffect(() => {
    if (navigator.language?.toLowerCase().startsWith('es')) setLang('es')
    // People who are already signed in go straight to their units.
    if (supabaseConfigured) supabase().auth.getSession().then(({ data }) => data.session && router.replace('/dashboard'))
  }, [router])

  const cta = 'inline-flex h-12 items-center rounded-lg bg-brand-600 px-6 text-[15px] font-bold text-onbrand hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-route'

  return (
    <div lang={lang} className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-3 px-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="flex rounded-lg border border-line p-0.5 text-xs font-bold" role="group" aria-label="Language">
            {(['en', 'es'] as Lang[]).map((l) => (
              <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} className={`rounded-md px-2.5 py-1.5 ${lang === l ? 'bg-brand-600 text-onbrand' : 'text-muted'}`}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <Link href="/dashboard" className="px-1 py-2 text-sm font-bold text-ink underline-offset-4 hover:underline">{t.signIn}</Link>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden bg-shoal">
          <Contours />
          <div className="relative mx-auto max-w-[1120px] px-4 pb-12 pt-14 sm:px-6 sm:pt-20">
            <h1 className="max-w-3xl text-[38px] leading-[1.08] text-ink sm:text-[56px]">{t.h1}</h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted">{t.sub}</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link href="/dashboard?signup=1" className={cta}>{t.start}</Link>
              <span className="text-sm text-muted">{t.noCard}</span>
            </div>

            <figure className="mt-14 rounded-md bg-canvas/80 px-5 pb-6 pt-5 sm:px-8">
              <div className="flex justify-between gap-4 font-serif text-[17px] italic text-ink">
                <span>{t.from}</span>
                <span className="text-right">{t.to}</span>
              </div>
              <div className="relative mt-3">
                <div className="absolute left-[7px] right-[7px] top-[7px] hidden border-t-2 border-dashed border-route sm:block" aria-hidden="true" />
                <ol className="relative grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-6">
                  {t.stops.map((s, i) => (
                    <li key={s} className="flex flex-col gap-1.5">
                      <span className="h-4 w-4 rounded-full border-2 border-route bg-route" aria-hidden="true" />
                      <span className="font-serif text-[40px] italic leading-none text-ink">{SAMPLE[i]}</span>
                      <span className="text-sm font-semibold text-ink">{s}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <figcaption className="mt-5 text-xs text-muted">{t.example}</figcaption>
            </figure>
          </div>
        </section>

        <section className="mx-auto max-w-[1120px] px-4 py-16 sm:px-6 sm:py-20">
          <h2 className="text-[30px] leading-tight text-ink sm:text-[36px]">{t.featuresTitle}</h2>
          <div className="mt-8 grid gap-x-12 md:grid-cols-2">
            {t.features.map(([title, body]) => (
              <div key={title} className="border-t border-line py-6">
                <h3 className="font-serif text-[22px] font-medium text-ink">{title}</h3>
                <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-line bg-panel">
          <div className="mx-auto max-w-[1120px] px-4 py-16 sm:px-6 sm:py-20">
            <h2 className="text-[30px] leading-tight text-ink sm:text-[36px]">{t.pricingTitle}</h2>
            <p className="mt-2 text-[15px] text-muted">{t.pricingSub}</p>
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {PLANS.map((p) => (
                <div key={p.key} className="flex flex-col rounded-md border border-line bg-canvas p-6 sm:p-8">
                  <h3 className="font-serif text-[24px] font-medium text-ink">{p.name}</h3>
                  <p className="mt-1">
                    <span className="font-serif text-[48px] italic leading-none text-ink">${p.price}</span>
                    <span className="ml-1.5 text-sm text-muted">{t.month}</span>
                  </p>
                  <ul className="mb-8 mt-6 space-y-2.5 text-[15px] text-ink">
                    {p[lang].map((f) => (
                      <li key={f} className="flex gap-2.5">
                        <Check className="mt-1 h-4 w-4 shrink-0 text-route" aria-hidden="true" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Link href="/dashboard?signup=1" className={`${cta} mt-auto justify-center`}>{t.start}</Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1120px] px-4 py-16 sm:px-6 sm:py-20">
          <h2 className="max-w-2xl text-[30px] leading-tight text-ink sm:text-[40px]">{t.closing}</h2>
          <p className="mt-3 text-[17px] text-muted">{t.closingSub}</p>
          <Link href="/dashboard?signup=1" className={`${cta} mt-7`}>{t.start}</Link>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Zarpe. {t.footer}</span>
          <span>
            {t.questions}{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand-700 underline-offset-2 hover:underline">{CONTACT_EMAIL}</a>
          </span>
        </div>
      </footer>
    </div>
  )
}

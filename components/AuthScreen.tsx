'use client'

import { FormEvent, useState } from 'react'
import { Ship, ShieldCheck, FileCheck2, Share2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button, Field, Input } from './ui'

/** Compass mark + name. The needle is the chart's route magenta. */
export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${dark ? 'text-white' : 'text-ink'}`}>
      <svg width="28" height="28" viewBox="0 0 30 30" aria-hidden="true">
        <circle cx="15" cy="15" r="12" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M15 3v24M3 15h24" stroke="currentColor" strokeWidth="0.8" opacity="0.7" />
        <path d="M15 6l3 9-3 9-3-9z" fill={dark ? '#E0559E' : '#A0136B'} />
      </svg>
      <span className="font-serif text-[26px] font-semibold italic leading-none">Zarpe</span>
    </span>
  )
}

/** Faint depth contours, as on a sea chart. Decoration only. */
export function Contours({ className = '', stroke = '#A7CAD4' }: { className?: string; stroke?: string }) {
  return (
    <svg className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} viewBox="0 0 1120 330" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 250 C220 210 360 290 560 240 S900 180 1120 230" fill="none" stroke={stroke} strokeWidth="1.2" />
      <path d="M0 290 C260 250 420 320 620 280 S940 230 1120 270" fill="none" stroke={stroke} strokeWidth="1.2" strokeDasharray="6 5" />
      <path d="M0 60 C200 90 420 30 640 70 S960 110 1120 60" fill="none" stroke={stroke} strokeWidth="1.2" opacity="0.7" />
    </svg>
  )
}

export function AuthScreen() {
  const [mode, setMode] = useState<'in' | 'up'>(() => (typeof window !== 'undefined' && window.location.search.includes('signup') ? 'up' : 'in'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const sb = supabase()
    if (mode === 'in') {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setMsg({ text: error.message, error: true })
    } else {
      const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/dashboard` } })
      if (error) setMsg({ text: error.message, error: true })
      else if (!data.session) setMsg({ text: 'Check your inbox to confirm your email, then sign in.', error: false })
    }
    setBusy(false)
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-brand-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Contours stroke="rgba(213,232,237,0.18)" />
        <div className="relative">
          <Logo dark />
        </div>
        <div className="relative max-w-md">
          <h1 className="text-4xl font-medium leading-tight">Every unit, by VIN, from the yard to the destination port.</h1>
          <ul className="mt-8 space-y-4 text-[15px] text-white/80">
            <li className="flex gap-3"><FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-shoal" />Import your purchase sheet and catch VIN typos automatically.</li>
            <li className="flex gap-3"><Ship className="mt-0.5 h-5 w-5 shrink-0 text-shoal" />Group units by Bill of Lading and move a whole shipment in one click.</li>
            <li className="flex gap-3"><Share2 className="mt-0.5 h-5 w-5 shrink-0 text-shoal" />Give each client a live status page in Spanish or English.</li>
          </ul>
        </div>
        <p className="relative flex items-center gap-2 text-sm text-white/60">
          <ShieldCheck className="h-4 w-4" /> Costs and suppliers never leave your team.
        </p>
      </section>

      <section className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h2 className="text-3xl text-ink">{mode === 'in' ? 'Sign in' : 'Create your account'}</h2>
          <p className="mt-1.5 text-sm text-muted">{mode === 'in' ? 'Welcome back. Enter your details to continue.' : 'If your team invited you, use that same email.'}</p>
          <div className="mt-6 space-y-4">
            <Field label="Email">
              <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" required />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'up' ? 'At least 6 characters' : ''}
                required
              />
            </Field>
            <Button variant="primary" className="w-full" loading={busy}>
              {mode === 'in' ? 'Sign in' : 'Create account'}
            </Button>
            {msg && <p className={`text-sm ${msg.error ? 'text-rose-700' : 'text-emerald-700'}`}>{msg.text}</p>}
          </div>
          <p className="mt-6 text-center text-sm text-muted">
            {mode === 'in' ? 'New here? ' : 'Already have an account? '}
            <button
              type="button"
              className="font-semibold text-brand-700 underline-offset-2 hover:underline"
              onClick={() => {
                setMode(mode === 'in' ? 'up' : 'in')
                setMsg(null)
              }}
            >
              {mode === 'in' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
        </form>
      </section>
    </main>
  )
}

'use client'

import { FormEvent, useState } from 'react'
import { Ship, ShieldCheck, FileCheck2, Share2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button, Field, Input } from './ui'

/** Terminal mark: an amber key cap with Z, then the name in mono caps. */
export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${dark ? 'text-white' : 'text-ink'}`}>
      <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-route font-mono text-[17px] font-semibold leading-none text-onbrand" aria-hidden="true">
        Z
      </span>
      <span className="font-mono text-[19px] font-semibold uppercase leading-none tracking-[0.18em]">Zarpe</span>
    </span>
  )
}

/** Faint terminal grid behind hero panels. Decoration only. */
export function Contours({ className = '', stroke = 'rgba(124,200,224,0.06)' }: { className?: string; stroke?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-0 ${className}`}
      style={{ backgroundImage: `linear-gradient(${stroke} 1px, transparent 1px), linear-gradient(90deg, ${stroke} 1px, transparent 1px)`, backgroundSize: '32px 32px' }}
      aria-hidden="true"
    />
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
        <Contours />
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

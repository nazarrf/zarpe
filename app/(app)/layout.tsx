'use client'

import { FormEvent, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { supabaseApi, type Snapshot } from '@/lib/api'
import { demoApi } from '@/lib/demoApi'
import { StoreProvider } from '@/lib/store'
import type { Org } from '@/lib/types'
import { AuthScreen, Logo } from '@/components/AuthScreen'
import { AppShell } from '@/components/AppShell'
import { PlanGate } from '@/components/PlanGate'
import { Button, Field, Input, Spinner } from '@/components/ui'

const DEMO = process.env.NEXT_PUBLIC_DEMO === '1'

export default function AppLayout({ children }: { children: ReactNode }) {
  if (DEMO) return <DemoGate>{children}</DemoGate>
  return <AuthGate>{children}</AuthGate>
}

function DemoGate({ children }: { children: ReactNode }) {
  const [seed, setSeed] = useState<Snapshot | null>(null)
  useEffect(() => {
    fetch('/demo.json').then((r) => r.json()).then(setSeed)
  }, [])
  const api = useMemo(() => (seed ? demoApi(seed) : null), [seed])
  if (!api) return <Spinner />
  return (
    <StoreProvider org={{ id: 'demo', name: 'Jes International Group', plan: process.env.NEXT_PUBLIC_DEMO_PLAN, trial_ends_at: process.env.NEXT_PUBLIC_DEMO_TRIAL_END }} me={{ id: 'me', email: 'fabian@jesinternationalgroupinc.com' }} api={api}>
      <AppShell onSignOut={() => {}}>
        <PlanGate>{children}</PlanGate>
      </AppShell>
    </StoreProvider>
  )
}

function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    if (!supabaseConfigured) return
    const sb = supabase()
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (!supabaseConfigured) return <p className="p-6 text-sm text-muted">Supabase isn&apos;t configured.</p>
  if (session === undefined) return <Spinner />
  if (!session) return <AuthScreen />
  return (
    <OrgGate userId={session.user.id} email={session.user.email ?? ''}>
      {children}
    </OrgGate>
  )
}

/** Joins any company that invited this email, then loads the company (or asks to create one). */
function OrgGate({ userId, email, children }: { userId: string; email: string; children: ReactNode }) {
  const [org, setOrg] = useState<Org | null | undefined>(undefined)
  const [orgs, setOrgs] = useState<Org[]>([])
  const [name, setName] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    const sb = supabase()
    await sb.rpc('accept_invites')
    const { data, error } = await sb.from('orgs').select('id,name,plan,trial_ends_at').order('created_at')
    if (error) setErr(error.message)
    const list = (data ?? []) as Org[]
    setOrgs(list)
    // Someone in more than one company lands on the one they used last.
    const last = typeof window !== 'undefined' ? localStorage.getItem(`zarpe.org.${userId}`) : null
    setOrg(list.find((o) => o.id === last) ?? list[0] ?? null)
  }
  function switchOrg(id: string) {
    localStorage.setItem(`zarpe.org.${userId}`, id)
    setOrg(orgs.find((o) => o.id === id) ?? null)
  }
  async function newCompany() {
    const n = window.prompt('Name of the new company')?.trim()
    if (!n) return
    const { data, error } = await supabase().rpc('create_org', { p_name: n })
    if (error) return window.alert(error.message)
    if (typeof data === 'string') localStorage.setItem(`zarpe.org.${userId}`, data)
    await load()
  }
  useEffect(() => {
    load()
  }, [])

  async function create(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase().rpc('create_org', { p_name: name })
    if (error) setErr(error.message)
    else await load()
    setBusy(false)
  }

  const api = useMemo(() => (org ? supabaseApi(org.id) : null), [org])

  if (org === undefined) return <Spinner />
  if (org && api)
    return (
      <StoreProvider key={org.id} org={org} me={{ id: userId, email }} api={api}>
        <AppShell onSignOut={() => supabase().auth.signOut()} companies={{ list: orgs, onSwitch: switchOrg, onCreate: newCompany }}>
          <PlanGate>{children}</PlanGate>
        </AppShell>
      </StoreProvider>
    )
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={create} className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6 shadow-card">
        <Logo />
        <h1 className="mt-6 text-xl font-semibold text-ink">Set up your company</h1>
        <p className="mt-1 text-sm text-muted">If a teammate invited you, ask them to add {email} under Settings → Team, then refresh.</p>
        <Field label="Company name" className="mt-5">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Exports" required />
        </Field>
        <Button variant="primary" className="mt-4 w-full" loading={busy} disabled={!name.trim()}>
          Continue
        </Button>
        {err && <p className="mt-3 text-sm text-rose-600">{err}</p>}
        <button type="button" className="mt-4 w-full text-center text-sm text-muted hover:text-ink" onClick={() => supabase().auth.signOut()}>
          Sign out
        </button>
      </form>
    </main>
  )
}

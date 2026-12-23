'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { useStore } from '@/lib/store'
import { PAID } from '@/lib/config'

/** Shows how much trial is left, and pauses the app when a trial or plan has ended. */
export function PlanGate({ children }: { children: ReactNode }) {
  const { org } = useStore()
  const path = usePathname()
  if (!org.plan || PAID.includes(org.plan) || path.startsWith('/billing')) return <>{children}</>

  const left = org.plan === 'trial' && org.trial_ends_at ? differenceInCalendarDays(parseISO(org.trial_ends_at), new Date()) : -1
  if (left >= 0)
    return (
      <>
        <p className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-panel px-4 py-2.5 text-sm text-ink">
          <span>{left === 0 ? 'Your free trial ends today.' : `${left} day${left === 1 ? '' : 's'} left in your free trial.`}</span>
          <Link href="/billing" className="font-bold text-brand-700 underline-offset-2 hover:underline">See plans</Link>
        </p>
        {children}
      </>
    )

  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-[32px] leading-tight text-ink">{org.plan === 'trial' ? 'Your free trial has ended' : 'Your plan is not active'}</h1>
      <p className="mt-3 text-[15px] text-muted">
        Your units, shipments and documents are safe, and your clients&rsquo; status pages keep working. Choose a plan to pick up where you left off.
      </p>
      <Link href="/billing" className="mt-6 inline-flex h-11 items-center rounded-lg bg-brand-600 px-5 text-sm font-bold text-onbrand hover:bg-brand-800">
        Choose a plan
      </Link>
    </div>
  )
}

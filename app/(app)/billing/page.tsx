'use client'

import { Check } from 'lucide-react'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { useStore } from '@/lib/store'
import { CONTACT_EMAIL, PLANS, subscribeUrl } from '@/lib/config'
import { PageHeader, cx } from '@/components/ui'

export default function BillingPage() {
  const { org, me } = useStore()
  const left = org.trial_ends_at ? differenceInCalendarDays(parseISO(org.trial_ends_at), new Date()) : 0
  const status =
    org.plan === 'founder'
      ? 'You are on the founder plan. Everything is included at no charge.'
      : org.plan === 'starter' || org.plan === 'team'
        ? `You are on the ${org.plan === 'team' ? 'Team' : 'Starter'} plan.`
        : org.plan === 'trial' && left >= 0
          ? `Free trial, ${left === 0 ? 'ends today' : `${left} day${left === 1 ? '' : 's'} left`}. Subscribe any time to keep everything you have loaded.`
          : 'Your plan is not active. Subscribe to get back to your units.'

  return (
    <>
      <PageHeader title="Plan and billing" subtitle={status} />
      <div className="grid gap-5 md:grid-cols-2">
        {PLANS.map((p) => {
          const current = org.plan === p.key
          return (
            <section key={p.key} className={cx('rounded-md border bg-panel p-6', current ? 'border-route' : 'border-line')}>
              <h2 className="text-[22px] text-ink">{p.name}</h2>
              <p className="mt-1">
                <span className="font-serif text-[40px] italic leading-none text-ink">${p.price}</span>
                <span className="ml-1 text-sm text-muted">per month</span>
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-ink">
                {p.en.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-route" aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
              {current ? (
                <p className="mt-6 text-sm font-bold text-ink">This is your current plan.</p>
              ) : org.plan === 'founder' ? null : (
                <a
                  href={subscribeUrl(p, org.id, org.name, me.email)}
                  className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-onbrand hover:bg-brand-800"
                >
                  {p.link ? `Subscribe to ${p.name}` : `Request ${p.name}`}
                </a>
              )}
            </section>
          )
        })}
      </div>
      <p className="mt-5 text-sm text-muted">
        Billed monthly in US dollars. Cancel any time. Questions, or need an invoice? Write to{' '}
        <a className="font-semibold text-brand-700 underline-offset-2 hover:underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  )
}

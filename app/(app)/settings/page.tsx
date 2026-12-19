'use client'

import { FormEvent, useState } from 'react'
import { Download, Mail, Sparkles, Trash2, Upload, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { useStore } from '@/lib/store'
import { MEMBER_LIMIT } from '@/lib/config'
import { fmtDate, num } from '@/lib/format'
import { download, unitsToCsv } from '@/lib/csv'
import { Avatar, Button, Card, CardHeader, Field, Input, PageHeader, Pill, Spinner } from '@/components/ui'

export default function SettingsPage() {
  const { data, org, me, api, run, setModal } = useStore()
  const [name, setName] = useState(org.name)
  const [email, setEmail] = useState('')
  if (!data) return <Spinner />
  const myRole = data.members.find((m) => m.user_id === me.id)?.role
  const limit = org.plan ? MEMBER_LIMIT[org.plan] : undefined
  const seats = data.members.length + data.invites.length
  const full = limit !== undefined && seats >= limit
  const isOwner = myRole === 'owner'
  const appUrl = typeof window !== 'undefined' ? window.location.origin : ''

  async function invite(e: FormEvent) {
    e.preventDefault()
    const r = await run(() => api.invite(email), `Invited ${email.trim()}`)
    if (r !== undefined) setEmail('')
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title="Company" />
          <form
            className="flex items-end gap-2 p-5"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => api.renameOrg(name), 'Company name saved')
            }}
          >
            <Field label="Company name" className="flex-1">
              <Input value={name} onChange={(e) => setName(e.target.value)} disabled={myRole !== 'owner'} />
            </Field>
            <Button variant="primary" disabled={myRole !== 'owner' || !name.trim() || name === org.name}>
              Save
            </Button>
          </form>
          <p className="-mt-2 px-5 pb-5 text-xs text-muted">Shown on your clients’ status pages. Reload the page after renaming.</p>
        </Card>

        <Card>
          <CardHeader title="Data" subtitle={`${num(data.units.length)} units · ${num(data.shipments.length)} shipments`} />
          <div className="flex flex-wrap gap-2 p-5">
            <Button icon={<Upload className="h-4 w-4" />} onClick={() => setModal({ type: 'import' })}>Import sheet</Button>
            <Button icon={<Download className="h-4 w-4" />} onClick={() => download(`all-units-${new Date().toISOString().slice(0, 10)}.csv`, unitsToCsv(data.units, data.shipments))}>
              Export all units
            </Button>
            <Button icon={<Sparkles className="h-4 w-4" />} onClick={() => setModal({ type: 'cleanup' })}>Clean up statuses</Button>
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Team" subtitle="Everyone on the team sees and edits the same units." />
          <ul className="divide-y divide-line">
            {data.members.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 px-5 py-3">
                <Avatar email={m.email} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink">
                    {m.email ?? 'Member'} {m.user_id === me.id && <span className="text-muted">(you)</span>}
                  </div>
                  <div className="text-xs text-muted">Joined {fmtDate(m.created_at)}</div>
                </div>
                <Pill tone={m.role === 'owner' ? 'brand' : 'slate'}>{m.role === 'owner' ? 'Owner' : 'Member'}</Pill>
                {myRole === 'owner' && m.user_id !== me.id && (
                  <button
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="Remove member"
                    onClick={() => confirm(`Remove ${m.email} from the team?`) && run(() => api.removeMember(m.user_id), 'Member removed')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
            {data.invites.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Mail className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink">{i.email}</div>
                  <div className="text-xs text-muted">Invited {fmtDate(i.created_at)} · joins automatically when they sign up with this email</div>
                </div>
                <Pill tone="amber">Pending</Pill>
                <button className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Cancel invite" onClick={() => run(() => api.cancelInvite(i.id), 'Invite cancelled')}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          {!isOwner ? (
            <p className="border-t border-line p-5 text-sm text-muted">Only owners can invite people. Ask an owner on your team.</p>
          ) : full ? (
            <p className="border-t border-line p-5 text-sm text-ink">
              Your plan includes up to {limit} team members, counting pending invites.{' '}
              <Link href="/billing" className="font-bold text-brand-700 underline-offset-2 hover:underline">Upgrade to Team</Link> for unlimited members.
            </p>
          ) : (
          <form onSubmit={invite} className="flex flex-col gap-2 border-t border-line p-5 sm:flex-row sm:items-end">
            <Field label="Invite by email" className="flex-1" hint={<>They sign up at <span className="font-medium text-ink">{appUrl}</span> with this email and land in your company.</>}>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@company.com" required />
            </Field>
            <Button variant="primary" icon={<UserPlus className="h-4 w-4" />} className="sm:mb-[22px]">
              Invite
            </Button>
          </form>
          )}
        </Card>
      </div>
    </>
  )
}

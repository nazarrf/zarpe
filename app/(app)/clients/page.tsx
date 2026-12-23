'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Banknote, Copy, Check, ExternalLink, Link2, MessageCircle, Users } from 'lucide-react'
import { CURRENCIES, allocateReceived, byClient as moneyByClient, due, toUsd, type ClientMoney } from '@/lib/payments'
import { useStore } from '@/lib/store'
import { ago, fmtDate, num, usd } from '@/lib/format'
import type { Share } from '@/lib/types'
import { Button, Card, Empty, Field, Input, Menu, MenuItem, Modal, PageHeader, Select, Spinner, cx } from '@/components/ui'

export default function ClientsPage() {
  const { data, clients, api, run } = useStore()
  const [copied, setCopied] = useState<string | null>(null)
  const [receiving, setReceiving] = useState<ClientMoney | null>(null)
  const money = useMemo(() => moneyByClient(data?.units ?? []), [data])
  if (!data) return <Spinner />
  const tot = [...money.values()].reduce((a, r) => ({ billed: a.billed + r.billed, received: a.received + r.received, due: a.due + r.due }), { billed: 0, received: 0, due: 0 })
  const byClient = new Map(data.shares.map((s) => [s.client, s]))
  const url = (s: Share) => `${window.location.origin}/s/${s.token}`

  async function copy(s: Share) {
    try {
      await navigator.clipboard.writeText(url(s))
    } catch {
      window.prompt('Copy this link', url(s))
    }
    setCopied(s.id)
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <>
      <PageHeader
        title="Clients"
        subtitle="Each client can get a live status page for their units — Spanish by default, with English. It never shows your costs or suppliers."
      />
      {tot.billed > 0 && (
        <div className="mb-5 grid grid-cols-3 gap-px border border-line bg-line">
          {[
            ['Sold', usd(tot.billed), 'text-ink'],
            ['Received', usd(tot.received), 'text-emerald-500'],
            ['Clients owe you', usd(tot.due), tot.due ? 'text-brand-700' : 'text-emerald-500'],
          ].map(([k, v, tone]) => (
            <div key={k} className="bg-panel px-4 py-3">
              <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{k}</div>
              <div className={cx('mt-1 font-mono text-[26px] tabular-nums', tone)}>{v}</div>
            </div>
          ))}
        </div>
      )}
      <Card>
        {clients.length === 0 ? (
          <Empty icon={<Users className="h-5 w-5" />} title="No clients yet" body="Clients come from the CLIENTE column when you import your sheet." />
        ) : (
          <ul className="divide-y divide-line">
            {clients.map((c) => {
              const s = byClient.get(c.name)
              const live = s && !s.revoked
              return (
                <li key={c.name} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                  <Link href={`/units?client=${encodeURIComponent(c.name)}`} className="min-w-0 flex-1 group">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink group-hover:underline">{c.name}</span>
                      {live && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"><Link2 className="h-3 w-3" />Portal on</span>}
                    </div>
                    <div className="mt-1 flex items-center gap-3">
                      <div className="flex h-1.5 w-40 overflow-hidden rounded-full bg-slate-100">
                        <div className="bg-emerald-500" style={{ width: `${(c.delivered / c.total) * 100}%` }} />
                        <div className="bg-brand-500" style={{ width: `${(c.shipped / c.total) * 100}%` }} />
                      </div>
                      <span className="text-xs tabular-nums text-muted">
                        {num(c.total)} units · {num(c.active)} active · {num(c.delivered)} delivered · updated {ago(c.lastAt)}
                      </span>
                    </div>
                    {(money.get(c.name)?.billed ?? 0) > 0 && (
                      <div className="mt-1 font-mono text-xs tabular-nums text-muted">
                        Sold {usd(money.get(c.name)!.billed)} · <span className="text-emerald-500">received {usd(money.get(c.name)!.received)}</span>
                        {money.get(c.name)!.due > 0 && <> · <span className="text-brand-700">owes {usd(money.get(c.name)!.due)}</span></>}
                      </div>
                    )}
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    {(money.get(c.name)?.due ?? 0) > 0 && (
                      <Button size="sm" icon={<Banknote className="h-4 w-4" />} onClick={() => setReceiving(money.get(c.name)!)}>Payment in</Button>
                    )}
                    {live ? (
                      <>
                        <Button size="sm" icon={copied === s.id ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} onClick={() => copy(s)}>
                          {copied === s.id ? 'Copied' : 'Copy link'}
                        </Button>
                        <a
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 text-[13px] font-medium text-ink shadow-sm hover:bg-slate-50"
                          target="_blank"
                          rel="noreferrer"
                          href={`https://wa.me/?text=${encodeURIComponent(`Estado de sus unidades: ${url(s)}`)}`}
                        >
                          <MessageCircle className="h-4 w-4 text-emerald-600" /> WhatsApp
                        </a>
                        <Menu align="right" button={(open) => <Button size="sm" variant="ghost" onClick={open}>•••</Button>}>
                          {(close) => (
                            <>
                              <MenuItem icon={<ExternalLink className="h-4 w-4" />} onClick={() => (close(), window.open(`/s/${s.token}`, '_blank'))}>
                                Preview portal
                              </MenuItem>
                              <MenuItem onClick={() => (close(), run(() => api.setShareRevoked(s.id, true), `Portal turned off for ${c.name}`))}>Turn off link</MenuItem>
                            </>
                          )}
                        </Menu>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Link2 className="h-4 w-4" />}
                        onClick={() => run(() => (s ? api.setShareRevoked(s.id, false) : api.createShare(c.name)), `Portal link ready for ${c.name}`)}
                      >
                        {s ? 'Turn link back on' : 'Create portal link'}
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      {receiving && <ReceiveModal row={receiving} onClose={() => setReceiving(null)} />}
    </>
  )
}

function ReceiveModal({ row, onClose }: { row: ClientMoney; onClose: () => void }) {
  const { api, run } = useStore()
  const [amount, setAmount] = useState(String(row.due))
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [ref, setRef] = useState('')
  const [cur, setCur] = useState('USD')
  const [rate, setRate] = useState('')
  const typed = Number(amount.replace(/[$,\s]/g, '')) || 0
  const n = cur === 'USD' ? typed : Number(rate) ? toUsd(typed, cur, Number(rate)) : 0
  const plan = useMemo(() => allocateReceived(row.units, n), [row.units, n])
  const applied = plan.reduce((a, p) => a + p.amount, 0)
  async function save() {
    const ok = await run(async () => {
      for (const { unit, amount } of plan) await api.updateUnit(unit.id, { received: [...(unit.received ?? []), { date, amount, ref: ref.trim() || null, ...(cur === 'USD' ? {} : { currency: cur, rate: Number(rate), orig: Math.round(amount * Number(rate) * 100) / 100 }) }] })
      return plan.length
    }, (k) => `${usd(applied)} from ${row.name} recorded on ${k} unit${k === 1 ? '' : 's'}`)
    if (ok !== undefined) onClose()
  }
  return (
    <Modal
      title={`Payment from ${row.name}`}
      subtitle={`${usd(row.due)} due on ${row.unpaid} unit${row.unpaid === 1 ? '' : 's'}. Applied to units furthest along first.`}
      onClose={onClose}
      width="max-w-xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={!plan.length}>Save payment</Button></>}
    >
      <div className="grid grid-cols-3 gap-3">
        <Field label="Amount"><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="font-mono" /></Field>
        <Field label="Currency">
          <Select value={cur} onChange={(e) => setCur(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>
        </Field>
        {cur !== 'USD' ? (
          <Field label={`1 USD = ? ${cur}`}><Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Rate" className="font-mono" /></Field>
        ) : <div />}
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Reference" className="col-span-2"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Wire, SWIFT ref" /></Field>
      </div>
      {cur !== 'USD' && <p className="mt-2 font-mono text-xs text-muted">= {usd(n)} USD</p>}
      <div className="scroll-thin mt-4 max-h-60 overflow-y-auto border border-line">
        {plan.map(({ unit, amount }) => (
          <div key={unit.id} className="flex items-center justify-between gap-3 px-3 py-1.5 text-[13px]">
            <span className="font-vin text-ink">{unit.vin}</span>
            <span className="text-muted">{unit.status.replace('_', ' ')} · {fmtDate(unit.status_at)}</span>
            <span className="ml-auto font-mono tabular-nums text-emerald-500">{usd(amount)}</span>
            <span className="w-24 text-right font-mono text-xs text-muted">{due(unit) - amount > 0.005 ? `${usd(due(unit) - amount)} left` : 'paid'}</span>
          </div>
        ))}
        {!plan.length && <div className="px-3 py-3 text-sm text-muted">Enter an amount.</div>}
      </div>
    </Modal>
  )
}

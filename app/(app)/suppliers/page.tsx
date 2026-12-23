'use client'

import { useMemo, useState } from 'react'
import { Banknote, ChevronRight, Factory } from 'lucide-react'
import { useStore } from '@/lib/store'
import { CURRENCIES, allocate, balance, bySupplier, owed, paid, toUsd, type SupplierRow } from '@/lib/payments'
import { fmtDate, num, usd } from '@/lib/format'
import { pct } from '@/lib/money'
import { PartnerLinks } from '@/components/PartnerLinks'
import { Button, Card, Empty, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, cx } from '@/components/ui'

export default function SuppliersPage() {
  const { data } = useStore()
  const [open, setOpen] = useState<string | null>(null)
  const [paying, setPaying] = useState<SupplierRow | null>(null)
  const rows = useMemo(() => (data ? bySupplier(data.units) : []), [data])
  if (!data) return <Spinner />

  const total = rows.reduce((a, r) => ({ owed: a.owed + r.owed, paid: a.paid + r.paid, balance: a.balance + r.balance }), { owed: 0, paid: 0, balance: 0 })
  const withBalance = rows.filter((r) => r.balance > 0).length

  return (
    <>
      <PageHeader title="Suppliers" subtitle="What you owe each supplier, what you have paid, and the oldest unit still unpaid." />

      <div className="mb-5 grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
        {[
          { k: 'Bought', v: usd(total.owed) },
          { k: 'Paid', v: usd(total.paid), tone: 'text-emerald-500' },
          { k: 'Still owed', v: usd(total.balance), tone: total.balance ? 'text-brand-700' : 'text-emerald-500' },
          { k: 'Suppliers owed', v: num(withBalance) },
        ].map((f) => (
          <div key={f.k} className="bg-panel px-4 py-3">
            <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{f.k}</div>
            <div className={cx('mt-1 font-mono text-[26px] tabular-nums leading-tight', f.tone ?? 'text-ink')}>{f.v}</div>
          </div>
        ))}
      </div>

      <Card>
        {rows.length === 0 ? (
          <Empty icon={<Factory className="h-5 w-5" />} title="No suppliers yet" body="Suppliers come from the supplier column when you import your sheet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="px-4 py-2.5 font-medium">Supplier</th>
                  <th className="px-3 py-2.5 text-right font-medium">Units</th>
                  <th className="px-3 py-2.5 text-right font-medium">Bought</th>
                  <th className="px-3 py-2.5 text-right font-medium">Paid</th>
                  <th className="px-3 py-2.5 text-right font-medium">Owed</th>
                  <th className="hidden px-3 py-2.5 font-medium md:table-cell">Paid so far</th>
                  <th className="px-3 py-2.5 text-right font-medium">Oldest unpaid</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <SupplierLine key={r.name} r={r} open={open === r.name} onToggle={() => setOpen(open === r.name ? null : r.name)} onPay={() => setPaying(r)} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <PartnerLinks />
      {paying && <PayModal row={paying} onClose={() => setPaying(null)} />}
    </>
  )
}

function SupplierLine({ r, open, onToggle, onPay }: { r: SupplierRow; open: boolean; onToggle: () => void; onPay: () => void }) {
  const { openUnit } = useStore()
  const p = pct(r.paid, r.owed)
  const units = [...r.units].sort((a, b) => balance(b) - balance(a) || (a.purchase_date ?? '').localeCompare(b.purchase_date ?? ''))
  return (
    <>
      <tr className="cursor-pointer border-b border-line hover:bg-slate-50" onClick={onToggle}>
        <td className="px-4 py-2.5">
          <span className="flex items-center gap-1.5 font-semibold text-ink">
            <ChevronRight className={cx('h-4 w-4 text-muted transition-transform', open && 'rotate-90')} />
            {r.name}
          </span>
        </td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{num(r.units.length)}</td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{usd(r.owed)}</td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-500">{usd(r.paid)}</td>
        <td className={cx('px-3 py-2.5 text-right font-mono font-semibold tabular-nums', r.balance ? 'text-brand-700' : 'text-muted')}>{r.balance ? usd(r.balance) : 'Paid'}</td>
        <td className="hidden px-3 py-2.5 md:table-cell">
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-28 bg-slate-200"><div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, p)}%` }} /></div>
            <span className="font-mono text-xs tabular-nums text-muted">{p}%</span>
          </div>
        </td>
        <td className={cx('px-3 py-2.5 text-right font-mono tabular-nums', (r.oldestDays ?? 0) > 30 ? 'text-rose-500' : 'text-muted')}>{r.oldestDays !== null ? `${r.oldestDays}d` : '—'}</td>
        <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
          {r.balance > 0 && r.name !== 'No supplier' && (
            <Button size="sm" icon={<Banknote className="h-4 w-4" />} onClick={onPay}>Record payment</Button>
          )}
        </td>
      </tr>
      {open && (
        <tr className="border-b border-line bg-canvas">
          <td colSpan={8} className="px-4 py-2">
            <table className="w-full text-[13px]">
              <tbody>
                {units.map((u) => (
                  <tr key={u.id} className="cursor-pointer hover:bg-slate-50" onClick={() => openUnit(u.id)}>
                    <td className="py-1.5 pl-6 font-vin text-ink">{u.vin}</td>
                    <td className="py-1.5"><StatusBadge status={u.status} /></td>
                    <td className="py-1.5 text-muted">{u.client ?? '—'}</td>
                    <td className="py-1.5 text-muted">{fmtDate(u.purchase_date)}</td>
                    <td className="py-1.5 text-right font-mono tabular-nums">{usd(owed(u))}</td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-emerald-500">{usd(paid(u))}</td>
                    <td className={cx('py-1.5 pr-2 text-right font-mono tabular-nums', balance(u) ? 'text-brand-700' : 'text-muted')}>{balance(u) ? usd(balance(u)) : 'Paid'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </td>
        </tr>
      )}
    </>
  )
}

function PayModal({ row, onClose }: { row: SupplierRow; onClose: () => void }) {
  const { api, run } = useStore()
  const [amount, setAmount] = useState(String(row.balance))
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [ref, setRef] = useState('')
  const [cur, setCur] = useState('USD')
  const [rate, setRate] = useState('')
  const typed = Number(amount.replace(/[$,\s]/g, '')) || 0
  const n = cur === 'USD' ? typed : Number(rate) ? toUsd(typed, cur, Number(rate)) : 0
  const plan = useMemo(() => allocate(row.units, n), [row.units, n])
  const applied = plan.reduce((a, p) => a + p.amount, 0)
  const extra = Math.round((n - applied) * 100) / 100

  async function save() {
    const ok = await run(async () => {
      for (const { unit, amount } of plan) await api.updateUnit(unit.id, { payments: [...(unit.payments ?? []), { date, amount, ref: ref.trim() || null, ...(cur === 'USD' ? {} : { currency: cur, rate: Number(rate), orig: Math.round(amount * Number(rate) * 100) / 100 }) }] })
      return plan.length
    }, (k) => `Payment of ${usd(applied)} to ${row.name} recorded on ${k} unit${k === 1 ? '' : 's'}`)
    if (ok !== undefined) onClose()
  }

  return (
    <Modal
      title={`Record payment to ${row.name}`}
      subtitle={`${usd(row.balance)} still owed on ${row.unpaid} unit${row.unpaid === 1 ? '' : 's'}. Paid oldest purchase first.`}
      onClose={onClose}
      width="max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!plan.length}>Save payment</Button>
        </>
      }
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
        <Field label="Reference" className="col-span-2"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Wire, check #" /></Field>
      </div>
      {cur !== 'USD' && <p className="mt-2 font-mono text-xs text-muted">= {usd(n)} USD</p>}
      <div className="mt-4 border border-line">
        <div className="border-b border-line px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-muted">Goes to {plan.length} unit{plan.length === 1 ? '' : 's'}</div>
        <div className="scroll-thin max-h-60 overflow-y-auto">
          {plan.map(({ unit, amount }) => (
            <div key={unit.id} className="flex items-center justify-between gap-3 px-3 py-1.5 text-[13px]">
              <span className="font-vin text-ink">{unit.vin}</span>
              <span className="text-muted">{fmtDate(unit.purchase_date)}</span>
              <span className="ml-auto font-mono tabular-nums text-emerald-500">{usd(amount)}</span>
              <span className="w-24 text-right font-mono text-xs tabular-nums text-muted">{balance(unit) - amount > 0.005 ? `${usd(balance(unit) - amount)} left` : 'paid off'}</span>
            </div>
          ))}
          {!plan.length && <div className="px-3 py-3 text-sm text-muted">Enter an amount.</div>}
        </div>
      </div>
      {extra > 0 && <p className="mt-3 text-sm text-amber-700">{usd(extra)} is more than what is owed and won’t be recorded.</p>}
    </Modal>
  )
}

'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, ScanLine, Search, Ship, Upload, X, ListChecks, Container, AlertTriangle, FileWarning, FileText } from 'lucide-react'
import { flaggedProof } from '@/lib/proof'
import { useStore } from '@/lib/store'
import { FLOW, ISSUES, KINDS, STATUSES, statusInfo } from '@/lib/labels'
import { daysInStatus, displayVin, fmtDate, isStale, num } from '@/lib/format'
import { download, unitsToCsv } from '@/lib/csv'
import type { Status, Unit, UnitKind } from '@/lib/types'
import { Button, Card, Checkbox, Empty, Input, Menu, MenuItem, PageHeader, Select, Spinner, StatusBadge, Tabs, cx } from '@/components/ui'

type View = 'all' | 'active' | 'at_port' | 'shipped' | 'delivered' | 'attention' | 'paperwork' | 'stock'
type SortKey = 'vin' | 'client' | 'supplier' | 'purchase_date' | 'status' | 'days'
const PAGE = 50

export default function UnitsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Units />
    </Suspense>
  )
}

function Units() {
  const { data, openUnit, setModal, run, api, shipmentsById } = useStore()
  const params = useSearchParams()
  const router = useRouter()

  const [view, setView] = useState<View>((params.get('view') as View) ?? 'all')
  const [status, setStatus] = useState<Status | ''>((params.get('status') as Status) ?? '')
  const [client, setClient] = useState(params.get('client') ?? '')
  const [kind, setKind] = useState<UnitKind | ''>('')
  const [port, setPort] = useState('')
  const [shipment, setShipment] = useState(params.get('shipment') ?? '')
  const [q, setQ] = useState(params.get('q') ?? '')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'purchase_date', dir: -1 })
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  // Keep the URL in sync so filtered views can be bookmarked and shared.
  useEffect(() => {
    const p = new URLSearchParams()
    if (view !== 'all') p.set('view', view)
    if (status) p.set('status', status)
    if (client) p.set('client', client)
    if (shipment) p.set('shipment', shipment)
    if (q) p.set('q', q)
    router.replace(`/units${p.toString() ? `?${p}` : ''}`, { scroll: false })
    setPage(0)
  }, [view, status, client, shipment, q, router])

  const all = useMemo(() => data?.units ?? [], [data])
  const opts = useMemo(() => {
    const uniq = (f: (u: Unit) => string | null) => [...new Set(all.map(f).filter(Boolean) as string[])].sort()
    return { clients: uniq((u) => u.client), ports: uniq((u) => u.port), kinds: [...new Set(all.map((u) => u.kind))] }
  }, [all])

  const inView = (u: Unit, v: View) =>
    v === 'all' ||
    (v === 'active' && u.status !== 'delivered') ||
    (v === 'at_port' && u.status === 'at_port') ||
    (v === 'shipped' && u.status === 'shipped') ||
    (v === 'delivered' && u.status === 'delivered') ||
    (v === 'attention' && (u.issues.length > 0 || isStale(u))) ||
    (v === 'paperwork' && flaggedProof(u, data?.docKinds[u.id]).length > 0) ||
    (v === 'stock' && !u.client && u.status !== 'delivered')

  const filtered = useMemo(() => {
    const n = q.trim().toUpperCase()
    const rows = all.filter(
      (u) =>
        inView(u, view) &&
        (!status || u.status === status) &&
        (!client || u.client === client) &&
        (!kind || u.kind === kind) &&
        (!port || u.port === port) &&
        (!shipment || (shipment === 'none' ? !u.shipment_id : u.shipment_id === shipment)) &&
        (!n ||
          u.vin.includes(n) ||
          (u.client ?? '').includes(n) ||
          (u.supplier ?? '').toUpperCase().includes(n) ||
          (u.description ?? '').toUpperCase().includes(n) ||
          (u.invoice ?? '').toUpperCase().includes(n)),
    )
    const val = (u: Unit): string | number => {
      switch (sort.key) {
        case 'vin': return u.vin
        case 'client': return u.client ?? '~'
        case 'supplier': return u.supplier ?? '~'
        case 'purchase_date': return u.purchase_date ?? ''
        case 'status': return u.status === 'on_hold' ? -1 : FLOW.indexOf(u.status)
        case 'days': return daysInStatus(u)
      }
    }
    return rows.sort((a, b) => {
      const x = val(a), y = val(b)
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir || a.vin.localeCompare(b.vin)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, view, status, client, kind, port, shipment, q, sort])

  if (!data) return <Spinner />

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE))
  const shown = filtered.slice(page * PAGE, page * PAGE + PAGE)
  const pageAllSelected = shown.length > 0 && shown.every((u) => selected.has(u.id))
  const pageSomeSelected = shown.some((u) => selected.has(u.id))
  const filters = [status, client, kind, port, shipment, q].filter(Boolean).length
  const count = (v: View) => all.filter((u) => inView(u, v)).length

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  const toggleSort = (key: SortKey) => setSort((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : key === 'days' || key === 'purchase_date' ? -1 : 1 }))

  async function bulkStatus(st: Status) {
    const ids = [...selected]
    const r = await run(() => api.setStatus(st, '', { ids }), (r) => `${r.updated} unit${r.updated === 1 ? '' : 's'} → ${statusInfo(st).en}`)
    if (r) setSelected(new Set())
  }

  async function removeFromShipment() {
    const ids = [...selected]
    const r = await run(() => api.setUnitsShipment(ids, null), `${ids.length} removed from shipment`)
    if (r !== undefined) setSelected(new Set())
  }

  const Th = ({ k, children, className }: { k?: SortKey; children: React.ReactNode; className?: string }) => (
    <th className={cx('whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium text-muted', className)}>
      {k ? (
        <button onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 hover:text-ink">
          {children}
          {sort.key === k && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
        </button>
      ) : (
        children
      )}
    </th>
  )

  return (
    <>
      <PageHeader
        title="Units"
        subtitle={`${num(all.length)} units tracked by VIN`}
        actions={
          <>
            <Button icon={<Download className="h-4 w-4" />} onClick={() => download(`units-${new Date().toISOString().slice(0, 10)}.csv`, unitsToCsv(filtered, data.shipments))}>
              Export
            </Button>
            <Button icon={<ScanLine className="h-4 w-4" />} onClick={() => setModal({ type: 'vins' })}>
              Update by VIN
            </Button>
            <Button variant="primary" icon={<Upload className="h-4 w-4" />} onClick={() => setModal({ type: 'import' })}>
              Import
            </Button>
          </>
        }
      />

      <Card>
        <Tabs<View>
          value={view}
          onChange={(v) => {
            setView(v)
            setStatus('')
          }}
          tabs={[
            { key: 'all', label: 'All', count: count('all') },
            { key: 'active', label: 'Active', count: count('active') },
            { key: 'at_port', label: 'At port', count: count('at_port') },
            { key: 'shipped', label: 'Shipped', count: count('shipped') },
            { key: 'delivered', label: 'Delivered', count: count('delivered') },
            { key: 'attention', label: 'Needs attention', count: count('attention') },
            { key: 'paperwork', label: 'Missing papers', count: count('paperwork') },
            { key: 'stock', label: 'In stock (unsold)', count: count('stock') },
          ]}
        />

        <div className="grid grid-cols-2 gap-2 border-b border-line p-3 sm:grid-cols-3 lg:grid-cols-[minmax(220px,1.6fr)_repeat(5,minmax(0,1fr))]">
          <div className="relative col-span-2 sm:col-span-3 lg:col-span-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input className="pl-8" placeholder="VIN, last 6, client, supplier, invoice" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value as Status)} aria-label="Status">
            <option value="">Any status</option>
            {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.en}</option>)}
          </Select>
          <Select value={client} onChange={(e) => setClient(e.target.value)} aria-label="Client">
            <option value="">All clients</option>
            {opts.clients.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select value={kind} onChange={(e) => setKind(e.target.value as UnitKind)} aria-label="Type">
            <option value="">All types</option>
            {opts.kinds.map((k) => <option key={k} value={k}>{KINDS[k].en}</option>)}
          </Select>
          <Select value={port} onChange={(e) => setPort(e.target.value)} aria-label="Port of loading">
            <option value="">All loading ports</option>
            {opts.ports.map((p) => <option key={p}>{p}</option>)}
          </Select>
          <Select value={shipment} onChange={(e) => setShipment(e.target.value)} aria-label="Shipment">
            <option value="">Any shipment</option>
            <option value="none">Not in a shipment</option>
            {data.shipments.map((s) => <option key={s.id} value={s.id}>{s.ref}</option>)}
          </Select>
        </div>

        {filters > 0 && (
          <div className="flex items-center justify-between border-b border-line bg-slate-50/60 px-3 py-2 text-[13px] text-muted">
            <span>
              {num(filtered.length)} of {num(count(view))} match
            </span>
            <button
              className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
              onClick={() => (setStatus(''), setClient(''), setKind(''), setPort(''), setShipment(''), setQ(''))}
            >
              <X className="h-3.5 w-3.5" /> Clear filters
            </button>
          </div>
        )}

        {filtered.length === 0 ? (
          <Empty icon={<Container className="h-5 w-5" />} title="No units match" body="Try a different filter or search." />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto scroll-thin md:block">
              <table className="w-full text-[13px]">
                <thead className="border-b border-line bg-slate-50/70">
                  <tr>
                    <th className="w-10 px-3 py-2.5">
                      <Checkbox
                        label="Select page"
                        checked={pageAllSelected}
                        indeterminate={!pageAllSelected && pageSomeSelected}
                        onChange={() =>
                          setSelected((s) => {
                            const n = new Set(s)
                            for (const u of shown) pageAllSelected ? n.delete(u.id) : n.add(u.id)
                            return n
                          })
                        }
                      />
                    </th>
                    <Th k="vin">VIN</Th>
                    <Th className="hidden lg:table-cell">Type</Th>
                    <Th k="client">Client</Th>
                    <Th k="supplier" className="hidden xl:table-cell">Supplier</Th>
                    <Th k="purchase_date">Purchased</Th>
                    <Th>Shipment</Th>
                    <Th k="status">Status</Th>
                    <Th k="days" className="text-right">Days</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {shown.map((u) => {
                    const sh = u.shipment_id ? shipmentsById.get(u.shipment_id) : undefined
                    const d = daysInStatus(u)
                    const stale = isStale(u)
                    return (
                      <tr key={u.id} onClick={() => openUnit(u.id)} className={cx('cursor-pointer hover:bg-slate-50', selected.has(u.id) && 'bg-brand-50/50 hover:bg-brand-50')}>
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <Checkbox label={`Select ${u.vin}`} checked={selected.has(u.id)} onChange={() => toggle(u.id)} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className={cx('font-vin font-semibold', u.id_kind === 'none' ? 'text-muted' : 'text-ink')}>{displayVin(u)}</span>
                            {(() => {
                              const miss = flaggedProof(u, data?.docKinds[u.id])
                              return miss.length > 0 ? (
                                <span title={`Missing: ${miss.map((m) => m.en).join(', ')}`} className="inline-flex">
                                  <FileWarning className="h-3.5 w-3.5 text-route" />
                                </span>
                              ) : null
                            })()}
                            {u.issues.length > 0 && (
                              <span title={u.issues.map((i) => ISSUES[i]).join(' · ')} className="inline-flex">
                                <AlertTriangle className={cx('h-3.5 w-3.5', u.issues.some((i) => i.startsWith('vin') || i === 'missing_vin') ? 'text-rose-500' : 'text-amber-500')} />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2.5 text-slate-600 lg:table-cell">{KINDS[u.kind].en}</td>
                        <td className="max-w-[180px] truncate px-3 py-2.5 font-medium text-ink">{u.client ?? '—'}</td>
                        <td className="hidden max-w-[180px] truncate px-3 py-2.5 text-slate-600 xl:table-cell">{u.supplier ?? '—'}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-600">{fmtDate(u.purchase_date, 'MMM d, yyyy')}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                          {sh ? <span className="inline-flex items-center gap-1"><Ship className="h-3.5 w-3.5 text-slate-400" />{sh.ref}</span> : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge status={u.status} />
                        </td>
                        <td className={cx('whitespace-nowrap px-3 py-2.5 text-right tabular-nums', stale ? 'font-semibold text-amber-700' : 'text-slate-500')}>{d}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Phone list */}
            <ul className="divide-y divide-line md:hidden">
              {shown.map((u) => (
                <li key={u.id} className={cx('flex items-center gap-3 px-3 py-3', selected.has(u.id) && 'bg-brand-50/50')}>
                  <Checkbox label={`Select ${u.vin}`} checked={selected.has(u.id)} onChange={() => toggle(u.id)} />
                  <button className="min-w-0 flex-1 text-left" onClick={() => openUnit(u.id)}>
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-vin text-[13px] font-semibold text-ink">{displayVin(u)}</span>
                      {u.issues.length > 0 && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted">{[KINDS[u.kind].en, u.client, `${daysInStatus(u)}d`].filter(Boolean).join(' · ')}</div>
                  </button>
                  <StatusBadge status={u.status} />
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2.5 text-[13px] text-muted">
              <span className="tabular-nums">
                {num(page * PAGE + 1)}–{num(Math.min(filtered.length, page * PAGE + PAGE))} of {num(filtered.length)}
                {filtered.length > shown.length && selected.size < filtered.length && pageAllSelected && (
                  <button className="ml-3 font-medium text-brand-700 hover:underline" onClick={() => setSelected(new Set(filtered.map((u) => u.id)))}>
                    Select all {num(filtered.length)}
                  </button>
                )}
              </span>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous page" icon={<ChevronLeft className="h-4 w-4" />} />
                <span className="px-1 tabular-nums">{page + 1} / {pages}</span>
                <Button size="sm" variant="ghost" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Next page" icon={<ChevronRight className="h-4 w-4" />} />
              </div>
            </div>
          </>
        )}
      </Card>

      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
          <div className="flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-line bg-panel p-2 pl-4 shadow-pop">
            <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
              <ListChecks className="h-4 w-4 text-brand-600" />
              {num(selected.size)} selected
            </span>
            <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
            <Menu up button={(open) => <Button size="sm" variant="primary" onClick={open}>Set status</Button>}>
              {(close) =>
                STATUSES.map((s) => (
                  <MenuItem key={s.key} onClick={() => (close(), bulkStatus(s.key))} icon={<span className={cx('h-2 w-2 rounded-full', s.dot)} />}>
                    {s.en}
                  </MenuItem>
                ))
              }
            </Menu>
            <Menu up button={(open) => <Button size="sm" icon={<Ship className="h-4 w-4" />} onClick={open}>Shipment</Button>}>
              {(close) => (
                <>
                  <MenuItem onClick={() => (close(), setModal({ type: 'newShipment', unitIds: [...selected], onDone: () => setSelected(new Set()) }))}>New shipment…</MenuItem>
                  <MenuItem onClick={() => (close(), setModal({ type: 'addToShipment', unitIds: [...selected], onDone: () => setSelected(new Set()) }))}>Add to existing…</MenuItem>
                  <MenuItem onClick={() => (close(), removeFromShipment())}>Remove from shipment</MenuItem>
                </>
              )}
            </Menu>
            <Button size="sm" icon={<FileText className="h-4 w-4" />} onClick={() => router.push(`/invoice?units=${[...selected].join(',')}`)}>
              Invoice
            </Button>
            <Button size="sm" icon={<Download className="h-4 w-4" />} onClick={() => download('units-selected.csv', unitsToCsv(all.filter((u) => selected.has(u.id)), data.shipments))}>
              Export
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} aria-label="Clear selection" icon={<X className="h-4 w-4" />} />
          </div>
        </div>
      )}
    </>
  )
}

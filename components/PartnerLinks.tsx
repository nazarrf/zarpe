'use client'

// Manage the no-login links that suppliers and forwarders use to update their units.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Copy, Check, ExternalLink, Link2, MessageCircle } from 'lucide-react'
import { useStore } from '@/lib/store'
import type { PartnerLink } from '@/lib/types'
import { Button, Callout, Card, CardHeader, cx } from './ui'

export function PartnerLinks() {
  const { api, run, data } = useStore()
  const [links, setLinks] = useState<PartnerLink[] | null | undefined>(undefined)
  const [copied, setCopied] = useState<string | null>(null)
  const load = useCallback(() => api.listPartnerLinks().then(setLinks, () => setLinks(null)), [api])
  useEffect(() => {
    load()
  }, [load])

  const names = useMemo(() => {
    const open = (data?.units ?? []).filter((u) => u.status !== 'delivered')
    const count = (k: 'supplier' | 'forwarder') => {
      const m = new Map<string, number>()
      for (const u of open) if (u[k]) m.set(u[k]!, (m.get(u[k]!) ?? 0) + 1)
      return [...m.entries()].sort((a, b) => b[1] - a[1])
    }
    return { supplier: count('supplier'), forwarder: count('forwarder') }
  }, [data])

  if (links === undefined) return null
  const url = (l: PartnerLink) => `${window.location.origin}/p/${l.token}`
  const find = (kind: PartnerLink['kind'], name: string) => links?.find((l) => l.kind === kind && l.name === name && !l.revoked)

  async function copy(l: PartnerLink) {
    await navigator.clipboard.writeText(url(l)).catch(() => window.prompt('Copy this link', url(l)))
    setCopied(l.id)
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <Card className="mt-6">
      <CardHeader title="Supplier and forwarder links" subtitle="Private links, no login. Suppliers mark units ready; forwarders add bookings. They never see your clients or sale prices." />
      {links === null ? (
        <div className="p-4"><Callout tone="amber">Partner links turn on with the v6 database update. Ask your Zarpe admin.</Callout></div>
      ) : (
        <div className="grid gap-px bg-line md:grid-cols-2">
          {(['supplier', 'forwarder'] as const).map((kind) => (
            <div key={kind} className="bg-panel">
              <div className="border-b border-line px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-muted">{kind === 'supplier' ? 'Suppliers' : 'Forwarders'}</div>
              <ul className="divide-y divide-line">
                {names[kind].slice(0, 12).map(([name, n]) => {
                  const l = find(kind, name)
                  return (
                    <li key={name} className="flex items-center gap-2 px-4 py-2 text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">{name}</span>
                      <span className="font-mono text-xs text-muted">{n} open</span>
                      {l ? (
                        <>
                          <Button size="sm" icon={copied === l.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} onClick={() => copy(l)}>{copied === l.id ? 'Copied' : 'Copy'}</Button>
                          <a className="p-1.5 text-emerald-500 hover:text-emerald-700" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Actualice sus unidades aquí: ${url(l)}`)}`} aria-label="WhatsApp"><MessageCircle className="h-4 w-4" /></a>
                          <a className="p-1.5 text-muted hover:text-ink" target="_blank" rel="noreferrer" href={`/p/${l.token}`} aria-label="Preview"><ExternalLink className="h-4 w-4" /></a>
                          <button className={cx('px-1.5 text-xs text-muted hover:text-rose-500')} onClick={() => run(() => api.setPartnerRevoked(l.id, true), `Link turned off for ${name}`).then(load)}>Turn off</button>
                        </>
                      ) : (
                        <Button size="sm" icon={<Link2 className="h-4 w-4" />} onClick={() => run(() => api.createPartnerLink(kind, name), `Link made for ${name}`).then(load)}>Make link</Button>
                      )}
                    </li>
                  )
                })}
                {!names[kind].length && <li className="px-4 py-3 text-sm text-muted">None with open units.</li>}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

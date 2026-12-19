'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Copy, Check, ExternalLink, Link2, MessageCircle, Users } from 'lucide-react'
import { useStore } from '@/lib/store'
import { ago, num } from '@/lib/format'
import type { Share } from '@/lib/types'
import { Button, Card, Empty, Menu, MenuItem, PageHeader, Spinner } from '@/components/ui'

export default function ClientsPage() {
  const { data, clients, api, run } = useStore()
  const [copied, setCopied] = useState<string | null>(null)
  if (!data) return <Spinner />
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
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    {live ? (
                      <>
                        <Button size="sm" icon={copied === s.id ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} onClick={() => copy(s)}>
                          {copied === s.id ? 'Copied' : 'Copy link'}
                        </Button>
                        <a
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[13px] font-medium text-ink shadow-sm hover:bg-slate-50"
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
    </>
  )
}

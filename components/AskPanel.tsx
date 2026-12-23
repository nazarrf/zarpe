'use client'

// "Ask Zarpe": a side panel where the team asks questions about their own units
// and shipments in plain English or Spanish. When it suggests a change, the
// person confirms it before anything is saved.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Sparkles, Send, FileScan, X, Check } from 'lucide-react'
import { useStore } from '@/lib/store'
import { ask, summarize, type Turn } from '@/lib/ai/client'
import type { AskAnswer } from '@/lib/ai/schemas'
import { statusInfo } from '@/lib/labels'
import { Button, cx } from './ui'

type Msg = { role: 'user'; text: string } | { role: 'assistant'; answer: AskAnswer; done?: 'applied' | 'dismissed' } | { role: 'error'; text: string }

const SUGGESTIONS = [
  'Which units at the port have no title yet?',
  'What is due in the next 7 days?',
  'Which units have been stuck the longest, and why?',
  '¿Cuál es mi margen por cliente?',
]

/** Tiny formatter: paragraphs, "- " bullets and **bold**. Enough for short answers. */
function Rich({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/)
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') ? <strong key={i} className="text-ink">{p.slice(2, -2)}</strong> : p))
  return (
    <div className="space-y-2">
      {blocks.map((b, i) => {
        const lines = b.split('\n')
        if (lines.every((l) => /^\s*[-*•]\s/.test(l)))
          return (
            <ul key={i} className="space-y-1">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-2"><span className="text-route">›</span><span>{inline(l.replace(/^\s*[-*•]\s/, ''))}</span></li>
              ))}
            </ul>
          )
        return <p key={i} className="whitespace-pre-line">{inline(b)}</p>
      })}
    </div>
  )
}

export function AskPanel({ onClose }: { onClose: () => void }) {
  const { data, api, run, openUnit, openShipment, setModal, unitsById } = useStore()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    box.current?.focus()
  }, [])
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs, busy])
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const vinToId = new Map((data?.units ?? []).map((u) => [u.vin, u.id]))
  const refToId = new Map((data?.shipments ?? []).map((s) => [s.ref.toUpperCase(), s.id]))

  async function send(text: string) {
    const question = text.trim()
    if (!question || busy || !data) return
    setQ('')
    const history: Turn[] = msgs.flatMap((m): Turn[] => (m.role === 'user' ? [{ role: 'user' as const, text: m.text }] : m.role === 'assistant' ? [{ role: 'assistant' as const, text: m.answer.answer }] : []))
    setMsgs((m) => [...m, { role: 'user', text: question }])
    setBusy(true)
    try {
      const answer = await ask(question, summarize(data), history)
      setMsgs((m) => [...m, { role: 'assistant', answer }])
    } catch (e) {
      setMsgs((m) => [...m, { role: 'error', text: (e as Error).message }])
    } finally {
      setBusy(false)
    }
  }

  async function confirm(i: number, a: NonNullable<AskAnswer['action']>) {
    const vins = a.vins.filter((v) => vinToId.has(v))
    const r = await run(() => api.setStatus(a.status, a.note, { vins }), (r) => `${r.updated} unit${r.updated === 1 ? '' : 's'} marked ${statusInfo(a.status).en.toLowerCase()}`)
    if (r) setMsgs((m) => m.map((x, j) => (j === i && x.role === 'assistant' ? { ...x, done: 'applied' } : x)))
  }

  const chip = (label: ReactNode, onClick: () => void, key: string) => (
    <button key={key} onClick={onClick} className="border border-line bg-canvas px-1.5 py-0.5 font-vin text-[11.5px] text-brand-700 hover:border-brand-600">
      {label}
    </button>
  )

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50" onMouseDown={onClose}>
      <aside onMouseDown={(e) => e.stopPropagation()} className="flex h-full w-full max-w-lg flex-col border-l border-line bg-panel shadow-pop animate-in" aria-label="Ask Zarpe">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="flex h-6 w-6 items-center justify-center bg-route text-onbrand"><Sparkles className="h-3.5 w-3.5" /></span>
          <span className="font-mono text-sm font-semibold uppercase tracking-[0.12em] text-ink">Ask Zarpe</span>
          <span className="font-mono text-[11px] uppercase text-muted">AI · EN / ES</span>
          <button onClick={() => setModal({ type: 'readDoc' })} className="ml-auto flex items-center gap-1.5 border border-line px-2 py-1 font-mono text-[11px] uppercase tracking-wide text-ink hover:border-brand-600 hover:text-brand-700">
            <FileScan className="h-3.5 w-3.5" /> Read a document
          </button>
          <button onClick={onClose} className="p-1 text-muted hover:text-ink" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>

        <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 text-[14px] leading-relaxed text-slate-700">
          {msgs.length === 0 && (
            <div>
              <p className="text-ink">Ask anything about your units, shipments, papers and money. I read the same data you see, and I never change anything without your OK.</p>
              <div className="mt-4 space-y-1.5">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => send(s)} className="flex w-full items-center gap-2 border border-line px-3 py-2 text-left text-[13.5px] text-ink hover:border-brand-600 hover:bg-brand-50">
                    <span className="font-mono text-route">&gt;</span> {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {msgs.map((m, i) =>
            m.role === 'user' ? (
              <div key={i} className="flex gap-2 font-mono text-[13px] text-brand-700"><span className="text-route">&gt;</span><span className="whitespace-pre-wrap">{m.text}</span></div>
            ) : m.role === 'error' ? (
              <div key={i} className="border-l-2 border-rose-500 bg-rose-50 px-3 py-2 text-rose-800">{m.text}</div>
            ) : (
              <div key={i} className="border-l-2 border-line pl-3">
                <Rich text={m.answer.answer} />
                {(m.answer.vins.length > 0 || m.answer.shipments.length > 0) && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {m.answer.shipments.filter((r) => refToId.has(r.toUpperCase())).map((r) => chip(r, () => openShipment(refToId.get(r.toUpperCase())!), 's' + r))}
                    {m.answer.vins.filter((v) => vinToId.has(v)).slice(0, 40).map((v) => chip(v, () => openUnit(vinToId.get(v)!), 'v' + v))}
                  </div>
                )}
                {m.answer.action && (
                  <div className="mt-3 border border-brand-300 bg-brand-50 p-3">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-brand-700">Suggested change</div>
                    <p className="mt-1 text-ink">
                      Mark {m.answer.action.vins.filter((v) => vinToId.has(v)).length} unit(s) as <strong>{statusInfo(m.answer.action.status).en}</strong>. {m.answer.action.reason}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {m.answer.action.vins.filter((v) => vinToId.has(v)).slice(0, 6).map((v) => unitsById.get(vinToId.get(v)!)?.vin).join(', ')}
                      {m.answer.action.vins.length > 6 ? ' …' : ''}
                    </p>
                    {m.done ? (
                      <p className="mt-2 font-mono text-xs uppercase text-muted">{m.done === 'applied' ? 'Saved' : 'Dismissed'}</p>
                    ) : (
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" variant="primary" icon={<Check className="h-4 w-4" />} onClick={() => confirm(i, m.answer.action!)}>Confirm</Button>
                        <Button size="sm" variant="ghost" onClick={() => setMsgs((x) => x.map((y, j) => (j === i && y.role === 'assistant' ? { ...y, done: 'dismissed' } : y)))}>Dismiss</Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ),
          )}
          {busy && (
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-brand-700">
              <Sparkles className="h-4 w-4 animate-pulse" /> Thinking<span className="caret">_</span>
            </div>
          )}
          <div ref={end} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            send(q)
          }}
          className="flex items-end gap-2 border-t border-line p-3"
        >
          <span className="pb-2 font-mono text-sm font-semibold text-route">&gt;</span>
          <textarea
            ref={box}
            value={q}
            rows={1}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send(q)
              }
            }}
            placeholder="Ask about units, shipments, papers, margin…"
            aria-label="Ask Zarpe"
            className={cx('max-h-32 min-h-[36px] flex-1 resize-none border-0 bg-transparent py-2 text-[14px] text-ink placeholder:text-slate-400 focus:outline-none')}
          />
          <Button type="submit" variant="primary" size="sm" disabled={!q.trim() || busy} aria-label="Send" icon={<Send className="h-4 w-4" />} />
        </form>
      </aside>
    </div>
  )
}

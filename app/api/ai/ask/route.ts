// "Ask Zarpe": questions about the company's own units and shipments.
// The browser sends a compact copy of what the signed-in person can already see
// (row-level security decided that), so the AI never reads the database itself.
// Any change it suggests comes back as a proposal the person must confirm.
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { AI_MODEL, aiEnabled, aiError, anthropic, json, requireUser } from '@/lib/ai/server'
import { AskAnswer } from '@/lib/ai/schemas'
import { demoAnswer } from '@/lib/ai/demo'

export const runtime = 'nodejs'
export const maxDuration = 120

const INSTRUCTIONS = `You are Zarpe's assistant inside an export tracking app used by US equipment exporters (reefer trailers, dry vans, trucks) shipping to Latin America.
You answer questions using only the company data in the <data> block. If the data does not answer the question, say so plainly; never invent units, dates or amounts.
Reply in the language the user writes in (English or Spanish). Be short: lead with the answer, then at most a few bullet points. Use exact VINs and BL numbers.
Unit status meanings: purchased, pickup (waiting for a truck), in_transit (on the road to the port), at_port, shipped (on the vessel), delivered, on_hold.
Export rule worth knowing: US Customs needs the original title and the AES filing (ITN) at the port at least 72 hours before the vessel sails.
Days = days in the current status. "papers" lists required documents that are missing. Money fields are USD.
When the user asks you to change unit statuses, return an action with the exact VINs from the data. The app asks the user to confirm before saving. Only set_status is supported; for anything else, explain how to do it in the app.
List the VINs and shipment refs your answer is about in vins and shipments so the app can link them.`

type Turn = { role: 'user' | 'assistant'; text: string }

export async function POST(req: Request) {
  const denied = await requireUser(req)
  if (denied) return denied

  const body = (await req.json().catch(() => null)) as { question?: string; data?: string; history?: Turn[] } | null
  const question = body?.question?.trim()
  if (!question) return json({ error: 'Type a question.' }, 400)
  if (question.length > 2000) return json({ error: 'That question is too long.' }, 400)
  const data = String(body?.data ?? '').slice(0, 600_000)

  if (!aiEnabled()) {
    if (process.env.NEXT_PUBLIC_DEMO === '1') return json({ answer: demoAnswer(question, data) })
    return json({ error: 'AI is not switched on yet. Ask your Zarpe admin to add the AI key.', off: true }, 503)
  }

  const history = (body?.history ?? []).slice(-8).filter((t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string')

  try {
    const res = await anthropic().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium', format: betaZodOutputFormat(AskAnswer) },
      // The data block is cached so follow-up questions are faster and cheaper.
      system: [
        { type: 'text', text: INSTRUCTIONS },
        { type: 'text', text: `<data>\n${data}\n</data>`, cache_control: { type: 'ephemeral' } },
      ],
      messages: [
        ...history.map((t) => ({ role: t.role, content: t.text })),
        { role: 'user' as const, content: question },
      ],
    })
    if (res.stop_reason === 'refusal') return json({ error: 'The AI declined to answer that.' }, 422)
    if (res.stop_reason !== 'end_turn' || !res.parsed_output) return json({ error: 'The AI could not finish that answer. Try asking it more simply.' }, 422)
    return json({ answer: res.parsed_output })
  } catch (e) {
    return aiError(e)
  }
}

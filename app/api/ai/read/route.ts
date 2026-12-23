// AI document reader: a BL, booking, invoice or title goes in, a draft comes out.
// Nothing is saved here. The person reviews the draft in the app and applies it.
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { AI_MODEL, aiEnabled, aiError, anthropic, json, requireUser } from '@/lib/ai/server'
import { DocDraft } from '@/lib/ai/schemas'
import { demoDraft } from '@/lib/ai/demo'

export const runtime = 'nodejs'
export const maxDuration = 120

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const
const MAX_BYTES = 4 * 1024 * 1024

const INSTRUCTIONS = `You read shipping and purchase paperwork for a US equipment exporter (reefer trailers, dry vans, trucks, gensets) shipping to Latin America.
Fill every field you can find in the document. Use null when a field is not there; never guess a value that is not printed.
VINs: copy them exactly, uppercase, no spaces or dashes. A VIN is usually 17 characters; serial numbers on reefer units and gensets can be shorter. If a character is hard to read, still copy your best reading and add a warning naming that VIN.
Dates: convert to YYYY-MM-DD. Amounts: plain numbers without currency signs or commas.
Put per-unit prices on each unit, and freight, trucking, port or documentation charges in charges.`

export async function POST(req: Request) {
  const denied = await requireUser(req)
  if (denied) return denied

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return json({ error: 'Choose a PDF or a photo of the document.' }, 400)
  if (file.size > MAX_BYTES) return json({ error: 'That file is over 4 MB. Try a smaller scan or a photo.' }, 400)

  const isPdf = file.type === 'application/pdf'
  const isImage = (IMAGE_TYPES as readonly string[]).includes(file.type)
  if (!isPdf && !isImage) return json({ error: 'Only PDF, JPG, PNG or WebP files can be read.' }, 400)

  if (!aiEnabled()) {
    if (process.env.NEXT_PUBLIC_DEMO === '1') return json({ draft: demoDraft(file.name) })
    return json({ error: 'AI is not switched on yet. Ask your Zarpe admin to add the AI key.', off: true }, 503)
  }

  const data = Buffer.from(await file.arrayBuffer()).toString('base64')
  const source = isPdf
    ? ({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } } as const)
    : ({ type: 'image', source: { type: 'base64', media_type: file.type as (typeof IMAGE_TYPES)[number], data } } as const)

  try {
    const res = await anthropic().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium', format: betaZodOutputFormat(DocDraft) },
      system: INSTRUCTIONS,
      messages: [{ role: 'user', content: [source, { type: 'text', text: `File name: ${file.name}. Read this document.` }] }],
    })
    if (res.stop_reason === 'refusal') return json({ error: 'The AI declined to read this file.' }, 422)
    if (res.stop_reason !== 'end_turn' || !res.parsed_output) return json({ error: 'The AI could not finish reading this file. Try again or use a clearer copy.' }, 422)
    return json({ draft: res.parsed_output })
  } catch (e) {
    return aiError(e)
  }
}

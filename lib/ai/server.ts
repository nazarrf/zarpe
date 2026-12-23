// Server-only helpers for Zarpe's AI features. The Claude API key lives in the
// ANTHROPIC_API_KEY environment variable on Vercel and never reaches the browser.
import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'

export const AI_MODEL = 'claude-opus-5-6'

export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY)

let client: Anthropic | null = null
export function anthropic() {
  if (!client) client = new Anthropic()
  return client
}

/** Only signed-in Zarpe users may spend AI credits. Returns an error response, or null when allowed. */
export async function requireUser(req: Request): Promise<Response | null> {
  if (process.env.NEXT_PUBLIC_DEMO === '1') return null
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\s/g, '')
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').replace(/\s/g, '')
  if (!token || !url || !key) return json({ error: 'Please sign in again.' }, 401)
  const { data, error } = await createClient(url, key, { auth: { persistSession: false } }).auth.getUser(token)
  if (error || !data.user) return json({ error: 'Please sign in again.' }, 401)
  return null
}

export const json = (body: unknown, status = 200) => Response.json(body, { status })

/** Plain-language message for an API failure, without leaking internals. */
export function aiError(e: unknown): Response {
  if (e instanceof Anthropic.RateLimitError) return json({ error: 'The AI is busy right now. Try again in a minute.' }, 429)
  if (e instanceof Anthropic.AuthenticationError) return json({ error: 'The AI key on the server is not valid. Ask your Zarpe admin.' }, 500)
  if (e instanceof Anthropic.BadRequestError) return json({ error: 'The AI could not read that request. Try a smaller or clearer file.' }, 400)
  if (e instanceof Anthropic.APIError) return json({ error: `The AI service had a problem (${e.status ?? 'network'}). Try again.` }, 502)
  return json({ error: (e as Error)?.message || 'Something went wrong.' }, 500)
}

// Plans, prices and contact details shown on the website and the billing page.

export const CONTACT_EMAIL = 'fabiannazar@jesinternationalgroupinc.com'
export const TRIAL_DAYS = 14

export type PlanKey = 'starter' | 'team'

export const PLANS: { key: PlanKey; name: string; price: number; en: string[]; es: string[]; link: string }[] = [
  {
    key: 'starter',
    name: 'Starter',
    price: 149,
    en: ['Up to 3 team members', 'Unlimited units and shipments', 'Client status pages in Spanish and English', 'Documents and photos on every unit'],
    es: ['Hasta 3 usuarios', 'Unidades y embarques ilimitados', 'Páginas de estado para clientes en español e inglés', 'Documentos y fotos en cada unidad'],
    link: (process.env.NEXT_PUBLIC_STRIPE_STARTER_LINK ?? '').trim(),
  },
  {
    key: 'team',
    name: 'Team',
    price: 299,
    en: ['Unlimited team members', 'Everything in Starter', 'We load your spreadsheet for you', 'Priority support by WhatsApp'],
    es: ['Usuarios ilimitados', 'Todo lo de Starter', 'Cargamos su planilla por usted', 'Soporte prioritario por WhatsApp'],
    link: (process.env.NEXT_PUBLIC_STRIPE_TEAM_LINK ?? '').trim(),
  },
]

/** Most team members (including pending invites) each plan allows. Missing means unlimited. */
export const MEMBER_LIMIT: Record<string, number> = { starter: 3 }

/** Plans that have full access. Anything else is a trial or has lapsed. */
export const PAID = ['founder', 'starter', 'team']

/** Where the Subscribe button goes: Stripe checkout when connected, otherwise an email to us. */
export function subscribeUrl(p: (typeof PLANS)[number], orgId: string, orgName: string, email: string) {
  if (p.link) return `${p.link}?client_reference_id=${encodeURIComponent(orgId)}&prefilled_email=${encodeURIComponent(email)}`
  const subject = `Zarpe ${p.name} plan for ${orgName}`
  const body = `Hi, we would like to subscribe to the ${p.name} plan ($${p.price}/month).\n\nCompany: ${orgName}\nAccount email: ${email}`
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

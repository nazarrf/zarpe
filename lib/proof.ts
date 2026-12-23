// Each status needs its proving paper. A unit at port without its title, or
// shipped without a Bill of Lading, is flagged so it can't slip through.
import type { DocKind, Status, Unit } from './types'

export const PROOF: { kind: DocKind; en: string; es: string; from: Status[]; why: string }[] = [
  {
    kind: 'title',
    en: 'Title',
    es: 'Título',
    from: ['at_port', 'shipped', 'delivered'],
    why: 'US Customs needs the original title at the port 72 hours before the vessel sails.',
  },
  { kind: 'bl', en: 'Bill of Lading', es: 'Conocimiento de embarque', from: ['shipped', 'delivered'], why: 'Proves the unit is on board, and the buyer needs it to collect.' },
]

export type ProofState = { kind: DocKind; en: string; why: string; needed: boolean; have: boolean }

export function proofFor(u: Unit, kinds: DocKind[] | undefined): ProofState[] {
  const have = new Set(kinds ?? [])
  return PROOF.map((p) => ({ kind: p.kind, en: p.en, why: p.why, needed: p.from.includes(u.status), have: have.has(p.kind) }))
}

/** Papers this unit should already have but doesn't. */
export function missingProof(u: Unit, kinds: DocKind[] | undefined) {
  return proofFor(u, kinds).filter((p) => p.needed && !p.have)
}

/** Missing papers worth a warning: delivered units are left out, since the paperwork is history by then. */
export function flaggedProof(u: Unit, kinds: DocKind[] | undefined) {
  return u.status === 'delivered' ? [] : missingProof(u, kinds)
}

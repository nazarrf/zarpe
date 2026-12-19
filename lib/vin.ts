// VIN helpers. North American VINs (first character 1–5) carry a check digit in
// position 9; a mismatch almost always means a typo.

const VALUES: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
}
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2]

export const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/

export function isVinShaped(s: string) {
  return VIN_RE.test(s)
}

/** true = valid, false = typo likely, null = can't check (not a North American VIN). */
export function vinCheckDigitOk(vin: string): boolean | null {
  if (!VIN_RE.test(vin) || !'12345'.includes(vin[0])) return null
  let sum = 0
  for (let i = 0; i < 17; i++) {
    const c = vin[i]
    const v = /\d/.test(c) ? Number(c) : VALUES[c]
    if (v === undefined) return false
    sum += v * WEIGHTS[i]
  }
  const r = sum % 11
  return vin[8] === (r === 10 ? 'X' : String(r))
}

/** Uppercase, strip spaces. */
export const normId = (s: string) => s.toUpperCase().replace(/\s+/g, '')

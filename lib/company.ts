// The exporter's own details printed on proformas and commercial invoices.
// Kept in this browser for now (per company); moves to the database with v5.
export type CompanyProfile = {
  legalName: string
  address: string
  taxId: string
  phone: string
  email: string
  bank: string
  terms: string
  nextNumber: number
}

const key = (orgId: string) => `zarpe.company.${orgId}`

export function loadProfile(orgId: string, fallbackName: string): CompanyProfile {
  const blank: CompanyProfile = { legalName: fallbackName, address: '', taxId: '', phone: '', email: '', bank: '', terms: '', nextNumber: 1001 }
  if (typeof window === 'undefined') return blank
  try {
    return { ...blank, ...JSON.parse(localStorage.getItem(key(orgId)) ?? '{}') }
  } catch {
    return blank
  }
}

export function saveProfile(orgId: string, p: CompanyProfile) {
  localStorage.setItem(key(orgId), JSON.stringify(p))
}

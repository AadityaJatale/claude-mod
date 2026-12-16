// Pure masking rules: what counts as private text, and what it is drawn as.

export type MaskKind = 'email' | 'phone' | 'amount'

// Hidden text is drawn as a blur of shaded blocks, as long as the text it covers (at most 24 wide).
export const blur = (m: string): string => '▒'.repeat(Math.min(Math.max(m.length, 4), 24))

// name@domain.tld; a match followed by ':' is an ssh address (git@host:owner/repo) and stays
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}(?![A-Za-z0-9.-]|:)/g

// a currency sign or code next to a number: $1,200.50, € 30, 499 USD, Rs. 2,000, INR 50k
const SIGN = '[$€£¥₹₩₽¢]'
const CODE = '(?:USD|EUR|GBP|INR|JPY|CNY|AUD|CAD|CHF|SGD|AED|Rs\\.?)'
const NUMBER = '\\d{1,3}(?:[,\\s]\\d{2,3})*(?:\\.\\d+)?|\\d+(?:\\.\\d+)?'
const SCALE = '(?:\\s?(?:k|K|m|M|bn|million|billion|lakh|crore))?'
const AMOUNT = new RegExp(
  `(?:${SIGN}\\s?|${CODE}\\s?)(?:${NUMBER})${SCALE}|(?:${NUMBER})${SCALE}\\s?(?:${CODE}|${SIGN})(?![A-Za-z])`,
  'g',
)

// a phone number: an optional +country code, then digits with spaces, dots, dashes or brackets,
// 9 to 15 digits in all. Plain runs of digits without a + are left alone (ids, timestamps, hashes).
const PHONE = /(?<![\w./-])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,6}(?:[\s.-]\d{2,6}){1,4}(?![\w/-])|(?<![\w./-])\+\d{9,15}(?![\w/-])/g

function digitsIn(text: string): number {
  return text.replace(/\D/g, '').length
}

function looksLikePhone(match: string): boolean {
  const digits = digitsIn(match)
  if (digits < 9 || digits > 15) return false
  // dates and times (2026-12-16, 10.30.45) and version numbers (1.20.3) are not phones
  if (/^\d{4}-\d{2}-\d{2}$/.test(match) || /^\d{1,2}[.:]\d{2}[.:]\d{2}$/.test(match)) return false
  if (/^\d+(\.\d+){2,}$/.test(match) && !match.startsWith('+')) return false
  return true
}

/** The text with every email, phone number and money amount replaced by its label. */
export function maskText(text: string): string {
  if (!text) return text
  return text
    .replace(EMAIL, blur)
    .replace(AMOUNT, blur)
    .replace(PHONE, m => (looksLikePhone(m) ? blur(m) : m))
}

/** Counts what `maskText` would hide, by kind. */
export function countPrivate(text: string): Record<MaskKind, number> {
  const amounts = text.match(AMOUNT) ?? []
  const noAmounts = text.replace(AMOUNT, ' ')
  return {
    email: (text.match(EMAIL) ?? []).length,
    amount: amounts.length,
    phone: (noAmounts.match(PHONE) ?? []).filter(looksLikePhone).length,
  }
}

/** Masks every string inside plain data (a tool's result object), keeping its shape. */
export function maskDeep(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return maskText(value)
  if (depth > 8 || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(v => maskDeep(v, depth + 1))
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value)) out[k] = maskDeep(v, depth + 1)
  return out
}

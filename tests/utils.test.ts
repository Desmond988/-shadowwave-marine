import { describe, it, expect } from 'vitest'
import { slugify, money, whatsappLink, productMessage, safeUrl } from '../src/lib/utils'

describe('utils', () => {
  it('makes clean slugs', () => expect(slugify('  Fish Finder 7" (Déluxe) ')).toBe('fish-finder-7-deluxe'))
  it('shows quote text without a price', () => expect(money(null)).toBe('Price on request'))
  it('builds a WhatsApp link from the saved number', () => {
    const link = whatsappLink({ whatsapp: '+1 (555) 010-0000' }, productMessage({}, 'Seat', 'https://x.test/p'))!
    expect(link.startsWith('https://wa.me/15550100000?text=')).toBe(true)
    expect(decodeURIComponent(link)).toContain('interested in Seat')
  })
  it('hides WhatsApp until a number is saved', () => expect(whatsappLink({}, 'hi')).toBeNull())
  it('rejects unsafe links', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('')
    expect(safeUrl('//evil.test')).toBe('')
    expect(safeUrl('/shop')).toBe('/shop')
  })
})

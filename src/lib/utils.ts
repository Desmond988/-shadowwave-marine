import type { Product, Settings } from './types'

export const slugify = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)

export function money(n: number | null | undefined, currency = 'USD') {
  if (n == null) return 'Price on request'
  try { return new Intl.NumberFormat('en', { style: 'currency', currency }).format(n) } catch { return `${currency} ${n}` }
}

export const AVAILABILITY = { in_stock: 'In stock', limited: 'Limited stock', preorder: 'Pre-order', enquiry: 'Enquiry only', out_of_stock: 'Out of stock' } as const
export const CONDITION = { new: 'New', used: 'Used', refurbished: 'Refurbished' } as const
export const ORDER_STATUS = { pending: 'Pending', under_review: 'Under review', awaiting_payment: 'Awaiting payment', confirmed: 'Confirmed', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' } as const

export const isQuoteOnly = (p: Product) => p.availability === 'enquiry' || p.regular_price == null
export const canBuy = (p: Product) => !isQuoteOnly(p) && p.availability !== 'out_of_stock'

export function whatsappLink(s: Settings, message: string) {
  const number = (s.whatsapp ?? '').replace(/\D/g, '')
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : null
}
export const productMessage = (s: Settings, name: string, url: string) =>
  `Hello ${s.company_name || 'ShadowWave Marine'}, I am interested in ${name}. Please confirm availability, shipping options and the total price. Product link: ${url}.`

/** Only allow site paths and http(s)/mail/tel links from editable content. */
export const safeUrl = (u?: string | null) => (u && /^(\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(u) ? u : '')
export const date = (s: string) => new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
export const dateTime = (s: string) => new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

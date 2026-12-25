import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle, MessageSquare } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, useSeo, Skeleton, Empty, Failed, Field } from '../components/ui'
import Reviews from '../components/Reviews'
import { date, whatsappLink } from '../lib/utils'

export function Listing({ kind }: { kind: 'categories' | 'brands' | 'services' | 'news' }) {
  const title = { categories: 'Product categories', brands: 'Brands', services: 'Marine services', news: 'News and updates' }[kind]
  useSeo(title)
  const q = useQuery<any[]>(() => kind === 'news'
    ? supabase.from('posts').select('*, product:products(name,slug)').eq('published', true).order('published_at', { ascending: false }).limit(50)
    : supabase.from(kind).select('*').eq('published', true).order('position'), [kind])
  const link = (x: any) => (kind === 'categories' ? `/category/${x.slug}` : kind === 'brands' ? `/brand/${x.slug}` : '')
  return (
    <div className="wrap py-8">
      <h1 className="h2 mb-5">{title}</h1>
      {q.error ? <Failed error={q.error} retry={q.reload} /> : !q.data ? <Skeleton /> : !q.data.length ? <Empty title="Nothing published yet" /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {q.data.map((x) => {
            const pics: string[] = x.images ?? [x.image_url || x.logo_url].filter(Boolean)
            const inner = <>
              {pics.length > 0 && <div className="flex snap-x overflow-x-auto bg-mist">{pics.map((u) => <img key={u} src={u} alt={x.title || x.name} loading="lazy" className={`aspect-video w-full shrink-0 snap-center ${kind === 'brands' ? 'object-contain p-4' : 'object-cover'}`} />)}</div>}
              <div className="p-4">
                {x.published_at && <p className="text-xs text-slate-500">{date(x.published_at)}</p>}
                <h2 className="font-bold">{x.title || x.name}</h2>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{x.description}</p>
                {x.product && <Link to={`/product/${x.product.slug}`} className="mt-2 inline-block text-sm font-semibold text-ocean">View {x.product.name}</Link>}
                {kind === 'services' && <Link to="/messages?new=1" className="mt-2 inline-block text-sm font-semibold text-ocean">Ask about this service</Link>}
              </div>
            </>
            return link(x) ? <Link key={x.id} to={link(x)} className="card overflow-hidden hover:border-ocean">{inner}</Link> : <article key={x.id} className="card overflow-hidden">{inner}</article>
          })}
        </div>
      )}
    </div>
  )
}

const TEXT = {
  about: ['About us', 'about_text'], shipping: ['Shipping policy', 'shipping_info'], returns: ['Returns policy', 'returns_policy'],
  warranty: ['Warranty policy', 'warranty_policy'], privacy: ['Privacy policy', 'privacy_policy'], terms: ['Terms and conditions', 'terms'],
} as const

export function TextPage({ page }: { page: keyof typeof TEXT }) {
  const { settings: s } = useStore()
  const [title, key] = TEXT[page]
  useSeo(title)
  return (
    <article className="wrap max-w-3xl py-10">
      <h1 className="h2 mb-4">{title}</h1>
      <p className="whitespace-pre-line leading-relaxed text-slate-700">{s[key] || 'This page has not been published yet. Please contact us with any questions.'}</p>
      {!s[key] && <Link to="/contact" className="btn-primary mt-5">Contact us</Link>}
    </article>
  )
}

export function Contact() {
  useSeo('Contact us')
  const { settings: s, toast } = useStore()
  const [busy, setBusy] = useState(false)
  const wa = whatsappLink(s, `Hello ${s.company_name}, I have a question.`)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    setBusy(true)
    const { error } = await supabase.from('contact_enquiries').insert(Object.fromEntries(new FormData(form)))
    setBusy(false)
    if (error) return toast('Could not send your message. Please try again later.', true)
    form.reset(); toast('Message sent. We will reply by email or phone.')
  }
  return (
    <div className="wrap grid gap-8 py-8 lg:grid-cols-2">
      <div>
        <h1 className="h2">Contact us</h1>
        <div className="mt-4 grid gap-2 sm:max-w-sm">
          {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn bg-[#128c4b] text-white"><MessageCircle size={18} />WhatsApp us</a>}
          <Link to="/messages?new=1" className="btn-dark"><MessageSquare size={18} />Message us on this site</Link>
        </div>
        <dl className="mt-5 space-y-3 text-sm">
          {([['Phone', s.phone, `tel:${s.phone}`], ['Email', s.email, `mailto:${s.email}`], ['Support', s.support_email, `mailto:${s.support_email}`], ['Address', [s.address, s.country].filter(Boolean).join('\n')], ['Opening hours', s.hours]] as const)
            .map(([k, v, href]) => v && <div key={k}><dt className="text-slate-500">{k}</dt><dd className="whitespace-pre-line break-words font-medium">{href ? <a href={href}>{v}</a> : v}</dd></div>)}
        </dl>
      </div>
      <form onSubmit={submit} className="card grid content-start gap-3 p-4">
        <h2 className="text-lg font-bold">Send an enquiry</h2>
        <Field label="Name"><input name="name" required maxLength={100} autoComplete="name" className="input" /></Field>
        <Field label="Email"><input name="email" type="email" required autoComplete="email" className="input" /></Field>
        <Field label="Phone"><input name="phone" type="tel" maxLength={40} autoComplete="tel" className="input" /></Field>
        <Field label="Message"><textarea name="message" required maxLength={4000} rows={5} className="input" /></Field>
        <button className="btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send enquiry'}</button>
      </form>
    </div>
  )
}

export function BusinessReviews() {
  useSeo('Customer reviews', 'Reviews of our service from customers.')
  return <div className="wrap max-w-3xl pb-10 pt-2"><Reviews /></div>
}

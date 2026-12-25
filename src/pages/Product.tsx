import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Heart, MessageCircle, MessageSquare, ShoppingCart, ZoomIn, Anchor } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, useSeo, Skeleton, Failed, Modal } from '../components/ui'
import ProductCard, { Price } from '../components/ProductCard'
import NotFound from './NotFound'
import Reviews from '../components/Reviews'
import { AVAILABILITY, CONDITION, canBuy, isQuoteOnly, whatsappLink, productMessage } from '../lib/utils'

export default function ProductPage() {
  const { slug } = useParams()
  const { settings: s, addToCart, wishlist, toggleWish } = useStore()
  const q = useQuery<any>(() => supabase.from('products').select('*, brand:brands(name,slug), category:categories!products_category_id_fkey(name,slug), product_images(*), product_specifications(*)').eq('slug', slug!).eq('status', 'published').maybeSingle(), [slug])
  const p = q.data?.slug === slug ? q.data : null
  const related = useQuery<any[]>(() => p?.category_id ? supabase.from('products').select('*, brand:brands(name,slug)').eq('status', 'published').eq('category_id', p.category_id).neq('id', p.id).limit(4) : Promise.resolve({ data: [], error: null }), [p?.id])
  const [active, setActive] = useState('')
  const [zoom, setZoom] = useState(false)
  const [big, setBig] = useState(false)
  const [qty, setQty] = useState(1)
  useEffect(() => { setActive(''); setQty(1) }, [slug])

  const url = `${location.origin}/product/${slug}`
  useSeo(p?.name ?? 'Product', p?.short_description, p ? {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.sku ?? undefined, image: p.main_image_url ?? undefined,
    description: p.short_description ?? undefined, brand: p.brand ? { '@type': 'Brand', name: p.brand.name } : undefined,
    offers: isQuoteOnly(p) ? undefined : { '@type': 'Offer', price: p.effective_price, priceCurrency: p.currency, url,
      availability: `https://schema.org/${p.availability === 'out_of_stock' ? 'OutOfStock' : p.availability === 'preorder' ? 'PreOrder' : p.availability === 'limited' ? 'LimitedAvailability' : 'InStock'}` },
  } : undefined)

  if (q.error) return <div className="wrap py-10"><Failed error={q.error} retry={q.reload} /></div>
  if (q.loading || (q.data && !p)) return <div className="wrap py-10"><Skeleton n={2} className="h-80" /></div>
  if (!p) return <NotFound />

  const images: string[] = [...new Set([p.main_image_url, ...p.product_images.sort((a: any, b: any) => a.position - b.position).map((i: any) => i.url)].filter(Boolean) as string[])]
  const img = active || images[0]
  const specs = [['Model', p.model], ['Horsepower', p.horsepower && `${p.horsepower} HP`], ['Model year', p.model_year], ...p.product_specifications.sort((a: any, b: any) => a.position - b.position).map((x: any) => [x.label, x.value])].filter((x) => x[1])
  const wa = whatsappLink(s, productMessage(s, p.name, url))
  const quote = isQuoteOnly(p) || p.availability === 'out_of_stock'
  const ask = <Link to={`/messages?product=${p.slug}`} className={quote ? 'btn-primary' : 'btn-line'}><MessageSquare size={18} />{quote ? 'Request a quote' : 'Message seller'}</Link>

  return (
    <div className="wrap py-6">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-slate-500"><Link to="/shop">Shop</Link>{p.category && <> / <Link to={`/category/${p.category.slug}`}>{p.category.name}</Link></>}</nav>
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="min-w-0">
          <button className="relative block aspect-square w-full overflow-hidden rounded-lg bg-mist" disabled={!img} onClick={() => { setZoom(true); setBig(false) }} aria-label="Zoom picture">
            {img ? <img src={img} alt={p.name} className="h-full w-full object-contain" /> : <span className="grid h-full place-items-center text-slate-300"><Anchor size={72} /></span>}
            {img && <ZoomIn className="absolute bottom-3 right-3 rounded-full bg-white p-1" size={32} />}
          </button>
          {images.length > 1 && <div className="mt-2 flex gap-2 overflow-x-auto pb-1">{images.map((u, i) => <button key={u} onClick={() => setActive(u)} aria-label={`Picture ${i + 1}`} aria-pressed={u === img} className={`size-20 shrink-0 overflow-hidden rounded-md border-2 ${u === img ? 'border-ocean' : 'border-transparent'}`}><img src={u} alt="" loading="lazy" className="h-full w-full object-cover" /></button>)}</div>}
        </div>
        <div className="min-w-0">
          {p.brand && <Link to={`/brand/${p.brand.slug}`} className="text-sm font-semibold text-ocean">{p.brand.name}</Link>}
          <h1 className="h2 mt-1">{p.name}</h1>
          {p.sku && <p className="text-xs text-slate-500">SKU: {p.sku}</p>}
          <div className="my-3"><Price p={p} large /></div>
          <p className="text-sm font-medium">{AVAILABILITY[p.availability as keyof typeof AVAILABILITY]} · {CONDITION[p.condition as keyof typeof CONDITION]}</p>
          <p className="mt-3 text-slate-700">{p.short_description}</p>
          <div className="mt-5 grid gap-2">
            {quote && ask}
            {canBuy(p) && (
              <div className="flex gap-2">
                <input type="number" min={1} max={99} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} aria-label="Quantity" className="input !w-20" />
                <button className="btn-primary flex-1" onClick={() => addToCart(p.id, qty)}><ShoppingCart size={18} />Add to cart</button>
              </div>
            )}
            {!quote && ask}
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn bg-[#128c4b] text-white"><MessageCircle size={18} />WhatsApp enquiry</a>}
            <button className="btn-line" onClick={() => toggleWish(p.id)} aria-pressed={wishlist.includes(p.id)}><Heart size={18} className={wishlist.includes(p.id) ? 'fill-red-600 text-red-600' : ''} />{wishlist.includes(p.id) ? 'Saved' : 'Add to wishlist'}</button>
          </div>
        </div>
      </div>
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section><h2 className="text-xl font-bold">Description</h2><p className="mt-2 whitespace-pre-line text-slate-700">{p.description || 'Contact us for details.'}</p></section>
        {specs.length > 0 && <section><h2 className="text-xl font-bold">Specifications</h2><dl className="mt-2 divide-y rounded-lg border">{specs.map(([k, v], i) => <div key={i} className="grid grid-cols-2 gap-2 px-3 py-2 text-sm"><dt className="text-slate-500">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}</dl></section>}
        {[['Warranty', p.warranty_info || s.warranty_policy, '/warranty'], ['Shipping', p.shipping_info || s.shipping_info, '/shipping']].map(([t, body, to]) => (
          <section key={t}><h2 className="text-xl font-bold">{t}</h2><p className="mt-2 line-clamp-6 whitespace-pre-line text-slate-700">{body || 'Please ask us before ordering.'}</p><Link to={to!} className="text-sm text-ocean underline">{t} policy</Link></section>
        ))}
      </div>
      <Reviews productId={p.id} />
      {!!related.data?.length && <section className="mt-10"><h2 className="mb-4 text-xl font-bold">Related products</h2><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{related.data.map((r) => <ProductCard key={r.id} p={r} />)}</div></section>}
      {zoom && img && (
        <Modal title="Tap picture to zoom" onClose={() => setZoom(false)}>
          <div className="max-h-[70dvh] overflow-auto"><img src={img} alt={p.name} onClick={() => setBig(!big)} className={big ? 'w-[250%] max-w-none cursor-zoom-out' : 'w-full cursor-zoom-in'} /></div>
        </Modal>
      )}
    </div>
  )
}

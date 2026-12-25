import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, useSeo, Skeleton, Failed } from '../components/ui'
import ProductCard from '../components/ProductCard'
import { safeUrl, date, whatsappLink } from '../lib/utils'

const CARD = '*, brand:brands(name,slug)'
const Head = ({ title, to }: { title: string; to?: string }) => (
  <div className="mb-6 flex items-end justify-between gap-3"><h2 className="h2">{title}</h2>{to && <Link to={to} className="shrink-0 text-sm font-semibold text-ocean">View all</Link>}</div>
)

function Products({ title, column, to }: { title: string; column: 'is_featured' | 'is_new_arrival' | 'on_sale'; to: string }) {
  const { data } = useQuery<any[]>(() => supabase.from('products').select(CARD).eq('status', 'published').eq(column, true).order('created_at', { ascending: false }).limit(8))
  if (data && !data.length) return null
  return <section className="wrap py-10"><Head title={title} to={to} />{data ? <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{data.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <Skeleton />}</section>
}

function BrandRows() {
  const brands = useQuery<any[]>(() => supabase.from('brands').select('*').eq('published', true).eq('home_row', true).order('position'))
  return <>{brands.data?.map((b) => <BrandRow key={b.id} brand={b} />)}</>
}
function BrandRow({ brand }: { brand: any }) {
  const { data } = useQuery<any[]>(() => supabase.from('products').select(CARD).eq('status', 'published').eq('brand_id', brand.id).order('created_at', { ascending: false }).limit(4), [brand.id])
  if (!data?.length) return null
  return <section className="wrap py-10"><Head title={brand.name} to={`/brand/${brand.slug}`} /><div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{data.map((p) => <ProductCard key={p.id} p={p} />)}</div></section>
}

function Section({ s }: { s: any }) {
  const { settings } = useStore()
  const list = useQuery<any[]>(() => {
    if (s.kind === 'categories') return supabase.from('categories').select('*').eq('published', true).eq('featured', true).order('position')
    if (s.kind === 'brands') return supabase.from('brands').select('*').eq('published', true).order('position')
    if (s.kind === 'services') return supabase.from('services').select('*').eq('published', true).order('position').limit(6)
    if (s.kind === 'reviews') return supabase.from('reviews').select('*').eq('status', 'approved').eq('featured', true).limit(6)
    if (s.kind === 'posts') return supabase.from('posts').select('*').eq('published', true).eq('featured', true).order('published_at', { ascending: false }).limit(3)
    return Promise.resolve({ data: [], error: null })
  }, [s.kind])
  const items = list.data ?? []
  const title = s.title || ''

  if (s.kind === 'brand_rows') return <BrandRows />
  if (s.kind === 'featured') return <Products title={title} column="is_featured" to="/featured" />
  if (s.kind === 'new_arrivals') return <Products title={title} column="is_new_arrival" to="/new-arrivals" />
  if (s.kind === 'offers') return <Products title={title} column="on_sale" to="/offers" />
  if (s.kind === 'categories' && items.length) return (
    <section className="wrap py-10"><Head title={title} to="/categories" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {items.map((c) => (
          <Link key={c.id} to={`/category/${c.slug}`} className="group relative flex aspect-[4/3] items-end overflow-hidden rounded-lg bg-marine">
            {c.image_url && <img src={c.image_url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
            <span className="relative w-full bg-gradient-to-t from-navy/90 p-3 pt-8 text-sm font-semibold text-white">{c.name}</span>
          </Link>
        ))}
      </div>
    </section>
  )
  if (s.kind === 'brands' && items.length) return (
    <section className="bg-mist py-10"><div className="wrap"><Head title={title} to="/brands" />
      <div className="grid grid-cols-3 gap-3 lg:grid-cols-6">
        {items.map((b) => <Link key={b.id} to={`/brand/${b.slug}`} className="card grid h-20 place-items-center p-2 text-center text-sm font-semibold">{b.logo_url ? <img src={b.logo_url} alt={b.name} loading="lazy" className="max-h-14 object-contain" /> : b.name}</Link>)}
      </div></div>
    </section>
  )
  if ((s.kind === 'services' || s.kind === 'posts') && items.length) return (
    <section className="wrap py-10"><Head title={title} to={s.kind === 'services' ? '/services' : '/news'} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((x) => (
          <article key={x.id} className="card overflow-hidden">
            {(x.image_url || x.images?.[0]) && <img src={x.image_url || x.images[0]} alt={x.title} loading="lazy" className="aspect-video w-full object-cover" />}
            <div className="p-4">{x.published_at && <p className="text-xs text-slate-500">{date(x.published_at)}</p>}<h3 className="font-bold">{x.title}</h3><p className="mt-1 line-clamp-3 text-sm text-slate-600">{x.description}</p></div>
          </article>
        ))}
      </div>
    </section>
  )
  if (s.kind === 'reviews' && items.length) return (
    <section className="bg-mist py-10"><div className="wrap"><Head title={title} />
      <div className="grid gap-4 lg:grid-cols-3">{items.map((r) => (
        <figure key={r.id} className="card p-4"><p className="text-amber-600" aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}</p><blockquote className="mt-2 text-sm">{r.body}</blockquote><figcaption className="mt-3 text-sm font-semibold">{r.customer_name}</figcaption></figure>
      ))}</div></div>
    </section>
  )
  if (s.kind === 'about' || s.kind === 'support' || s.kind === 'banner') {
    const wa = whatsappLink(settings, `Hello ${settings.company_name}, I need help choosing equipment.`)
    const url = safeUrl(s.link_url) || (s.kind === 'about' ? '/about' : s.kind === 'support' ? '/messages' : '')
    return (
      <section className={s.kind === 'about' ? 'py-12' : 'bg-navy py-12 text-white'}>
        <div className={`wrap ${s.image_url ? 'grid items-center gap-8 lg:grid-cols-2' : ''}`}>
          {s.image_url && <img src={s.image_url} alt="" loading="lazy" className="w-full rounded-lg object-cover" />}
          <div className="max-w-2xl">
            <h2 className="h2">{title}</h2>
            <p className="mt-3 whitespace-pre-line opacity-90">{s.body}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              {url && <a href={url} className="btn-primary">{s.link_label || (s.kind === 'about' ? 'About us' : 'Message us')}</a>}
              {s.kind === 'support' && wa && <a href={wa} target="_blank" rel="noreferrer" className="btn bg-[#128c4b] text-white">WhatsApp us</a>}
            </div>
          </div>
        </div>
      </section>
    )
  }
  return null
}

export default function Home() {
  const { settings: s } = useStore()
  useSeo('', s.hero_text)
  const sections = useQuery<any[]>(() => supabase.from('homepage_sections').select('*').eq('published', true).order('position'))
  return (
    <>
      <section className="relative isolate flex min-h-[70svh] items-end bg-navy text-white">
        <img src={s.hero_image_url || '/hero.svg'} alt="" fetchPriority="high" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-navy/90 via-navy/50 to-transparent" />
        <div className="wrap py-12 sm:py-20">
          <h1 className="max-w-3xl text-4xl font-extrabold leading-tight sm:text-6xl">{s.hero_title || 'Marine Equipment. Built for the Open Water.'}</h1>
          <p className="mt-4 max-w-xl text-base text-slate-200 sm:text-lg">{s.hero_text}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link to={safeUrl(s.hero_btn1_url) || '/shop'} className="btn-primary">{s.hero_btn1_label || 'Shop Marine Equipment'}</Link>
            <Link to={safeUrl(s.hero_btn2_url) || '/contact'} className="btn border border-white/60 text-white">{s.hero_btn2_label || 'Contact Our Team'}</Link>
          </div>
        </div>
      </section>
      {sections.error && <div className="wrap py-8"><Failed error={sections.error} retry={sections.reload} /></div>}
      {sections.loading && !sections.data && <div className="wrap py-10"><Skeleton /></div>}
      {sections.data?.map((x) => <Section key={x.id} s={x} />)}
    </>
  )
}

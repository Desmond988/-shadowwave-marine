import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { SlidersHorizontal } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, useSeo, Skeleton, Empty, Failed, Field } from '../components/ui'
import ProductCard from '../components/ProductCard'
import { AVAILABILITY, CONDITION } from '../lib/utils'

const PAGE = 12
const SORTS: Record<string, [string, boolean, string]> = {
  newest: ['created_at', false, 'Newest'], price_asc: ['effective_price', true, 'Price: low to high'],
  price_desc: ['effective_price', false, 'Price: high to low'], name: ['name', true, 'Name A to Z'],
  popular: ['popularity', false, 'Most popular'], rating: ['rating_avg', false, 'Highest rated'],
}

export default function Shop({ mode }: { mode?: 'category' | 'brand' | 'search' | 'new' | 'featured' | 'offers' }) {
  const { slug } = useParams()
  const [params, setParams] = useSearchParams()
  const { compare, toggleCompare } = useStore()
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [q, setQ] = useState(params.get('q') ?? '')
  const g = (k: string) => params.get(k) ?? ''
  const set = (k: string, v: string) => setParams((p) => { if (v) p.set(k, v); else p.delete(k); return p }, { replace: true })
  useEffect(() => setLimit(PAGE), [params.toString(), slug, mode])
  useEffect(() => setQ(params.get('q') ?? ''), [params.get('q')])
  useEffect(() => { const t = setTimeout(() => q.trim() !== g('q') && set('q', q.trim()), 350); return () => clearTimeout(t) }, [q])

  const cats = useQuery<any[]>(() => supabase.from('categories').select('id,name,slug,parent_id').eq('published', true).order('position'))
  const brands = useQuery<any[]>(() => supabase.from('brands').select('id,name,slug').eq('published', true).order('name'))
  const catSlug = mode === 'category' ? slug : g('category')
  const brandSlug = mode === 'brand' ? slug : g('brand')
  const cat = cats.data?.find((c) => c.slug === catSlug)
  const brand = brands.data?.find((b) => b.slug === brandSlug)
  const title = mode === 'new' ? 'New arrivals' : mode === 'featured' ? 'Featured products' : mode === 'offers' ? 'Special offers'
    : mode === 'search' ? 'Search results' : mode === 'category' ? cat?.name ?? 'Category' : mode === 'brand' ? brand?.name ?? 'Brand' : 'Shop'
  useSeo(title, `${title} from our marine equipment catalogue.`)

  const result = useQuery<any[]>(() => {
    if (!cats.data || !brands.data) return new Promise(() => {})
    if ((catSlug && !cat) || (brandSlug && !brand)) return Promise.resolve({ data: [], error: null, count: 0 })
    let query = supabase.from('products').select('*, brand:brands(name,slug)', { count: 'exact' }).eq('status', 'published')
    if (cat) query = query.or(`category_id.eq.${cat.id},subcategory_id.eq.${cat.id}`)
    if (brand) query = query.eq('brand_id', brand.id)
    if (mode === 'new') query = query.eq('is_new_arrival', true)
    if (mode === 'featured') query = query.eq('is_featured', true)
    if (mode === 'offers') query = query.eq('on_sale', true)
    for (const word of g('q').replace(/[%_,()."\\]/g, ' ').split(/\s+/).filter(Boolean))
      query = query.or(`name.ilike.%${word}%,model.ilike.%${word}%,sku.ilike.%${word}%,short_description.ilike.%${word}%`)
    if (g('condition')) query = query.eq('condition', g('condition'))
    if (g('availability')) query = query.eq('availability', g('availability'))
    const num = (k: string, col: string, op: 'gte' | 'lte') => { if (g(k) && !isNaN(+g(k))) query = query[op](col, +g(k)) }
    num('min', 'effective_price', 'gte'); num('max', 'effective_price', 'lte')
    num('hpmin', 'horsepower', 'gte'); num('hpmax', 'horsepower', 'lte')
    num('year', 'model_year', 'gte')
    const [col, asc] = SORTS[g('sort')] ?? SORTS.newest
    return query.order(col, { ascending: asc, nullsFirst: false }).range(0, limit - 1)
  }, [params.toString(), slug, mode, limit, cats.data, brands.data])

  const select = (k: string, label: string, options: [string, string][]) => (
    <Field label={label}><select className="input" value={g(k)} onChange={(e) => set(k, e.target.value)}><option value="">Any</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
  )
  const number = (k: string, label: string) => (
    <Field label={label}><input className="input" type="number" inputMode="numeric" min="0" defaultValue={g(k)} key={g(k)} onBlur={(e) => set(k, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && set(k, e.currentTarget.value)} /></Field>
  )
  const comparable = result.data?.filter((p) => compare.includes(p.id)) ?? []

  return (
    <div className="wrap py-6">
      <h1 className="h2">{title}</h1>
      <div className="mt-4 flex gap-2">
        <input type="search" className="input" placeholder="Search name, model or SKU" aria-label="Search this list" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn-line lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open}><SlidersHorizontal size={18} />Filters</button>
      </div>
      <div className="mt-4 gap-6 lg:grid lg:grid-cols-[15rem_1fr]">
        <aside aria-label="Filters" className={`${open ? 'mb-4 grid' : 'hidden'} grid-cols-2 content-start gap-3 lg:grid lg:grid-cols-1`}>
          {mode !== 'category' && select('category', 'Category', (cats.data ?? []).map((c) => [c.slug, c.name]))}
          {mode !== 'brand' && select('brand', 'Brand', (brands.data ?? []).map((b) => [b.slug, b.name]))}
          {select('condition', 'Condition', Object.entries(CONDITION))}
          {select('availability', 'Availability', Object.entries(AVAILABILITY))}
          {number('min', 'Min price')}{number('max', 'Max price')}
          {number('hpmin', 'Min horsepower')}{number('hpmax', 'Max horsepower')}
          {number('year', 'Model year from')}
          <button className="btn-line self-end" onClick={() => { setQ(''); setParams({}, { replace: true }) }}>Clear filters</button>
        </aside>
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm text-slate-600" aria-live="polite">{result.loading ? 'Loading…' : `${result.count} product${result.count === 1 ? '' : 's'}`}</p>
            <select className="input !w-auto" aria-label="Sort by" value={g('sort') || 'newest'} onChange={(e) => set('sort', e.target.value)}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v[2]}</option>)}</select>
          </div>
          {compare.length > 1 && <Link to="/compare" className="btn-dark mb-3 w-full">Compare {compare.length} products</Link>}
          {result.error ? <Failed error={result.error} retry={result.reload} />
            : !result.data ? <Skeleton n={8} />
            : !result.data.length ? <Empty title="No products found">Try fewer filters, or <Link className="underline" to="/contact">ask us</Link> to source it.</Empty>
            : <>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
                {result.data.map((p) => <ProductCard key={p.id} p={p} comparing={compare.includes(p.id)}
                  onCompare={!comparable.length || comparable[0].category_id === p.category_id || compare.includes(p.id) ? () => toggleCompare(p.id) : undefined} />)}
              </div>
              {result.data.length < result.count && <button className="btn-line mx-auto mt-6 flex" disabled={result.loading} onClick={() => setLimit(limit + PAGE)}>Load more</button>}
            </>}
        </div>
      </div>
    </div>
  )
}

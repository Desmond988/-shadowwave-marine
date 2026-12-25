import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Plus, Trash2, ArrowLeft, Star } from 'lucide-react'
import { supabase, compress, upload, removeMedia } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, Skeleton, Empty, Failed, Field } from '../components/ui'
import { slugify, money, AVAILABILITY, CONDITION } from '../lib/utils'

export function ProductList() {
  const [params] = useSearchParams()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState(params.get('status') ?? '')
  const [limit, setLimit] = useState(30)
  const list = useQuery<any[]>(() => {
    let query = supabase.from('products').select('*', { count: 'exact' }).order('updated_at', { ascending: false }).range(0, limit - 1)
    if (q) query = query.ilike('name', `%${q.replace(/[%_]/g, '')}%`)
    query = status ? query.eq('status', status) : query.neq('status', 'archived')
    return query
  }, [q, status, limit])
  return (
    <div className="mx-auto max-w-3xl p-4">
      <div className="mb-3 flex justify-between gap-2"><h1 className="text-xl font-bold">Products</h1><Link to="/admin/products/new" className="btn-primary"><Plus size={18} />Add Product</Link></div>
      <div className="mb-3 flex gap-2">
        <input type="search" className="input" placeholder="Search products" aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input !w-36" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Current</option><option value="published">Published</option><option value="draft">Drafts</option><option value="archived">Archived</option></select>
      </div>
      {list.error ? <Failed error={list.error} retry={list.reload} /> : !list.data ? <Skeleton /> : !list.data.length ? <Empty title="No products" /> : (
        <ul className="space-y-2">{list.data.map((p) => (
          <li key={p.id}><Link to={`/admin/products/${p.id}`} className="card flex items-center gap-3 p-2">
            {p.main_image_url ? <img src={p.main_image_url} alt="" loading="lazy" className="size-16 rounded object-cover" /> : <span className="size-16 shrink-0 rounded bg-mist" />}
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="block text-sm">{money(p.effective_price, p.currency)}</span><span className="block text-xs text-slate-500">{p.status} · {AVAILABILITY[p.availability as keyof typeof AVAILABILITY]} · stock {p.stock_quantity}</span></span>
          </Link></li>
        ))}</ul>
      )}
      {list.data && list.data.length < list.count && <button className="btn-line mt-3 w-full" onClick={() => setLimit(limit + 30)}>Load more</button>}
    </div>
  )
}

const BLANK = { name: '', sku: '', brand_id: '', category_id: '', subcategory_id: '', model: '', short_description: '', description: '', regular_price: '', sale_price: '', currency: 'USD', stock_quantity: 0, availability: 'enquiry', condition: 'new', horsepower: '', model_year: '', warranty_info: '', shipping_info: '', is_featured: false, is_new_arrival: true }

export function ProductEditor() {
  const { id } = useParams()
  const isNew = id === 'new'
  const q = useQuery<any>(() => isNew ? Promise.resolve({ data: {}, error: null }) : supabase.from('products').select('*, product_images(*), product_specifications(*)').eq('id', id!).single(), [id])
  if (q.error) return <div className="p-4"><Failed error={q.error} retry={q.reload} /></div>
  if (q.loading || !q.data || (!isNew && q.data.id !== id)) return <div className="p-4"><Skeleton /></div>
  return <Form key={id} row={q.data} />
}

function Form({ row }: { row: any }) {
  const { toast, settings } = useStore()
  const go = useNavigate()
  const [v, setV] = useState<any>(() => Object.fromEntries(Object.entries(BLANK).map(([k, d]) => [k, row[k] ?? (k === 'currency' ? settings.currency || d : d)])))
  const [images, setImages] = useState<string[]>(() => {
    const extra = [...(row.product_images ?? [])].sort((a, b) => a.position - b.position).map((i) => i.url as string)
    return [...new Set([row.main_image_url, ...extra].filter(Boolean) as string[])]
  })
  const [specs, setSpecs] = useState<{ label: string; value: string }[]>(() => [...(row.product_specifications ?? [])].sort((a, b) => a.position - b.position).map(({ label, value }) => ({ label, value })))
  const [progress, setProgress] = useState('')
  const [busy, setBusy] = useState(false)
  const cats = useQuery<any[]>(() => supabase.from('categories').select('*').order('position'))
  const brands = useQuery<any[]>(() => supabase.from('brands').select('id,name').order('name'))
  const category = cats.data?.find((c) => c.id === v.category_id)
  const suggested: string[] = category?.spec_fields?.filter((f: string) => !specs.some((s) => s.label === f)) ?? []
  const set = (k: string, value: unknown) => setV((x: any) => ({ ...x, [k]: value }))

  const addPictures = async (files: FileList | null) => {
    const picked = [...(files ?? [])]
    for (const [i, file] of picked.entries()) {
      try {
        const { publicUrl } = await upload('media', 'products', await compress(file), (p) => setProgress(`Picture ${i + 1} of ${picked.length}: ${p}%`))
        setImages((x) => [...x, publicUrl])
      } catch (e) { toast(`${file.name}: ${(e as Error).message}`, true) }
    }
    setProgress('')
  }

  const save = async (status: string) => {
    if (!v.name.trim()) return toast('Please enter the product name', true)
    const num = (x: unknown) => (x === '' || x == null ? null : Number(x))
    const nul = (x: string) => x?.trim?.() || null
    const data: any = { ...v, name: v.name.trim(), status, main_image_url: images[0] ?? null,
      regular_price: num(v.regular_price), sale_price: num(v.sale_price), horsepower: num(v.horsepower), model_year: num(v.model_year), stock_quantity: Number(v.stock_quantity) || 0,
      currency: v.currency.toUpperCase() }
    for (const k of ['sku', 'brand_id', 'category_id', 'subcategory_id', 'model', 'short_description', 'description', 'warranty_info', 'shipping_info']) data[k] = nul(data[k])
    if (!cats.data?.some((c) => c.id === data.subcategory_id && c.parent_id === data.category_id)) data.subcategory_id = null
    if (data.sale_price != null && !(data.regular_price > data.sale_price)) return toast('The discount price must be lower than the regular price', true)
    if (!row.id) data.slug = `${slugify(data.name) || 'product'}-${crypto.randomUUID().slice(0, 4)}`
    setBusy(true)
    const saved = row.id ? await supabase.from('products').update(data).eq('id', row.id).select('id').single() : await supabase.from('products').insert(data).select('id').single()
    if (saved.error) { setBusy(false); return toast(saved.error.code === '23505' ? 'That SKU is already used by another product.' : 'Could not save. Please check the details.', true) }
    const pid = saved.data.id
    const clearImg = await supabase.from('product_images').delete().eq('product_id', pid)
    const clearSpec = await supabase.from('product_specifications').delete().eq('product_id', pid)
    const clean = specs.filter((s) => s.label.trim() && s.value.trim())
    const addImg = images.length ? await supabase.from('product_images').insert(images.map((url, position) => ({ product_id: pid, url, position }))) : { error: null }
    const addSpec = clean.length ? await supabase.from('product_specifications').insert(clean.map((s, position) => ({ product_id: pid, ...s, position }))) : { error: null }
    setBusy(false)
    if (clearImg.error || clearSpec.error || addImg.error || addSpec.error) return toast('Product saved, but some pictures or specifications were not. Please save again.', true)
    ;(row.product_images ?? []).map((i: any) => i.url).filter((u: string) => !images.includes(u)).forEach(removeMedia)
    toast(status === 'published' ? 'Product published' : status === 'archived' ? 'Product archived' : 'Draft saved')
    go('/admin/products')
  }

  const destroy = async () => {
    if (!confirm('Delete this product permanently? To hide it but keep it, use Archive instead.')) return
    const { error } = await supabase.from('products').delete().eq('id', row.id)
    if (error) return toast('Could not delete', true)
    images.forEach(removeMedia); toast('Product deleted'); go('/admin/products')
  }

  const input = (k: string, label: string, type = 'text', hint?: string) => <Field label={label} hint={hint}><input className="input" type={type} inputMode={type === 'number' ? 'decimal' : undefined} min={type === 'number' ? 0 : undefined} step="any" value={v[k]} onChange={(e) => set(k, e.target.value)} /></Field>
  const area = (k: string, label: string, rows = 3) => <Field label={label}><textarea className="input" rows={rows} value={v[k]} onChange={(e) => set(k, e.target.value)} /></Field>
  const select = (k: string, label: string, options: [string, string][], none?: string) => <Field label={label}><select className="input" value={v[k]} onChange={(e) => set(k, e.target.value)}>{none && <option value="">{none}</option>}{options.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></Field>

  return (
    <form className="mx-auto grid max-w-2xl gap-3 p-4" onSubmit={(e: FormEvent) => { e.preventDefault(); save('published') }}>
      <div className="flex items-center gap-2"><Link to="/admin/products" aria-label="Back to products" className="btn"><ArrowLeft /></Link><h1 className="text-xl font-bold">{row.id ? 'Edit Product' : 'Add Product'}</h1></div>
      <fieldset className="card p-3"><legend className="label px-1">Upload Pictures</legend>
        <div className="grid grid-cols-3 gap-2">{images.map((u, i) => (
          <div key={u}><img src={u} alt={`Picture ${i + 1}`} className="aspect-square w-full rounded-md object-cover" />
            <div className="flex justify-between">
              <button type="button" className="grid size-10 place-items-center" aria-label="Make main picture" aria-pressed={i === 0} onClick={() => setImages([u, ...images.filter((x) => x !== u)])}><Star size={18} className={i === 0 ? 'fill-amber-500 text-amber-500' : ''} /></button>
              <button type="button" className="grid size-10 place-items-center text-red-700" aria-label="Remove picture" onClick={() => confirm('Remove this picture?') && setImages(images.filter((x) => x !== u))}><Trash2 size={18} /></button>
            </div>
          </div>
        ))}</div>
        <label className="btn-line mt-2 w-full">{progress || 'Choose pictures from your phone'}<input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!!progress} onChange={(e) => { addPictures(e.target.files); e.target.value = '' }} /></label>
        <p className="mt-1 text-xs text-slate-500">The star marks the main picture.</p>
      </fieldset>
      {input('name', 'Product name')}
      <div className="grid grid-cols-2 gap-3">
        {select('brand_id', 'Brand', (brands.data ?? []).map((b) => [b.id, b.name]), 'None')}
        {select('category_id', 'Category', (cats.data ?? []).filter((c) => !c.parent_id).map((c) => [c.id, c.name]), 'None')}
        {select('subcategory_id', 'Subcategory', (cats.data ?? []).filter((c) => c.parent_id && c.parent_id === v.category_id).map((c) => [c.id, c.name]), 'None')}
        {input('model', 'Model')}{input('sku', 'SKU / stock code')}{select('condition', 'Condition', Object.entries(CONDITION))}
        {input('regular_price', 'Price', 'number', 'Leave empty to ask for a quote')}{input('sale_price', 'Discount price', 'number')}
        {input('currency', 'Currency code')}{input('stock_quantity', 'Stock quantity', 'number')}
        {select('availability', 'Availability', Object.entries(AVAILABILITY))}{input('horsepower', 'Horsepower', 'number')}{input('model_year', 'Model year', 'number')}
      </div>
      {area('short_description', 'Short description', 2)}
      {area('description', 'Full description', 6)}
      <fieldset className="card grid gap-2 p-3"><legend className="label px-1">Specifications</legend>
        {specs.map((s, i) => (
          <div key={i} className="flex gap-2">
            <input className="input" aria-label="Specification name" placeholder="Name" value={s.label} onChange={(e) => setSpecs(specs.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
            <input className="input" aria-label="Specification value" placeholder="Value" value={s.value} onChange={(e) => setSpecs(specs.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} />
            <button type="button" className="btn text-red-700" aria-label="Remove specification" onClick={() => setSpecs(specs.filter((_, j) => j !== i))}><Trash2 size={18} /></button>
          </div>
        ))}
        {suggested.length > 0 && <div className="flex flex-wrap gap-2">{suggested.map((f) => <button type="button" key={f} className="btn bg-mist" onClick={() => setSpecs([...specs, { label: f, value: '' }])}>+ {f}</button>)}</div>}
        <button type="button" className="btn-line" onClick={() => setSpecs([...specs, { label: '', value: '' }])}>Add specification</button>
      </fieldset>
      {area('warranty_info', 'Warranty information')}
      {area('shipping_info', 'Shipping information')}
      {[['is_featured', 'Featured product'], ['is_new_arrival', 'New arrival']].map(([k, l]) => <label key={k} className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="size-5" checked={v[k]} onChange={(e) => set(k, e.target.checked)} />{l}</label>)}
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-primary col-span-2" disabled={busy || !!progress}>{busy ? 'Saving…' : 'Publish'}</button>
        <button type="button" className="btn-line" disabled={busy || !!progress} onClick={() => save('draft')}>{row.status === 'published' ? 'Unpublish' : 'Save draft'}</button>
        {row.id && <>
          <button type="button" className="btn-line" disabled={busy} onClick={() => confirm('Archive this product? It will be hidden from the website.') && save('archived')}>Archive</button>
          <button type="button" className="btn-danger col-span-2" disabled={busy} onClick={destroy}>Delete permanently</button>
        </>}
      </div>
    </form>
  )
}

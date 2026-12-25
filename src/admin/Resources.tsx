// One list-and-edit screen drives categories, brands, posts, services, announcements, homepage sections and reviews.
import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { supabase, removeMedia } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, Skeleton, Empty, Failed, Field, Modal, ImageInput } from '../components/ui'
import { slugify } from '../lib/utils'

type F = { key: string; label: string; type?: 'textarea' | 'number' | 'bool' | 'image' | 'images' | 'datetime' | 'list' | 'select' | 'product' | 'category'; required?: boolean; options?: [string, string][]; def?: unknown }
interface Resource { table: string; title: string; one: string; name: string; order: [string, boolean]; fields: F[]; slug?: boolean; noCreate?: boolean }

const published: F = { key: 'published', label: 'Show on website', type: 'bool', def: true }
const position: F = { key: 'position', label: 'Display order (lowest first)', type: 'number', def: 0 }

export const RESOURCES: Record<string, Resource> = {
  categories: { table: 'categories', title: 'Categories', one: 'category', name: 'name', order: ['position', true], slug: true, fields: [
    { key: 'name', label: 'Name', required: true }, { key: 'parent_id', label: 'Inside category (makes a subcategory)', type: 'category' }, { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'image_url', label: 'Category picture', type: 'image' }, { key: 'spec_fields', label: 'Specification names for this category (one per line)', type: 'list' },
    { key: 'featured', label: 'Show on homepage', type: 'bool', def: true }, position, published] },
  brands: { table: 'brands', title: 'Brands', one: 'brand', name: 'name', order: ['position', true], slug: true, fields: [
    { key: 'name', label: 'Name', required: true }, { key: 'logo_url', label: 'Logo', type: 'image' }, { key: 'description', label: 'Description', type: 'textarea' }, { key: 'home_row', label: 'Show a row of this brand’s products on the homepage', type: 'bool', def: false }, position, published] },
  posts: { table: 'posts', title: 'Posts and news', one: 'post', name: 'title', order: ['published_at', false], fields: [
    { key: 'title', label: 'Title', required: true }, { key: 'description', label: 'Description', type: 'textarea' }, { key: 'images', label: 'Pictures', type: 'images' },
    { key: 'product_id', label: 'Linked product', type: 'product' }, { key: 'published_at', label: 'Publication date', type: 'datetime' },
    { key: 'featured', label: 'Show on homepage', type: 'bool', def: false }, { ...published, label: 'Published (off = draft)', def: false }] },
  services: { table: 'services', title: 'Marine services', one: 'service', name: 'title', order: ['position', true], fields: [
    { key: 'title', label: 'Title', required: true }, { key: 'description', label: 'Description', type: 'textarea' }, { key: 'image_url', label: 'Picture', type: 'image' }, position, published] },
  announcements: { table: 'announcements', title: 'Announcements', one: 'announcement', name: 'message', order: ['position', true], fields: [
    { key: 'message', label: 'Message', required: true }, { key: 'link_url', label: 'Link (optional, e.g. /offers)' }, position, published] },
  homepage: { table: 'homepage_sections', title: 'Homepage content', one: 'section or banner', name: 'title', order: ['position', true], fields: [
    { key: 'kind', label: 'Section type', type: 'select', required: true, def: 'banner', options: [['banner', 'Promotional banner'], ['categories', 'Categories'], ['featured', 'Featured products'], ['brands', 'Brands'], ['brand_rows', 'Product rows by brand'], ['new_arrivals', 'New arrivals'], ['offers', 'Special offers'], ['services', 'Services'], ['posts', 'News'], ['about', 'Business introduction'], ['reviews', 'Reviews'], ['support', 'Customer support']] },
    { key: 'title', label: 'Heading', required: true }, { key: 'body', label: 'Text (banner, introduction, support)', type: 'textarea' }, { key: 'image_url', label: 'Picture', type: 'image' },
    { key: 'link_label', label: 'Button label' }, { key: 'link_url', label: 'Button link' }, position, published] },
  reviews: { table: 'reviews', title: 'Reviews', one: 'review', name: 'customer_name', order: ['created_at', false], noCreate: true, fields: [
    { key: 'status', label: 'Decision', type: 'select', required: true, options: [['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected']] },
    { key: 'featured', label: 'Feature on homepage', type: 'bool' }] },
}

function Pictures({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div><span className="label">Pictures</span>
      <div className="mb-2 grid grid-cols-3 gap-2">{value.map((u) => <div key={u}><img src={u} alt="" className="aspect-square w-full rounded-md object-cover" /><button type="button" className="min-h-9 text-xs text-red-700" onClick={() => onChange(value.filter((x) => x !== u))}>Remove</button></div>)}</div>
      <ImageInput label="Add a picture" folder="posts" onChange={(u) => u && onChange([...value, u])} />
    </div>
  )
}

const toLocal = (iso: string) => new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)

function Editor({ r, row, onClose, onSaved }: { r: Resource; row: any; onClose: () => void; onSaved: () => void }) {
  const { toast } = useStore()
  const [v, setV] = useState<any>(() => ({ ...Object.fromEntries(r.fields.map((f) => [f.key, f.def ?? (f.type === 'images' || f.type === 'list' ? [] : f.type === 'bool' ? false : f.type === 'datetime' ? new Date().toISOString() : '')])), ...row }))
  const [busy, setBusy] = useState(false)
  const products = useQuery<any[]>(() => r.fields.some((f) => f.type === 'product') ? supabase.from('products').select('id,name').order('name').limit(1000) : Promise.resolve({ data: [], error: null }))
  const cats = useQuery<any[]>(() => r.fields.some((f) => f.type === 'category') ? supabase.from('categories').select('id,name').is('parent_id', null).order('name') : Promise.resolve({ data: [], error: null }))
  const set = (k: string, value: unknown) => setV((x: any) => ({ ...x, [k]: value }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const data: any = Object.fromEntries(r.fields.map((f) => {
      let x = v[f.key]
      if (f.type === 'list') x = x.map((s: string) => s.trim()).filter(Boolean)
      else if (f.type === 'number') x = Number(x) || 0
      else if (x === '' && f.type !== undefined) x = null
      return [f.key, x]
    }))
    if (r.slug && !row.id) data.slug = slugify(data.name) || crypto.randomUUID().slice(0, 8)
    setBusy(true)
    const { error } = row.id ? await supabase.from(r.table).update(data).eq('id', row.id) : await supabase.from(r.table).insert(data)
    setBusy(false)
    if (error) return toast(error.code === '23505' ? 'That name is already used. Choose a different one.' : 'Could not save. Please check the details.', true)
    for (const f of r.fields) if (f.type === 'image' && row[f.key] && row[f.key] !== data[f.key]) removeMedia(row[f.key])
    if (row.images) row.images.filter((u: string) => !data.images.includes(u)).forEach(removeMedia)
    toast('Saved'); onSaved()
  }
  return (
    <Modal title={`${row.id ? 'Edit' : 'Add'} ${r.one}`} onClose={onClose}>
      {row.body && r.table === 'reviews' && <div className="mb-3 rounded-md bg-mist p-3 text-sm"><p className="font-semibold">{row.customer_name} · {row.rating}/5</p><p>{row.body}</p></div>}
      <form onSubmit={submit} className="grid gap-3">
        {r.fields.map((f) => {
          if (f.type === 'image') return <ImageInput key={f.key} label={f.label} folder={r.table} value={v[f.key]} onChange={(u) => set(f.key, u)} />
          if (f.type === 'images') return <Pictures key={f.key} value={v[f.key] ?? []} onChange={(u) => set(f.key, u)} />
          if (f.type === 'bool') return <label key={f.key} className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="size-5" checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} />{f.label}</label>
          const options = f.type === 'product' ? products.data?.map((p) => [p.id, p.name]) : f.type === 'category' ? cats.data?.filter((c) => c.id !== row.id).map((c) => [c.id, c.name]) : f.options
          return (
            <Field key={f.key} label={f.label}>
              {f.type === 'textarea' ? <textarea className="input" rows={4} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
                : f.type === 'list' ? <textarea className="input" rows={4} value={(v[f.key] ?? []).join('\n')} onChange={(e) => set(f.key, e.target.value.split('\n'))} />
                : ['select', 'product', 'category'].includes(f.type ?? '') ? <select className="input" required={f.required} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>{!f.required && <option value="">None</option>}{options?.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                : f.type === 'datetime' ? <input type="datetime-local" className="input" required value={toLocal(v[f.key])} onChange={(e) => e.target.value && set(f.key, new Date(e.target.value).toISOString())} />
                : <input className="input" type={f.type === 'number' ? 'number' : 'text'} required={f.required} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />}
            </Field>
          )
        })}
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
    </Modal>
  )
}

export default function Resources({ name }: { name: keyof typeof RESOURCES }) {
  const r = RESOURCES[name]
  const { toast } = useStore()
  const q = useQuery<any[]>(() => supabase.from(r.table).select('*').order(r.order[0], { ascending: r.order[1] }).limit(500), [name])
  const [edit, setEdit] = useState<any>(null)
  const remove = async (row: any) => {
    if (!confirm(`Delete "${row[r.name]}"? This cannot be undone.`)) return
    const { error } = await supabase.from(r.table).delete().eq('id', row.id)
    if (error) return toast('Could not delete', true)
    ;[row.image_url, row.logo_url, ...(row.images ?? [])].forEach(removeMedia)
    toast('Deleted'); q.reload()
  }
  return (
    <div className="mx-auto max-w-3xl p-4">
      <div className="mb-4 flex items-center justify-between gap-2"><h1 className="text-xl font-bold">{r.title}</h1>{!r.noCreate && <button className="btn-primary" onClick={() => setEdit({})}><Plus size={18} />Add {r.one.split(' ')[0]}</button>}</div>
      {q.error ? <Failed error={q.error} retry={q.reload} /> : !q.data ? <Skeleton /> : !q.data.length ? <Empty title="Nothing here yet" /> : (
        <ul className="space-y-2">{q.data.map((row) => (
          <li key={row.id} className="card flex items-center gap-3 p-2">
            {(row.image_url || row.logo_url || row.images?.[0]) && <img src={row.image_url || row.logo_url || row.images[0]} alt="" className="size-14 rounded object-cover" />}
            <button className="min-h-11 min-w-0 flex-1 text-left" onClick={() => setEdit(row)}>
              <span className="block truncate font-semibold">{row[r.name]}</span>
              <span className="block truncate text-xs text-slate-500">{r.table === 'reviews' ? `${row.status}${row.featured ? ', featured' : ''} · ${row.body}` : row.published ? 'Published' : 'Hidden / draft'}</span>
            </button>
            <button className="btn-line" onClick={() => setEdit(row)}>Edit</button>
            <button className="btn-danger !px-3" onClick={() => remove(row)} aria-label={`Delete ${row[r.name]}`}><Trash2 size={18} /></button>
          </li>
        ))}</ul>
      )}
      {edit && <Editor r={r} row={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); q.reload() }} />}
    </div>
  )
}

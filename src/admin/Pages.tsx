// Overview, orders, enquiries, customers, website settings and admin account.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase, removeMedia } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, Skeleton, Empty, Failed, Field, ImageInput } from '../components/ui'
import { ProfileForm } from '../pages/Account'
import { money, date, dateTime, ORDER_STATUS } from '../lib/utils'
import type { Settings as S } from '../lib/types'

export function Overview() {
  const { unread } = useStore()
  const stats = useQuery<number[]>(async () => {
    const count = (table: string) => supabase.from(table).select('*', { count: 'exact', head: true })
    const res = await Promise.all([count('products').neq('status', 'archived'), count('products').eq('status', 'published'), count('products').eq('availability', 'out_of_stock').neq('status', 'archived'), count('orders').eq('status', 'pending'), count('products').eq('is_featured', true).eq('status', 'published'), count('reviews').eq('status', 'pending')])
    return { data: res.map((r) => r.count ?? 0), error: res.find((r) => r.error)?.error ?? null }
  })
  const orders = useQuery<any[]>(() => supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(5))
  const enquiries = useQuery<any[]>(() => supabase.from('contact_enquiries').select('*').order('created_at', { ascending: false }).limit(5))
  const chats = useQuery<any[]>(() => supabase.from('conversations').select('*, customer:profiles(full_name,email)').order('last_message_at', { ascending: false }).limit(5), [unread])
  const cards = [['Total products', 0, 'products'], ['Published', 1, 'products?status=published'], ['Out of stock', 2, 'products'], ['Pending orders', 3, 'orders'], ['Featured', 4, 'products'], ['Reviews to check', 5, 'reviews']] as const
  const block = (title: string, to: string, rows: any[] | null, line: (r: any) => [string, string]) => (
    <section className="card p-3"><div className="flex justify-between"><h2 className="font-bold">{title}</h2><Link to={to} className="text-sm text-ocean">View all</Link></div>
      {rows?.length ? rows.map((r) => { const [a, b] = line(r); return <div key={r.id} className="border-b py-2 text-sm last:border-0"><p className="truncate font-medium">{a}</p><p className="truncate text-xs text-slate-500">{b}</p></div> }) : <p className="py-3 text-sm text-slate-500">Nothing yet.</p>}
    </section>
  )
  return (
    <div className="mx-auto max-w-4xl p-4">
      <h1 className="mb-3 text-xl font-bold">Overview</h1>
      <div className="mb-3 grid grid-cols-2 gap-2"><Link to="/admin/products/new" className="btn-primary">Add Product</Link><Link to="/admin/settings" className="btn-line">Change contact details</Link></div>
      {stats.error && <Failed error={stats.error} retry={stats.reload} />}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Link to="/admin/messages" className="card p-3"><p className="text-2xl font-bold text-ocean">{unread}</p><p className="text-sm">Unread messages</p></Link>
        {cards.map(([label, i, to]) => <Link key={label} to={`/admin/${to}`} className="card p-3"><p className="text-2xl font-bold">{stats.data?.[i] ?? '–'}</p><p className="text-sm">{label}</p></Link>)}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        {block('Recent orders', '/admin/orders', orders.data, (o) => [`${o.reference} · ${o.full_name}`, `${ORDER_STATUS[o.status as keyof typeof ORDER_STATUS]} · ${date(o.created_at)}`])}
        {block('Recent messages', '/admin/messages', chats.data, (c) => [c.customer?.full_name || c.customer?.email || 'Customer', c.last_preview ?? c.subject])}
        {block('Recent enquiries', '/admin/enquiries', enquiries.data, (e) => [e.name, e.message])}
      </div>
    </div>
  )
}

function OrderCard({ o, reload }: { o: any; reload: () => void }) {
  const { toast } = useStore()
  const [status, setStatus] = useState(o.status)
  const [tracking, setTracking] = useState(o.tracking_info ?? '')
  const save = async () => {
    if (status === 'cancelled' && o.status !== 'cancelled' && !confirm('Cancel this order?')) return
    const { error } = await supabase.from('orders').update({ status, tracking_info: tracking || null }).eq('id', o.id)
    toast(error ? 'Could not update the order' : 'Order updated', !!error)
    if (!error) reload()
  }
  return (
    <details className="card p-3">
      <summary className="min-h-11 cursor-pointer"><span className="font-bold">{o.reference}</span> · {ORDER_STATUS[o.status as keyof typeof ORDER_STATUS]}<span className="block text-sm text-slate-600">{o.full_name} · {date(o.created_at)}</span></summary>
      <div className="mt-2 space-y-2 break-words text-sm">
        <p><a className="text-ocean underline" href={`mailto:${o.email}`}>{o.email}</a> · <a className="text-ocean underline" href={`tel:${o.phone}`}>{o.phone}</a></p>
        <p className="whitespace-pre-line">{[o.address, o.country].filter(Boolean).join('\n')}</p>
        {o.instructions && <p className="rounded bg-mist p-2">{o.instructions}</p>}
        <ul>{o.order_items.map((i: any) => <li key={i.id}>{i.quantity} × {i.product_name} — {i.unit_price == null ? 'needs quote' : money(Number(i.unit_price), o.currency)}</li>)}</ul>
        <p className="font-semibold">Subtotal {money(Number(o.subtotal), o.currency)} · Payment: {o.payment_status}</p>
        <Field label="Order status"><select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>{Object.entries(ORDER_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Tracking information (the customer can see this)"><textarea className="input" rows={2} value={tracking} onChange={(e) => setTracking(e.target.value)} /></Field>
        <button className="btn-primary w-full" onClick={save}>Update Order</button>
      </div>
    </details>
  )
}

export function OrdersAdmin() {
  const [status, setStatus] = useState('')
  const [limit, setLimit] = useState(30)
  const q = useQuery<any[]>(() => {
    let query = supabase.from('orders').select('*, order_items(*)', { count: 'exact' }).order('created_at', { ascending: false }).range(0, limit - 1)
    if (status) query = query.eq('status', status)
    return query
  }, [status, limit])
  return (
    <div className="mx-auto max-w-3xl space-y-2 p-4">
      <h1 className="text-xl font-bold">Orders</h1>
      <select className="input" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{Object.entries(ORDER_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {q.error ? <Failed error={q.error} retry={q.reload} /> : !q.data ? <Skeleton /> : !q.data.length ? <Empty title="No orders" /> : q.data.map((o) => <OrderCard key={o.id} o={o} reload={q.reload} />)}
      {q.data && q.data.length < q.count && <button className="btn-line w-full" onClick={() => setLimit(limit + 30)}>Load more</button>}
    </div>
  )
}

export function People({ kind }: { kind: 'customers' | 'enquiries' }) {
  const { toast } = useStore()
  const q = useQuery<any[]>(() => supabase.from(kind === 'customers' ? 'profiles' : 'contact_enquiries').select('*').order('created_at', { ascending: false }).limit(500), [kind])
  const [search, setSearch] = useState('')
  const act = async (e: any, remove: boolean) => {
    if (remove && !confirm('Delete this enquiry?')) return
    const t = supabase.from('contact_enquiries')
    const { error } = await (remove ? t.delete() : t.update({ handled: !e.handled })).eq('id', e.id)
    if (error) toast('Could not update', true); else q.reload()
  }
  const rows = q.data?.filter((r) => `${r.full_name ?? r.name} ${r.email} ${r.phone}`.toLowerCase().includes(search.toLowerCase()))
  return (
    <div className="mx-auto max-w-3xl space-y-2 p-4">
      <h1 className="text-xl font-bold capitalize">{kind}</h1>
      <input type="search" className="input" placeholder="Search" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
      {q.error ? <Failed error={q.error} retry={q.reload} /> : !rows ? <Skeleton /> : !rows.length ? <Empty title={`No ${kind}`} /> : rows.map((r) => (
        <article key={r.id} className={`card break-words p-3 text-sm ${r.handled ? 'opacity-60' : ''}`}>
          <p className="font-semibold">{r.full_name || r.name || 'No name'}</p>
          <p><a href={`mailto:${r.email}`} className="text-ocean">{r.email}</a> {r.phone && <a href={`tel:${r.phone}`} className="text-ocean">· {r.phone}</a>}</p>
          <p className="text-xs text-slate-500">{dateTime(r.created_at)}</p>
          {kind === 'enquiries' && <><p className="mt-1 whitespace-pre-line">{r.message}</p><div className="mt-2 flex gap-2"><button className="btn-line" onClick={() => act(r, false)}>{r.handled ? 'Mark as new' : 'Mark as handled'}</button><button className="btn-danger" onClick={() => act(r, true)}>Delete</button></div></>}
        </article>
      ))}
    </div>
  )
}

type Def = [key: string, label: string, type?: 'area' | 'image' | 'color' | 'toggle' | 'email' | 'tel']
const GROUPS: [string, Def[]][] = [
  ['Branding', [['company_name', 'Company name'], ['tagline', 'Company tagline'], ['logo_url', 'Change Logo (main)', 'image'], ['mobile_logo_url', 'Mobile logo', 'image'], ['footer_logo_url', 'Footer logo', 'image'], ['favicon_url', 'Favicon (square picture)', 'image'], ['color_navy', 'Deep navy', 'color'], ['color_marine', 'Marine blue', 'color'], ['color_ocean', 'Ocean blue (buttons)', 'color'], ['color_cyan', 'Cyan accent', 'color']]],
  ['Contact details', [['phone', 'Change Phone Number', 'tel'], ['whatsapp', 'WhatsApp number, with country code', 'tel'], ['email', 'Change Email (business)', 'email'], ['support_email', 'Support email', 'email'], ['address', 'Business address', 'area'], ['country', 'Country'], ['hours', 'Opening hours', 'area']]],
  ['Social media', [['facebook', 'Facebook link'], ['instagram', 'Instagram link'], ['tiktok', 'TikTok link'], ['youtube', 'YouTube link']]],
  ['Homepage hero', [['hero_image_url', 'Hero picture', 'image'], ['hero_title', 'Headline'], ['hero_text', 'Description', 'area'], ['hero_btn1_label', 'First button label'], ['hero_btn1_url', 'First button link'], ['hero_btn2_label', 'Second button label'], ['hero_btn2_url', 'Second button link']]],
  ['Orders, payment and messaging', [['currency', 'Currency code (e.g. USD, EUR, XAF)'], ['orders_enabled', 'Accept order requests', 'toggle'], ['order_note', 'Note shown at checkout', 'area'], ['payment_instructions', 'Payment instructions (shown after an order)', 'area'], ['messaging_enabled', 'Accept customer messages', 'toggle'], ['messaging_note', 'Messaging availability note', 'area']]],
  ['Pages and policies', [['about_text', 'About us', 'area'], ['shipping_info', 'Shipping information and policy', 'area'], ['returns_policy', 'Returns policy', 'area'], ['warranty_policy', 'Warranty policy', 'area'], ['privacy_policy', 'Privacy policy', 'area'], ['terms', 'Terms and conditions', 'area']]],
  ['Footer', [['footer_text', 'Footer description', 'area'], ['copyright', 'Copyright text']]],
]
const DEFAULT_COLORS: S = { color_navy: '#061827', color_marine: '#003b60', color_ocean: '#007cb5', color_cyan: '#00c8e8' }

export function SettingsAdmin() {
  const { settings, reloadSettings, toast } = useStore()
  const q = useQuery<any>(() => supabase.from('website_settings').select('data').eq('id', 1).maybeSingle())
  if (q.error) return <div className="p-4"><Failed error={q.error} retry={q.reload} /></div>
  if (q.loading) return <div className="p-4"><Skeleton /></div>
  return <SettingsForm initial={q.data?.data ?? settings} onSaved={reloadSettings} toast={toast} />
}

function SettingsForm({ initial, onSaved, toast }: { initial: S; onSaved: () => Promise<void>; toast: (m: string, e?: boolean) => void }) {
  const [saved, setSaved] = useState(initial)
  const [v, setV] = useState(initial)
  const [busy, setBusy] = useState(false)
  const set = (k: string, value: string) => setV((x) => ({ ...x, [k]: value }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (v.currency && !/^[A-Za-z]{3}$/.test(v.currency)) return toast('Currency must be 3 letters, such as USD', true)
    const data = { ...v, currency: (v.currency || 'USD').toUpperCase() }
    setBusy(true)
    const { error } = await supabase.from('website_settings').upsert({ id: 1, data })
    setBusy(false)
    if (error) return toast('Could not save settings', true)
    Object.keys(saved).filter((k) => k.endsWith('_url') && saved[k] !== data[k as keyof typeof data]).forEach((k) => removeMedia(saved[k]))
    setSaved(data); await onSaved(); toast('Website updated')
  }
  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-2 p-4">
      <h1 className="text-xl font-bold">Website settings</h1>
      {GROUPS.map(([title, defs], n) => (
        <details key={title} className="card" open={n === 1}>
          <summary className="flex min-h-12 cursor-pointer items-center px-3 font-semibold">{title}</summary>
          <div className="grid gap-3 p-3 pt-0">{defs.map(([k, label, type]) =>
            type === 'image' ? <ImageInput key={k} label={label} folder="site" value={v[k]} onChange={(u) => set(k, u)} max={k === 'hero_image_url' ? 2200 : 800} />
            : type === 'toggle' ? <label key={k} className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="size-5" checked={v[k] !== 'false'} onChange={(e) => set(k, String(e.target.checked))} />{label}</label>
            : <Field key={k} label={label}>{type === 'area' ? <textarea className="input" rows={4} value={v[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
              : <input className={type === 'color' ? 'h-11 w-24' : 'input'} type={type ?? 'text'} value={v[k] ?? (type === 'color' ? DEFAULT_COLORS[k] : '')} onChange={(e) => set(k, e.target.value)} />}</Field>)}
          </div>
        </details>
      ))}
      <div className="sticky bottom-16 bg-mist py-2 lg:bottom-0"><button className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
    </form>
  )
}

export function AdminAccount() {
  const { toast } = useStore()
  const change = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const { error } = await supabase.auth.updateUser({ password: String(new FormData(form).get('password')) })
    toast(error ? error.message : 'Password changed', !!error)
    if (!error) form.reset()
  }
  return (
    <div className="mx-auto max-w-md space-y-6 p-4">
      <h1 className="text-xl font-bold">Admin account</h1>
      <ProfileForm />
      <form onSubmit={change} className="grid gap-3">
        <Field label="New password"><input name="password" type="password" minLength={8} required autoComplete="new-password" className="input" /></Field>
        <button className="btn-line">Change password</button>
      </form>
    </div>
  )
}

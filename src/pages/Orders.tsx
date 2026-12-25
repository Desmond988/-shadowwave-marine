// Cart, checkout, confirmation, tracking, wishlist and comparison.
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Trash2, Minus, Plus, MessageCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, useSeo, Empty, Failed, Field, Skeleton } from '../components/ui'
import ProductCard, { Price } from '../components/ProductCard'
import { money, whatsappLink, isQuoteOnly, ORDER_STATUS, AVAILABILITY, CONDITION, date } from '../lib/utils'

const byIds = (ids: string[]) => () => ids.length
  ? supabase.from('products').select('*, brand:brands(name,slug), product_specifications(label,value)').in('id', ids).eq('status', 'published')
  : Promise.resolve({ data: [], error: null })

function useCartProducts() {
  const { cart, settings } = useStore()
  const ids = cart.map((l) => l.id)
  const q = useQuery<any[]>(byIds(ids), [ids.join()])
  const currency = settings.currency || 'USD'
  const lines = cart.flatMap((l) => { const p = q.data?.find((x) => x.id === l.id); return p ? [{ ...l, p }] : [] })
  const priced = lines.filter((l) => !isQuoteOnly(l.p) && l.p.currency === currency)
  return { ...q, lines, currency, subtotal: priced.reduce((n, l) => n + l.p.effective_price * l.qty, 0), quote: priced.length < lines.length }
}

export function Cart() {
  useSeo('Your cart')
  const { cart, setQty, settings } = useStore()
  const c = useCartProducts()
  if (!cart.length) return <div className="wrap py-10"><Empty title="Your cart is empty"><Link to="/shop" className="btn-primary">Continue shopping</Link></Empty></div>
  if (c.error) return <div className="wrap py-10"><Failed error={c.error} retry={c.reload} /></div>
  const wa = whatsappLink(settings, `Hello ${settings.company_name}, please confirm availability and total price for:\n${c.lines.map((l) => `• ${l.qty} × ${l.p.name} ${location.origin}/product/${l.p.slug}`).join('\n')}`)
  const gone = c.data ? cart.filter((l) => !c.data!.some((p) => p.id === l.id)) : []
  return (
    <div className="wrap max-w-3xl py-6">
      <h1 className="h2 mb-4">Your cart</h1>
      {gone.length > 0 && <div className="mb-3 rounded-md bg-amber-50 p-3 text-sm">Some items are no longer available. <button className="underline" onClick={() => gone.forEach((l) => setQty(l.id, 0))}>Remove them</button></div>}
      {!c.data ? <Skeleton n={2} /> : c.lines.map((l) => (
        <div key={l.id} className="flex gap-3 border-b py-3">
          {l.p.main_image_url ? <img src={l.p.main_image_url} alt="" className="size-20 rounded-md object-cover" /> : <div className="size-20 shrink-0 rounded-md bg-mist" />}
          <div className="min-w-0 flex-1">
            <Link to={`/product/${l.p.slug}`} className="font-semibold">{l.p.name}</Link>
            <Price p={l.p} />
            <div className="mt-1 flex items-center gap-2">
              <button className="btn-line !px-3" onClick={() => setQty(l.id, l.qty - 1)} aria-label="Decrease quantity"><Minus size={16} /></button>
              <span aria-live="polite" className="w-6 text-center">{l.qty}</span>
              <button className="btn-line !px-3" onClick={() => setQty(l.id, l.qty + 1)} aria-label="Increase quantity"><Plus size={16} /></button>
              <button className="btn ml-auto text-red-700" onClick={() => setQty(l.id, 0)} aria-label={`Remove ${l.p.name}`}><Trash2 size={18} /></button>
            </div>
          </div>
        </div>
      ))}
      <p className="mt-4 flex justify-between text-lg font-bold"><span>Subtotal</span><span>{money(c.subtotal, c.currency)}</span></p>
      <p className="text-sm text-slate-600">{c.quote && 'Some items will be quoted separately. '}Shipping is confirmed by our team. No payment is taken now.</p>
      <div className="mt-4 grid gap-2">
        <Link to="/checkout" className="btn-primary">Request order</Link>
        {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn bg-[#128c4b] text-white"><MessageCircle size={18} />Enquire on WhatsApp</a>}
        <Link to="/shop" className="btn-line">Continue shopping</Link>
      </div>
    </div>
  )
}

export function Checkout() {
  useSeo('Request your order')
  const { cart, clearCart, user, settings, toast } = useStore()
  const c = useCartProducts()
  const go = useNavigate()
  const [busy, setBusy] = useState(false)
  const profile = useQuery<any>(() => user ? supabase.from('profiles').select('*').eq('id', user.id).single() : Promise.resolve({ data: {}, error: null }), [user?.id])
  if (!cart.length) return <div className="wrap py-10"><Empty title="Your cart is empty"><Link to="/shop" className="btn-primary">Go to the shop</Link></Empty></div>
  if (settings.orders_enabled === 'false') return <div className="wrap py-10"><Empty title="Online order requests are paused"><Link to="/contact" className="btn-primary">Contact us</Link></Empty></div>
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const contact = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true)
    const { data, error } = await supabase.rpc('place_order', { contact, items: c.lines.map((l) => ({ product_id: l.id, quantity: l.qty })) })
    setBusy(false)
    if (error) return toast(error.message, true)
    clearCart()
    go(`/order-confirmation/${data}`, { state: { email: contact.email } })
  }
  const input = (name: string, label: string, props: object = {}) => <Field label={label}><input name={name} className="input" required maxLength={200} {...props} /></Field>
  return (
    <div className="wrap max-w-xl py-6">
      <h1 className="h2">Request your order</h1>
      <p className="mt-2 text-sm text-slate-600">We confirm stock, shipping and payment with you before anything is charged.</p>
      {settings.order_note && <p className="mt-2 whitespace-pre-line rounded-md bg-mist p-3 text-sm">{settings.order_note}</p>}
      {profile.data && (
        <form onSubmit={submit} className="mt-5 grid gap-3">
          {input('full_name', 'Full name', { autoComplete: 'name', defaultValue: profile.data.full_name })}
          {input('email', 'Email', { type: 'email', autoComplete: 'email', defaultValue: user?.email })}
          {input('phone', 'Phone number', { type: 'tel', autoComplete: 'tel', defaultValue: profile.data.phone })}
          {input('country', 'Country', { autoComplete: 'country-name' })}
          <Field label="Shipping address (if delivery is needed)"><textarea name="address" rows={3} maxLength={500} autoComplete="street-address" className="input" /></Field>
          <Field label="Additional instructions"><textarea name="instructions" rows={3} maxLength={1000} className="input" /></Field>
          <p className="flex justify-between font-bold"><span>{c.lines.length} item(s)</span><span>{money(c.subtotal, c.currency)}{c.quote && ' + quoted items'}</span></p>
          <button className="btn-primary" disabled={busy || !c.lines.length}>{busy ? 'Sending…' : 'Submit order request'}</button>
        </form>
      )}
    </div>
  )
}

export function Confirmation() {
  useSeo('Order request received')
  const { reference } = useParams()
  const { settings } = useStore()
  return (
    <div className="wrap max-w-xl py-16 text-center">
      <h1 className="h2">Order request received</h1>
      <p className="mt-4">Your reference</p><p className="font-head text-2xl font-bold text-ocean">{reference}</p>
      <p className="mt-4 text-slate-600">Keep this reference. Our team will contact you to confirm availability, shipping and payment. Nothing has been paid.</p>
      {settings.payment_instructions && <p className="mt-3 whitespace-pre-line rounded-md bg-mist p-3 text-left text-sm">{settings.payment_instructions}</p>}
      <div className="mt-6 flex justify-center gap-3"><Link to="/track" className="btn-primary">Track order</Link><Link to="/shop" className="btn-line">Keep shopping</Link></div>
    </div>
  )
}

export function OrderSummary({ o }: { o: any }) {
  return (
    <article className="card p-4">
      <div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{o.reference}</p><span className="rounded bg-mist px-2 py-1 text-xs font-semibold">{ORDER_STATUS[o.status as keyof typeof ORDER_STATUS]}</span></div>
      <p className="text-xs text-slate-500">{date(o.created_at)}</p>
      <ul className="my-2 text-sm">{(o.items ?? o.order_items)?.map((i: any, n: number) => <li key={n}>{i.quantity} × {i.product_name}</li>)}</ul>
      <p className="text-sm font-semibold">Subtotal: {money(Number(o.subtotal), o.currency)}{o.has_quote_items && ' + items to be quoted'}</p>
      {o.tracking_info && <p className="mt-1 whitespace-pre-line break-words text-sm">Tracking: {o.tracking_info}</p>}
    </article>
  )
}

export function Track() {
  useSeo('Track your order')
  const [order, setOrder] = useState<any>(undefined)
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true)
    const { data, error } = await supabase.rpc('track_order', { ref: f.get('ref'), mail: f.get('email') })
    setBusy(false); setOrder(error ? null : data)
  }
  return (
    <div className="wrap max-w-xl py-8">
      <h1 className="h2">Track your order</h1>
      <form onSubmit={submit} className="my-4 grid gap-3">
        <Field label="Order reference"><input name="ref" required className="input" placeholder="SW-000000-XXXXXXXX" /></Field>
        <Field label="Email used for the order"><input name="email" type="email" required className="input" /></Field>
        <button className="btn-primary" disabled={busy}>{busy ? 'Checking…' : 'Check status'}</button>
      </form>
      {order === null && <Empty title="No order matches those details" />}
      {order && <OrderSummary o={order} />}
    </div>
  )
}

export function Wishlist() {
  useSeo('Wishlist')
  const { wishlist, user } = useStore()
  const q = useQuery<any[]>(byIds(wishlist), [wishlist.join()])
  return (
    <div className="wrap py-6">
      <h1 className="h2 mb-4">Wishlist</h1>
      {!user && wishlist.length > 0 && <p className="mb-3 text-sm"><Link to="/login" className="text-ocean underline">Sign in</Link> to keep your list on every device.</p>}
      {q.error ? <Failed error={q.error} retry={q.reload} /> : !q.data ? <Skeleton /> : !q.data.length ? <Empty title="Nothing saved yet"><Link to="/shop" className="btn-primary">Browse products</Link></Empty>
        : <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{q.data.map((p) => <ProductCard key={p.id} p={p} />)}</div>}
    </div>
  )
}

export function Compare() {
  useSeo('Compare products')
  const { compare, toggleCompare } = useStore()
  const q = useQuery<any[]>(byIds(compare), [compare.join()])
  const list = q.data ?? []
  const cols = { gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }
  const labels = [...new Set(list.flatMap((p) => p.product_specifications.map((s: any) => s.label as string)))]
  const rows: [string, (p: any) => any][] = [
    ['Price', (p) => <Price p={p} />], ['Brand', (p) => p.brand?.name], ['Condition', (p) => CONDITION[p.condition as keyof typeof CONDITION]],
    ['Availability', (p) => AVAILABILITY[p.availability as keyof typeof AVAILABILITY]], ['Horsepower', (p) => p.horsepower], ['Model year', (p) => p.model_year],
    ...labels.map((l): [string, (p: any) => any] => [l, (p) => p.product_specifications.find((s: any) => s.label === l)?.value]),
  ]
  return (
    <div className="wrap py-6">
      <h1 className="h2 mb-4">Compare</h1>
      {!list.length ? <Empty title="No products selected"><Link to="/shop" className="btn-primary">Go to the shop</Link></Empty> : <>
        <div className="grid gap-2 border-b pb-2" style={cols}>{list.map((p) => <div key={p.id}><Link to={`/product/${p.slug}`} className="text-sm font-bold">{p.name}</Link><button className="block min-h-9 text-xs text-red-700 underline" onClick={() => toggleCompare(p.id)}>Remove</button></div>)}</div>
        {rows.map(([label, get]) => (
          <section key={label} className="border-b py-2"><h2 className="text-xs font-semibold uppercase text-slate-500">{label}</h2>
            <div className="grid gap-2" style={cols}>{list.map((p) => <div key={p.id} className="break-words text-sm">{get(p) || '—'}</div>)}</div>
          </section>
        ))}
      </>}
    </div>
  )
}

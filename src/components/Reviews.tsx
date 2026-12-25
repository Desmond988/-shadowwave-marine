import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, Field } from './ui'

export default function Reviews({ productId }: { productId?: string }) {
  const { user, toast } = useStore()
  const list = useQuery<any[]>(() => {
    const q = supabase.from('reviews').select('*').eq('status', 'approved').order('created_at', { ascending: false }).limit(50)
    return productId ? q.eq('product_id', productId) : q.is('product_id', null)
  }, [productId])
  const [sending, setSending] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    setSending(true)
    const { error } = await supabase.from('reviews').insert({ product_id: productId ?? null, user_id: user!.id, customer_name: f.get('name'), rating: Number(f.get('rating')), body: f.get('body') })
    setSending(false)
    if (error) return toast('Could not send your review. It needs at least 5 characters.', true)
    form.reset(); toast('Thank you. Your review will appear after approval.')
  }
  return (
    <section className="mt-10"><h2 className="text-xl font-bold">Customer reviews</h2>
      {list.data?.length === 0 && <p className="mt-2 text-sm text-slate-600">No reviews yet.</p>}
      {list.data?.map((r) => <div key={r.id} className="mt-3 border-b pb-3"><p className="text-amber-600" aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}</p><p className="text-sm">{r.body}</p><p className="text-xs text-slate-500">{r.customer_name}</p></div>)}
      {user ? (
        <form onSubmit={submit} className="mt-4 grid max-w-lg gap-3">
          <Field label="Your name"><input name="name" required maxLength={80} className="input" /></Field>
          <Field label="Rating"><select name="rating" className="input">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} out of 5</option>)}</select></Field>
          <Field label="Your review"><textarea name="body" required minLength={5} maxLength={2000} rows={3} className="input" /></Field>
          <button className="btn-line" disabled={sending}>Submit review</button>
        </form>
      ) : <p className="mt-3 text-sm"><Link to="/login" className="text-ocean underline">Sign in</Link> to write a review.</p>}
    </section>
  )
}

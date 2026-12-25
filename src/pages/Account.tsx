// Login, registration, password recovery and the customer account.
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery, useSeo, Field, Empty, signOut } from '../components/ui'
import { OrderSummary } from './Orders'

export function Auth({ mode }: { mode: 'login' | 'register' | 'recover' | 'reset' }) {
  const title = { login: 'Sign in', register: 'Create account', recover: 'Recover password', reset: 'Choose a new password' }[mode]
  useSeo(title)
  const { user, ready, toast } = useStore()
  const go = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/account'
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState('')
  if (user && ready && (mode === 'login' || mode === 'register')) return <Navigate to={from} replace />
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true)
    const res = mode === 'login' ? await supabase.auth.signInWithPassword({ email: f.email, password: f.password })
      : mode === 'register' ? await supabase.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.full_name, phone: f.phone }, emailRedirectTo: `${location.origin}/account` } })
      : mode === 'recover' ? await supabase.auth.resetPasswordForEmail(f.email, { redirectTo: `${location.origin}/reset-password` })
      : await supabase.auth.updateUser({ password: f.password })
    setBusy(false)
    if (res.error) return toast(res.error.message, true)
    if (mode === 'register' && !(res.data as any).session) setSent('Check your email to confirm your account.')
    if (mode === 'recover') setSent('If that email has an account, a reset link is on its way.')
    if (mode === 'reset') { toast('Password updated'); go('/account') }
  }
  return (
    <div className="wrap max-w-sm py-10">
      <h1 className="h2 mb-4">{title}</h1>
      {sent ? <Empty title={sent} /> : (
        <form onSubmit={submit} className="grid gap-3">
          {mode === 'register' && <><Field label="Full name"><input name="full_name" required autoComplete="name" className="input" /></Field><Field label="Phone"><input name="phone" type="tel" autoComplete="tel" className="input" /></Field></>}
          {mode !== 'reset' && <Field label="Email"><input name="email" type="email" required autoComplete="email" className="input" /></Field>}
          {mode !== 'recover' && <Field label={mode === 'reset' ? 'New password' : 'Password'}><input name="password" type="password" required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="input" /></Field>}
          <button className="btn-primary" disabled={busy}>{busy ? 'Please wait…' : title}</button>
        </form>
      )}
      <div className="mt-4 flex justify-between text-sm text-ocean">
        {mode === 'login' ? <><Link to="/register" state={{ from }}>Create account</Link><Link to="/recover">Forgot password?</Link></> : <Link to="/login">Back to sign in</Link>}
      </div>
    </div>
  )
}

export function ProfileForm() {
  const { user, toast } = useStore()
  const q = useQuery<any>(() => supabase.from('profiles').select('*').eq('id', user!.id).single(), [user!.id])
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const { error } = await supabase.from('profiles').update({ full_name: f.full_name, phone: f.phone }).eq('id', user!.id)
    if (error) return toast('Could not save your details', true)
    if (f.email !== user!.email) {
      const r = await supabase.auth.updateUser({ email: f.email })
      return toast(r.error ? r.error.message : 'Check your email to confirm the new address', !!r.error)
    }
    toast('Details saved')
  }
  if (!q.data) return null
  return (
    <form onSubmit={save} className="grid gap-3">
      <Field label="Full name"><input name="full_name" defaultValue={q.data.full_name} className="input" /></Field>
      <Field label="Email"><input name="email" type="email" required defaultValue={user!.email} className="input" /></Field>
      <Field label="Phone"><input name="phone" type="tel" defaultValue={q.data.phone} className="input" /></Field>
      <button className="btn-primary">Save details</button>
    </form>
  )
}

export function AccountPage() {
  useSeo('My account')
  const { user, ready, isAdmin } = useStore()
  const orders = useQuery<any[]>(() => user ? supabase.from('orders').select('*, order_items(*)').eq('user_id', user.id).order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }), [user?.id])
  if (!ready) return null
  if (!user) return <Navigate to="/login" replace state={{ from: '/account' }} />
  return (
    <div className="wrap max-w-2xl py-6">
      <h1 className="h2">My account</h1>
      <div className="my-4 grid grid-cols-2 gap-2">
        <Link to="/messages" className="btn-line">Messages</Link><Link to="/wishlist" className="btn-line">Wishlist</Link>
        {isAdmin && <Link to="/admin" className="btn-dark col-span-2">Admin dashboard</Link>}
      </div>
      <h2 className="mb-3 text-xl font-bold">My orders</h2>
      <div className="grid gap-3">{orders.data?.length ? orders.data.map((o) => <OrderSummary key={o.id} o={o} />) : <Empty title="No orders yet" />}</div>
      <p className="mt-2 text-xs text-slate-500">Orders sent before you signed in can be followed on the <Link to="/track" className="underline">tracking page</Link>.</p>
      <h2 className="mb-3 mt-8 text-xl font-bold">My details</h2>
      <ProfileForm />
      <button className="btn-danger mt-6 w-full" onClick={signOut}>Sign out</button>
    </div>
  )
}

import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Settings } from './types'

export interface CartLine { id: string; qty: number }
interface Store {
  settings: Settings; reloadSettings: () => Promise<void>
  user: User | null; isAdmin: boolean; ready: boolean
  cart: CartLine[]; addToCart: (id: string, qty?: number) => void; setQty: (id: string, qty: number) => void; clearCart: () => void
  wishlist: string[]; toggleWish: (id: string) => void
  compare: string[]; toggleCompare: (id: string) => void
  unread: number; refreshUnread: () => void
  toast: (msg: string, error?: boolean) => void
}
const Ctx = createContext<Store>(null!)
export const useStore = () => useContext(Ctx)

const load = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T } catch { return d } }
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }

export function StoreProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => load('sw_settings', {}))
  const [user, setUser] = useState<User | null>(null)
  const [isAdmin, setAdmin] = useState(false)
  const [ready, setReady] = useState(false)
  const [cart, setCart] = useState<CartLine[]>(() => load('sw_cart', []))
  const [wishlist, setWishlist] = useState<string[]>(() => load('sw_wish', []))
  const [compare, setCompare] = useState<string[]>(() => load('sw_compare', []))
  const [unread, setUnread] = useState(0)
  const [note, setNote] = useState<{ msg: string; error?: boolean } | null>(null)
  const ids = useRef<{ cart?: string; wish?: string }>({})
  const synced = useRef(false)

  const toast = useCallback((msg: string, error?: boolean) => {
    setNote({ msg, error }); window.setTimeout(() => setNote(null), 4500)
  }, [])

  const reloadSettings = useCallback(async () => {
    const { data } = await supabase.from('website_settings').select('data').eq('id', 1).maybeSingle()
    if (data) { setSettings(data.data as Settings); save('sw_settings', data.data) }
  }, [])

  useEffect(() => {
    reloadSettings()
    // Other visitors pick up changes when they return to the tab.
    const onFocus = () => reloadSettings()
    window.addEventListener('focus', onFocus)
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); if (!data.session) setReady(true) })
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      if (event === 'SIGNED_OUT') {
        synced.current = false; ids.current = {}
        setCart([]); setWishlist([]); setAdmin(false); setUnread(0)
      }
    })
    return () => { sub.subscription.unsubscribe(); window.removeEventListener('focus', onFocus) }
  }, [reloadSettings])

  useEffect(() => {
    const color = (name: string, v?: string) => v && /^#[0-9a-f]{6}$/i.test(v) && document.documentElement.style.setProperty(name, v)
    color('--navy', settings.color_navy); color('--marine', settings.color_marine); color('--ocean', settings.color_ocean); color('--cyan', settings.color_cyan)
    if (settings.favicon_url) document.getElementById('favicon')?.setAttribute('href', settings.favicon_url)
  }, [settings])

  // Sign-in: find the admin role and merge the guest cart and wishlist into the account.
  useEffect(() => {
    if (!user) return
    let stop = false
    setReady(false)
    ;(async () => {
      const [{ data: role }, { data: c }, { data: w }] = await Promise.all([
        supabase.from('admin_roles').select('role').eq('user_id', user.id).maybeSingle(),
        supabase.from('carts').upsert({ user_id: user.id }, { onConflict: 'user_id' }).select('id, cart_items(product_id, quantity)').single(),
        supabase.from('wishlists').upsert({ user_id: user.id }, { onConflict: 'user_id' }).select('id, wishlist_items(product_id)').single(),
      ])
      if (stop) return
      setAdmin(Boolean(role)); setReady(true)
      ids.current = { cart: c?.id, wish: w?.id }
      const remoteCart = (c?.cart_items ?? []) as { product_id: string; quantity: number }[]
      setCart((local) => {
        const map = new Map(remoteCart.map((i) => [i.product_id, i.quantity]))
        local.forEach((l) => map.set(l.id, l.qty))
        return [...map].map(([id, qty]) => ({ id, qty }))
      })
      setWishlist((local) => {
        const all = [...new Set([...local, ...((w?.wishlist_items ?? []) as { product_id: string }[]).map((i) => i.product_id)])]
        if (w?.id && all.length) supabase.from('wishlist_items').upsert(all.map((product_id) => ({ wishlist_id: w.id, product_id }))).then()
        return all
      })
      synced.current = true
    })()
    return () => { stop = true }
  }, [user?.id])

  useEffect(() => {
    save('sw_cart', cart)
    const cid = ids.current.cart
    if (!synced.current || !cid) return
    const t = window.setTimeout(async () => {
      await supabase.from('cart_items').delete().eq('cart_id', cid)
      if (cart.length) await supabase.from('cart_items').insert(cart.map((l) => ({ cart_id: cid, product_id: l.id, quantity: l.qty })))
    }, 600)
    return () => window.clearTimeout(t)
  }, [cart])
  useEffect(() => save('sw_wish', wishlist), [wishlist])
  useEffect(() => save('sw_compare', compare), [compare])

  const refreshUnread = useCallback(async () => {
    if (!user) return
    const column = isAdmin ? 'admin_unread' : 'customer_unread'
    let q = supabase.from('conversations').select(column).gt(column, 0)
    if (!isAdmin) q = q.eq('customer_id', user.id)
    const { data } = await q
    setUnread((data ?? []).reduce((n: number, r: any) => n + r[column], 0))
  }, [user?.id, isAdmin])

  useEffect(() => {
    if (!user) return
    refreshUnread()
    const channel = supabase.channel('unread').on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => refreshUnread()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [user?.id, refreshUnread])

  const addToCart = (id: string, qty = 1) => {
    setCart((c) => c.some((l) => l.id === id) ? c.map((l) => l.id === id ? { id, qty: Math.min(99, l.qty + qty) } : l) : [...c, { id, qty }])
    toast('Added to your cart')
  }
  const setQty = (id: string, qty: number) =>
    setCart((c) => qty < 1 ? c.filter((l) => l.id !== id) : c.map((l) => l.id === id ? { id, qty: Math.min(99, qty) } : l))
  const toggleWish = (id: string) => {
    const on = wishlist.includes(id)
    setWishlist(on ? wishlist.filter((x) => x !== id) : [...wishlist, id])
    const wid = ids.current.wish
    if (wid) (on ? supabase.from('wishlist_items').delete().eq('wishlist_id', wid).eq('product_id', id)
      : supabase.from('wishlist_items').insert({ wishlist_id: wid, product_id: id })).then(({ error }) => error && toast('Could not save your wishlist', true))
    toast(on ? 'Removed from wishlist' : 'Saved to wishlist')
  }
  const toggleCompare = (id: string) => {
    if (!compare.includes(id) && compare.length >= 4) return toast('You can compare up to 4 products', true)
    setCompare(compare.includes(id) ? compare.filter((x) => x !== id) : [...compare, id])
  }

  return (
    <Ctx.Provider value={{ settings, reloadSettings, user, isAdmin, ready, cart, addToCart, setQty, clearCart: () => setCart([]), wishlist, toggleWish, compare, toggleCompare, unread, refreshUnread, toast }}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex justify-center px-4">
        {note && <div className={`rounded-md px-4 py-3 text-sm font-medium text-white shadow-lg ${note.error ? 'bg-red-700' : 'bg-navy'}`}>{note.msg}</div>}
      </div>
    </Ctx.Provider>
  )
}

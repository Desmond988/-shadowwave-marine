import { useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Menu, X, Search, Heart, ShoppingCart, User, MessageSquare, MessageCircle, ChevronLeft, ChevronRight } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useQuery } from './ui'
import { safeUrl, whatsappLink } from '../lib/utils'

const NAV = [['/', 'Home'], ['/shop', 'Shop'], ['/categories', 'Categories'], ['/brands', 'Brands'], ['/services', 'Services'], ['/about', 'About'], ['/contact', 'Contact']]
const POLICIES = [['/shipping', 'Shipping'], ['/returns', 'Returns'], ['/warranty', 'Warranty'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/track', 'Track order'], ['/news', 'News'], ['/reviews', 'Reviews']]

function Announcements() {
  const { data } = useQuery<any[]>(() => supabase.from('announcements').select('*').eq('published', true).order('position'))
  const [i, setI] = useState(0)
  const n = data?.length ?? 0
  useEffect(() => {
    if (n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setI((x) => x + 1), 6000)
    return () => clearInterval(t)
  }, [n])
  if (!n) return null
  const a = data![((i % n) + n) % n]
  const url = safeUrl(a.link_url)
  return (
    <div className="bg-marine text-white">
      <div className="wrap flex min-h-9 items-center justify-between text-xs sm:text-sm">
        <button onClick={() => setI(i - 1)} aria-label="Previous announcement" className="p-2"><ChevronLeft size={14} /></button>
        {url ? <a href={url} className="text-center underline">{a.message}</a> : <p className="text-center">{a.message}</p>}
        <button onClick={() => setI(i + 1)} aria-label="Next announcement" className="p-2"><ChevronRight size={14} /></button>
      </div>
    </div>
  )
}

function SearchBox({ onDone }: { onDone?: () => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<{ name: string; slug: string }[]>([])
  const go = useNavigate()
  useEffect(() => {
    const term = q.trim().replace(/[%_,()]/g, ' ')
    if (term.length < 2) return setHits([])
    let live = true
    const t = setTimeout(async () => {
      const { data } = await supabase.from('products').select('name,slug').eq('status', 'published').ilike('name', `%${term}%`).limit(6)
      if (live) setHits(data ?? [])
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [q])
  const done = (to: string) => { setQ(''); setHits([]); onDone?.(); go(to) }
  return (
    <form role="search" className="relative flex gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); done(`/search?q=${encodeURIComponent(q.trim())}`) }}>
      <input autoFocus type="search" className="input" placeholder="Search products" aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
      <button className="btn-primary">Search</button>
      {hits.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 rounded-md border bg-white text-ink shadow-xl">
          {hits.map((h) => <li key={h.slug}><button type="button" className="block min-h-11 w-full px-3 text-left text-sm hover:bg-mist" onClick={() => done(`/product/${h.slug}`)}>{h.name}</button></li>)}
        </ul>
      )}
    </form>
  )
}

export default function Layout() {
  const { settings: s, cart, wishlist, unread, user, isAdmin } = useStore()
  const [drawer, setDrawer] = useState(false)
  const [search, setSearch] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => { setDrawer(false); setSearch(false); window.scrollTo(0, 0) }, [pathname])
  const count = cart.reduce((n, l) => n + l.qty, 0)
  const name = s.company_name || 'ShadowWave Marine'
  const wa = whatsappLink(s, `Hello ${name}, I have a question.`)
  const chat = pathname.startsWith('/messages')
  const Icon = ({ to, label, n, children, className = '' }: any) => (
    <Link to={to} aria-label={n ? `${label}, ${n}` : label} className={`relative grid h-11 w-10 place-items-center ${className}`}>
      {children}{n > 0 && <span className="absolute right-0 top-1 min-w-4 rounded-full bg-cyan px-1 text-center text-[10px] font-bold text-navy">{n}</span>}
    </Link>
  )
  const Logo = ({ src, cls }: { src: string; cls: string }) => <img src={src} alt={name} className={`object-contain ${cls}`} />
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">Skip to content</a>
      <Announcements />
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="wrap flex h-16 items-center gap-1">
          <button className="-ml-2 grid size-11 place-items-center lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer}><Menu /></button>
          <Link to="/" className="mr-auto flex min-w-0 items-center lg:mr-6">
            <Logo src={s.mobile_logo_url || s.logo_url || '/brand/logo.png'} cls="h-14 max-w-28 sm:max-w-40" />
          </Link>
          <nav aria-label="Main" className="mr-auto hidden gap-5 lg:flex">
            {NAV.map(([to, label]) => <NavLink key={to} to={to} end className={({ isActive }) => `text-sm font-medium hover:text-ocean ${isActive ? 'text-ocean' : ''}`}>{label}</NavLink>)}
          </nav>
          <button className="grid h-11 w-10 place-items-center" onClick={() => setSearch(!search)} aria-label="Search" aria-expanded={search}><Search size={21} /></button>
          <Icon to="/wishlist" label="Wishlist" n={wishlist.length} className="max-sm:hidden"><Heart size={21} /></Icon>
          <Icon to={isAdmin ? '/admin/messages' : '/messages'} label="Messages, unread" n={unread}><MessageSquare size={21} /></Icon>
          <Icon to="/cart" label="Cart" n={count}><ShoppingCart size={21} /></Icon>
          <Icon to={user ? '/account' : '/login'} label="Account"><User size={21} /></Icon>
        </div>
        {search && <div className="wrap pb-3"><SearchBox onDone={() => setSearch(false)} /></div>}
      </header>
      {drawer && (
        <div className="fixed inset-0 z-50 bg-navy/60 lg:hidden" onClick={() => setDrawer(false)} onKeyDown={(e) => e.key === 'Escape' && setDrawer(false)}>
          <nav aria-label="Mobile" className="h-full w-[min(82vw,20rem)] overflow-y-auto bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <button autoFocus className="ml-auto grid size-11 place-items-center" onClick={() => setDrawer(false)} aria-label="Close menu"><X /></button>
            {[...NAV, ['/wishlist', 'Wishlist'], ['/track', 'Track order'], ['/news', 'News'], ...(isAdmin ? [['/admin', 'Admin dashboard']] : [])].map(([to, label]) =>
              <Link key={to} to={to} onClick={() => setDrawer(false)} className="block border-b py-3 font-medium">{label}</Link>)}
          </nav>
        </div>
      )}
      <main id="main" className="flex-1"><Outlet /></main>
      {!chat && (
        <footer className="bg-navy pb-24 pt-12 text-slate-300">
          <div className="wrap grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Logo src={s.footer_logo_url || s.logo_url || '/brand/logo.png'} cls="h-24 rounded-md bg-white p-2" />
              <p className="mt-3 text-sm">{s.footer_text}</p>
            </div>
            <div className="text-sm">
              <h2 className="mb-2 font-bold text-white">Contact</h2>
              {s.phone && <p><a href={`tel:${s.phone}`}>{s.phone}</a></p>}
              {s.email && <p><a href={`mailto:${s.email}`}>{s.email}</a></p>}
              {s.support_email && <p>Support: <a href={`mailto:${s.support_email}`}>{s.support_email}</a></p>}
              {s.address && <p className="whitespace-pre-line">{s.address}</p>}
              {s.country && <p>{s.country}</p>}
              {s.hours && <p className="mt-2 whitespace-pre-line">{s.hours}</p>}
              <Link to="/contact" className="underline">Send us a message</Link>
            </div>
            <div className="text-sm">
              <h2 className="mb-2 font-bold text-white">Information</h2>
              <ul className="grid grid-cols-2 gap-y-2">{POLICIES.map(([to, l]) => <li key={to}><Link to={to} className="hover:text-white">{l}</Link></li>)}</ul>
            </div>
            <div className="text-sm">
              <h2 className="mb-2 font-bold text-white">Follow</h2>
              {['facebook', 'instagram', 'tiktok', 'youtube'].map((k) => safeUrl(s[k]) && <a key={k} href={safeUrl(s[k])} target="_blank" rel="noreferrer" className="block py-1 capitalize">{k}</a>)}
              {wa && <a href={wa} target="_blank" rel="noreferrer" className="block py-1">WhatsApp</a>}
            </div>
          </div>
          <p className="wrap mt-8 text-xs text-slate-400">{s.copyright || `© ${new Date().getFullYear()} ${name}`}</p>
        </footer>
      )}
      {wa && !chat && !pathname.startsWith('/checkout') && (
        <a href={wa} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp" className="fixed bottom-4 right-4 z-30 grid size-14 place-items-center rounded-full bg-[#128c4b] text-white shadow-lg"><MessageCircle /></a>
      )}
    </div>
  )
}

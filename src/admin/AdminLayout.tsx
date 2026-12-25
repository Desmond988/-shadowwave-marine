import { useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { LayoutDashboard, Package, ClipboardList, MessageSquare, Menu, X } from 'lucide-react'
import { useStore } from '../lib/store'
import { Empty, useSeo, signOut } from '../components/ui'

const LINKS = [['', 'Overview'], ['products', 'Products'], ['categories', 'Categories'], ['brands', 'Brands'], ['orders', 'Orders'], ['messages', 'Messages'],
  ['enquiries', 'Enquiries'], ['customers', 'Customers'], ['posts', 'Posts and news'], ['homepage', 'Homepage content'], ['announcements', 'Announcements'],
  ['services', 'Marine services'], ['reviews', 'Reviews'], ['settings', 'Website settings'], ['account', 'Admin account']]
const BOTTOM = [['', 'Overview', LayoutDashboard], ['products', 'Products', Package], ['orders', 'Orders', ClipboardList], ['messages', 'Messages', MessageSquare]] as const

export default function AdminLayout() {
  useSeo('Admin')
  const { user, ready, isAdmin, unread, settings } = useStore()
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()
  if (!ready) return <p className="p-8">Loading…</p>
  if (!user) return <Navigate to="/login" replace state={{ from: pathname }} />
  if (!isAdmin) return <div className="p-8"><Empty title="This area is for the business owner"><Link to="/" className="btn-primary">Back to the shop</Link></Empty></div>
  const nav = LINKS.map(([to, label]) => (
    <NavLink key={to} end={!to} to={`/admin/${to}`} onClick={() => setMenu(false)} className={({ isActive }) => `flex min-h-11 items-center justify-between rounded-md px-3 text-sm font-medium ${isActive ? 'bg-ocean text-white' : 'text-slate-300 hover:bg-white/10'}`}>
      {label}{to === 'messages' && unread > 0 && <span className="rounded-full bg-cyan px-2 text-xs text-navy">{unread}</span>}
    </NavLink>
  ))
  return (
    <div className="min-h-dvh bg-mist lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className={`${menu ? 'fixed inset-0 z-50 overflow-y-auto' : 'hidden'} bg-navy p-3 lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto`}>
        <div className="mb-3 flex items-center justify-between"><p className="px-2 font-head font-bold text-white">{settings.company_name || 'ShadowWave Marine'}</p><button className="p-3 text-white lg:hidden" onClick={() => setMenu(false)} aria-label="Close menu"><X /></button></div>
        <nav aria-label="Admin">{nav}
          <Link to="/" className="mt-3 flex min-h-11 items-center px-3 text-sm text-slate-300">View website</Link>
          <button onClick={signOut} className="flex min-h-11 w-full items-center px-3 text-sm text-slate-300">Sign out</button>
        </nav>
      </aside>
      <div className="min-w-0 pb-20 lg:pb-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-white px-3 lg:hidden">
          <button className="grid size-11 place-items-center" onClick={() => setMenu(true)} aria-label="Open menu"><Menu /></button>
          <p className="font-head font-bold">{LINKS.find(([to]) => to && pathname.startsWith(`/admin/${to}`))?.[1] ?? 'Overview'}</p>
        </header>
        <Outlet />
      </div>
      {!pathname.startsWith('/admin/messages/') && (
        <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          {BOTTOM.map(([to, label, Icon]) => <NavLink key={to} end={!to} to={`/admin/${to}`} className={({ isActive }) => `relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${isActive ? 'text-ocean' : 'text-slate-500'}`}><Icon size={20} />{label}{to === 'messages' && unread > 0 && <span className="absolute right-4 top-1 rounded-full bg-cyan px-1.5 text-[10px] text-navy">{unread}</span>}</NavLink>)}
        </nav>
      )}
    </div>
  )
}

// One messaging interface for both customers and the administrator.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ImagePlus, Send, Check, CheckCheck, X } from 'lucide-react'
import { supabase, compress, upload } from '../lib/supabase'
import { useStore } from '../lib/store'
import { useSeo, Empty } from '../components/ui'
import type { Conversation, Message } from '../lib/types'
import { dateTime } from '../lib/utils'

const SELECT = '*, customer:profiles(full_name,email,phone), product:products(name,slug,main_image_url)'

export default function Messages({ admin = false }: { admin?: boolean }) {
  useSeo('Messages')
  const { user, ready, isAdmin, toast, refreshUnread, settings } = useStore()
  const { id } = useParams()
  const [params] = useSearchParams()
  const location_ = useLocation()
  const go = useNavigate()
  const base = admin ? '/admin/messages' : '/messages'
  const [list, setList] = useState<Conversation[] | null>(null)
  const [msgs, setMsgs] = useState<Message[] | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'unread' | 'resolved'>('all')
  const [product, setProduct] = useState<any>(null)
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const active = list?.find((c) => c.id === id)
  const composing = !admin && !id && (params.has('product') || params.has('new'))

  const loadList = async () => {
    let q = supabase.from('conversations').select(SELECT).order('last_message_at', { ascending: false }).limit(200)
    if (!admin) q = q.eq('customer_id', user!.id)
    const { data, error } = await q
    if (error) toast('Could not load conversations', true)
    setList((data as Conversation[]) ?? [])
  }
  const loadMessages = async (cid: string) => {
    const { data, error } = await supabase.from('messages').select('*, message_attachments(id,path)').eq('conversation_id', cid).order('created_at', { ascending: false }).limit(200)
    if (error) return toast('Could not load messages', true)
    const rows = (data as Message[]).reverse()
    setMsgs(rows)
    const paths = rows.flatMap((m) => m.message_attachments?.map((a) => a.path) ?? [])
    if (paths.length) {
      // Pictures are private: each is shown through a link that expires after one hour.
      const { data: signed } = await supabase.storage.from('attachments').createSignedUrls(paths, 3600)
      setUrls(Object.fromEntries((signed ?? []).map((s: any) => [s.path, s.signedUrl])))
    }
    if (rows.some((m) => !m.read_at && m.from_admin !== admin)) {
      await supabase.rpc('mark_conversation_read', { cid })
      refreshUnread(); loadList()
    }
  }

  useEffect(() => {
    if (!user || (admin && !isAdmin)) return
    loadList()
    setMsgs(null)
    if (id) loadMessages(id)
    const channel = supabase.channel(`chat-${id ?? 'list'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => loadList())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: id ? `conversation_id=eq.${id}` : undefined }, () => id && loadMessages(id))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_attachments', filter: id ? `conversation_id=eq.${id}` : undefined }, () => id && loadMessages(id))
      .subscribe()
    // Fallback in case the live connection drops on a mobile network.
    const timer = setInterval(() => { if (!document.hidden) { loadList(); if (id) loadMessages(id) } }, 15000)
    return () => { supabase.removeChannel(channel); clearInterval(timer) }
  }, [user?.id, isAdmin, id, admin])

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs?.length])
  useEffect(() => {
    const slug = params.get('product')
    if (slug) supabase.from('products').select('id,name,slug').eq('slug', slug).maybeSingle().then(({ data }) => setProduct(data))
    else setProduct(null)
  }, [params])

  if (!ready) return null
  if (!user) return <Navigate to="/login" replace state={{ from: location_.pathname + location_.search }} />

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const body = text.trim()
    if ((!body && !file) || progress) return
    try {
      setProgress('Sending…')
      const blob = file ? await compress(file) : null
      let cid = id
      if (!cid) {
        const { data, error } = await supabase.from('conversations').insert({ customer_id: user.id, product_id: product?.id ?? null, subject: product ? `About ${product.name}` : 'General enquiry' }).select('id').single()
        if (error) throw new Error('Could not start the conversation.')
        cid = data.id as string
      }
      // Upload first so a failed picture never leaves an empty message behind.
      const uploaded = blob ? await upload('attachments', cid!, blob, (p) => setProgress(`Uploading ${p}%`)) : null
      const { data: msg, error } = await supabase.from('messages').insert({ conversation_id: cid, sender_id: user.id, body }).select('id').single()
      if (error) throw new Error(error.message)
      if (uploaded) {
        const r = await supabase.from('message_attachments').insert({ message_id: msg.id, conversation_id: cid, path: uploaded.path, mime: blob!.type, size: blob!.size })
        if (r.error) throw new Error('The picture could not be attached. Please send it again.')
      }
      setText(''); setFile(null)
      if (!id) go(`${base}/${cid}`, { replace: true }); else loadMessages(cid!)
    } catch (err) { toast((err as Error).message, true) } finally { setProgress('') }
  }

  const setStatus = async (status: string) => {
    const { error } = await supabase.from('conversations').update({ status }).eq('id', id!)
    if (error) return toast('Could not update the conversation', true)
    toast(status === 'resolved' ? 'Marked as resolved' : 'Conversation reopened'); loadList()
  }

  const unreadOf = (c: Conversation) => (admin ? c.admin_unread : c.customer_unread)
  const shown = (list ?? []).filter((c) => (filter === 'all' || (filter === 'unread' ? unreadOf(c) > 0 : c.status === 'resolved'))
    && `${c.customer?.full_name} ${c.customer?.email} ${c.subject} ${c.last_preview}`.toLowerCase().includes(search.toLowerCase()))
  const open = Boolean(id) || composing

  return (
    <div className={`wrap flex min-h-96 !px-0 lg:!px-6 lg:py-4 ${admin ? `!max-w-none lg:h-dvh ${id ? 'h-[calc(100dvh-4rem)]' : 'h-[calc(100dvh-9rem)]'}` : 'h-[calc(100dvh-6.4rem)]'}`}>
      <aside className={`${open ? 'hidden lg:flex' : 'flex'} w-full min-w-0 flex-col border-r lg:w-80 lg:shrink-0`}>
        <div className="space-y-2 border-b p-3">
          <div className="flex items-center justify-between gap-2"><h1 className="text-xl font-bold">Messages</h1>{!admin && <Link to="/messages?new=1" className="btn-primary">New message</Link>}</div>
          {admin && <input type="search" className="input" placeholder="Search name, email or product" aria-label="Search conversations" value={search} onChange={(e) => setSearch(e.target.value)} />}
          <div className="flex gap-2">{(['all', 'unread', 'resolved'] as const).map((f) => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} className={`btn capitalize ${filter === f ? 'bg-navy text-white' : 'bg-mist'}`}>{f}</button>)}</div>
        </div>
        <ul className="flex-1 overflow-y-auto">
          {list === null && <li className="p-4 text-sm">Loading…</li>}
          {list && !shown.length && <li className="p-4 text-sm text-slate-500">No conversations here.</li>}
          {shown.map((c) => (
            <li key={c.id}><Link to={`${base}/${c.id}`} className={`flex gap-2 border-b p-3 ${c.id === id ? 'bg-mist' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{admin ? c.customer?.full_name || c.customer?.email : c.subject}</p>
                {admin && <p className="truncate text-xs text-ocean">{c.subject}</p>}
                <p className="truncate text-sm text-slate-500">{c.last_preview}</p>
              </div>
              <div className="text-right text-xs text-slate-500">{dateTime(c.last_message_at)}{unreadOf(c) > 0 && <span className="ml-auto mt-1 block w-fit rounded-full bg-ocean px-2 text-white">{unreadOf(c)}</span>}</div>
            </Link></li>
          ))}
        </ul>
      </aside>
      <section className={`${open ? 'flex' : 'hidden lg:flex'} min-w-0 flex-1 flex-col`} aria-label="Conversation">
        {!open ? <div className="m-auto"><Empty title="Select a conversation">{!admin && settings.messaging_note}</Empty></div> : (
          <>
            <header className="flex items-center gap-2 border-b p-2">
              <Link to={base} className="grid size-11 place-items-center lg:hidden" aria-label="Back to conversations"><ArrowLeft /></Link>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{admin ? active?.customer?.full_name || active?.customer?.email : settings.company_name}</p>
                {admin && <p className="truncate text-xs text-slate-500">{active?.customer?.email} {active?.customer?.phone}</p>}
              </div>
              {admin && active && <button className="btn-line" onClick={() => setStatus(active.status === 'open' ? 'resolved' : 'open')}>{active.status === 'open' ? 'Resolve' : 'Reopen'}</button>}
            </header>
            {(active?.product || product) && <Link to={`/product/${(active?.product ?? product).slug}`} className="border-b bg-mist px-3 py-2 text-sm">Product: <strong>{(active?.product ?? product).name}</strong></Link>}
            <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-3" aria-live="polite">
              {id && msgs === null && <p className="text-sm">Loading…</p>}
              {composing && <p className="text-sm text-slate-500">{settings.messaging_note || 'Write your question and we will reply here.'}</p>}
              {msgs?.map((m) => {
                const mine = m.from_admin === admin
                return (
                  <div key={m.id} className={`w-fit max-w-[85%] rounded-lg px-3 py-2 ${mine ? 'ml-auto bg-ocean text-white' : 'border bg-white'}`}>
                    <p className="text-xs font-semibold opacity-80">{mine ? 'You' : m.from_admin ? settings.company_name : active?.customer?.full_name || 'Customer'}</p>
                    {m.message_attachments?.map((a) => urls[a.path] && <a key={a.id} href={urls[a.path]} target="_blank" rel="noreferrer"><img src={urls[a.path]} alt="Attached picture, opens full size" className="my-1 max-h-60 rounded-md" onLoad={() => end.current?.scrollIntoView({ block: 'end' })} /></a>)}
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <p className="flex items-center justify-end gap-1 text-[11px] opacity-75">{dateTime(m.created_at)}{mine && (m.read_at ? <CheckCheck size={14} aria-label="Read" /> : <Check size={14} aria-label="Sent" />)}</p>
                  </div>
                )
              })}
              <div ref={end} />
            </div>
            {!admin && settings.messaging_enabled === 'false' ? <p className="p-4 text-sm">Messaging is paused. {settings.messaging_note}</p> : (
              <form onSubmit={send} className="border-t bg-white p-2 pb-[max(.5rem,env(safe-area-inset-bottom))]">
                {file && <p className="mb-1 flex items-center gap-2 text-sm"><span className="truncate">Picture: {file.name}</span><button type="button" onClick={() => setFile(null)} aria-label="Remove picture" className="p-2"><X size={16} /></button></p>}
                {progress && <p role="status" className="mb-1 text-xs text-ocean">{progress}</p>}
                <div className="flex items-end gap-2">
                  <label className="btn-line !px-3" aria-label="Attach picture"><ImagePlus size={20} /><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = '' }} /></label>
                  <textarea className="input max-h-32 resize-none" rows={1} maxLength={4000} placeholder="Write a message" aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) send(e) }} />
                  <button className="btn-primary !px-3" disabled={!!progress || (!text.trim() && !file)} aria-label="Send"><Send size={20} /></button>
                </div>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  )
}

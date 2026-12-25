import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, ImagePlus } from 'lucide-react'
import { supabase, compress, upload } from '../lib/supabase'
import { useStore } from '../lib/store'

/** Runs a query and tracks loading and errors. */
export function useQuery<T = any>(fn: () => PromiseLike<{ data: any; error: any; count?: number | null }>, deps: unknown[] = []) {
  const [state, set] = useState<{ data: T | null; count: number; loading: boolean; error: string }>({ data: null, count: 0, loading: true, error: '' })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    set((s) => ({ ...s, loading: true }))
    fn().then(({ data, error, count }) => live && set({ data, count: count ?? 0, loading: false, error: error ? 'Could not load this. Check your connection and try again.' : '' }))
    return () => { live = false }
  }, [...deps, tick])
  return { ...state, reload: () => setTick((t) => t + 1) }
}

export function useSeo(title: string, description?: string, jsonLd?: object) {
  const { settings } = useStore()
  const ld = jsonLd ? JSON.stringify(jsonLd) : ''
  useEffect(() => {
    const name = settings.company_name || 'ShadowWave Marine'
    const full = title ? `${title} | ${name}` : name
    document.title = full
    const meta = (attr: string, key: string, value: string) => {
      let el = document.head.querySelector(`meta[${attr}="${key}"]`)
      if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el) }
      el.setAttribute('content', value)
    }
    meta('name', 'description', description || settings.tagline || name)
    meta('property', 'og:title', full)
    meta('property', 'og:description', description || settings.tagline || name)
    const s = document.createElement('script')
    if (ld) { s.type = 'application/ld+json'; s.textContent = ld; document.head.appendChild(s) }
    return () => s.remove()
  }, [title, description, ld, settings.company_name, settings.tagline])
}

export const Skeleton = ({ n = 4, className = 'h-56' }: { n?: number; className?: string }) => (
  <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4" aria-label="Loading">
    {Array.from({ length: n }, (_, i) => <div key={i} className={`animate-pulse rounded-lg bg-slate-100 ${className}`} />)}
  </div>
)
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="rounded-lg border border-dashed border-slate-300 px-4 py-12 text-center">
    <p className="font-semibold">{title}</p><div className="mt-2 text-sm text-slate-600">{children}</div>
  </div>
)
export const Failed = ({ error, retry }: { error: string; retry?: () => void }) =>
  <Empty title={error}>{retry && <button className="btn-line" onClick={retry}>Try again</button>}</Empty>

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block"><span className="label">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}</label>
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} className="m-auto max-h-[90dvh] w-[min(94vw,42rem)] rounded-lg p-0 backdrop:bg-navy/70">
      <div className="sticky top-0 flex items-center justify-between border-b bg-white px-4 py-2">
        <h2 className="font-bold">{title}</h2>
        <button className="btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </div>
      <div className="p-4">{children}</div>
    </dialog>
  )
}

/** Picture picker for the admin: compresses, uploads and shows progress. */
export function ImageInput({ value, folder, onChange, label, max = 1600 }: { value?: string | null; folder: string; onChange: (url: string) => void; label: string; max?: number }) {
  const { toast } = useStore()
  const [pct, setPct] = useState<number | null>(null)
  const pick = async (file?: File) => {
    if (!file) return
    try {
      setPct(0)
      const { publicUrl } = await upload('media', folder, await compress(file, max), setPct)
      onChange(publicUrl)
      toast('Picture uploaded. Remember to save.')
    } catch (e) { toast((e as Error).message, true) } finally { setPct(null) }
  }
  return (
    <div>
      <span className="label">{label}</span>
      {value && <img src={value} alt={`${label} preview`} className="mb-2 h-32 w-full rounded-md border bg-mist object-contain" />}
      <div className="flex flex-wrap gap-2">
        <label className="btn-line"><ImagePlus size={18} />{pct == null ? (value ? 'Replace picture' : 'Upload picture') : `Uploading ${pct}%`}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={pct != null} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {value && <button type="button" className="btn-danger" onClick={() => onChange('')}>Remove</button>}
      </div>
    </div>
  )
}

export const signOut = () => supabase.auth.signOut()

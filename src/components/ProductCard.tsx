import { Link } from 'react-router-dom'
import { Heart, ShoppingCart, Anchor } from 'lucide-react'
import { useStore } from '../lib/store'
import type { Product } from '../lib/types'
import { money, AVAILABILITY, CONDITION, canBuy, isQuoteOnly } from '../lib/utils'

export function Price({ p, large }: { p: Product; large?: boolean }) {
  if (isQuoteOnly(p)) return <p className={`font-head font-bold text-marine ${large ? 'text-2xl' : ''}`}>Request a quote</p>
  return (
    <p className={`font-head font-bold ${large ? 'text-3xl' : ''}`}>
      {money(p.sale_price ?? p.regular_price, p.currency)}
      {p.sale_price != null && <del className="ml-2 text-sm font-normal text-slate-500">{money(p.regular_price, p.currency)}</del>}
    </p>
  )
}

export default function ProductCard({ p, onCompare, comparing }: { p: Product; onCompare?: () => void; comparing?: boolean }) {
  const { wishlist, toggleWish, addToCart } = useStore()
  const saved = wishlist.includes(p.id)
  return (
    <article className="card group flex min-w-0 flex-col overflow-hidden">
      <div className="relative aspect-square bg-mist">
        <Link to={`/product/${p.slug}`} tabIndex={-1} aria-hidden>
          {p.main_image_url
            ? <img src={p.main_image_url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
            : <span className="flex h-full items-center justify-center text-slate-300"><Anchor size={48} /></span>}
        </Link>
        {p.sale_price != null && <span className="absolute left-2 top-2 rounded bg-navy px-2 py-1 text-xs font-semibold text-white">Offer</span>}
        <button onClick={() => toggleWish(p.id)} aria-pressed={saved} aria-label={saved ? `Remove ${p.name} from wishlist` : `Save ${p.name} to wishlist`}
          className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-white/90 shadow-sm">
          <Heart size={20} className={saved ? 'fill-red-600 text-red-600' : ''} />
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="truncate text-xs text-slate-500">{p.brand?.name}</p>
        <h3 className="line-clamp-2 text-sm font-semibold"><Link to={`/product/${p.slug}`} className="hover:text-ocean">{p.name}</Link></h3>
        <p className="text-xs text-slate-600">{AVAILABILITY[p.availability]} · {CONDITION[p.condition]}</p>
        <div className="mt-auto pt-2"><Price p={p} /></div>
        <div className="mt-2 flex gap-2">
          <Link to={`/product/${p.slug}`} className="btn-line flex-1 !px-2">View</Link>
          {canBuy(p) && <button className="btn-primary !px-3" onClick={() => addToCart(p.id)} aria-label={`Add ${p.name} to cart`}><ShoppingCart size={18} /></button>}
        </div>
        {onCompare && <label className="flex min-h-9 items-center gap-2 text-xs"><input type="checkbox" checked={comparing} onChange={onCompare} />Compare</label>}
      </div>
    </article>
  )
}

import { Link } from 'react-router-dom'
import { useSeo } from '../components/ui'

export default function NotFound() {
  useSeo('Page not found')
  return <div className="wrap py-24 text-center"><h1 className="h2">Page not found</h1><p className="mt-2 text-slate-600">It may have moved or been removed.</p><Link to="/shop" className="btn-primary mt-6">Go to the shop</Link></div>
}

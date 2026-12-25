import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import { StoreProvider } from './lib/store'
import { configured } from './lib/supabase'
import { Skeleton } from './components/ui'
import Home from './pages/Home'
import Shop from './pages/Shop'
import NotFound from './pages/NotFound'

// Route-level code splitting keeps the first load small on mobile data.
const pick = <M, K extends keyof M>(load: () => Promise<M>, name: K): LazyExoticComponent<Extract<M[K], ComponentType<any>>> => lazy(async () => ({ default: (await load())[name] as any }))
const Product = lazy(() => import('./pages/Product'))
const Messages = lazy(() => import('./pages/Messages'))
const orders = () => import('./pages/Orders'), account = () => import('./pages/Account'), statics = () => import('./pages/Static')
const Cart = pick(orders, 'Cart'), Checkout = pick(orders, 'Checkout'), Confirmation = pick(orders, 'Confirmation'), Track = pick(orders, 'Track'), Wishlist = pick(orders, 'Wishlist'), Compare = pick(orders, 'Compare')
const Auth = pick(account, 'Auth'), AccountPage = pick(account, 'AccountPage')
const Listing = pick(statics, 'Listing'), TextPage = pick(statics, 'TextPage'), Contact = pick(statics, 'Contact'), BusinessReviews = pick(statics, 'BusinessReviews')
const AdminLayout = lazy(() => import('./admin/AdminLayout'))
const Resources = lazy(() => import('./admin/Resources'))
const pages = () => import('./admin/Pages'), products = () => import('./admin/Products')
const Overview = pick(pages, 'Overview'), OrdersAdmin = pick(pages, 'OrdersAdmin'), People = pick(pages, 'People'), SettingsAdmin = pick(pages, 'SettingsAdmin'), AdminAccount = pick(pages, 'AdminAccount')
const ProductList = pick(products, 'ProductList'), ProductEditor = pick(products, 'ProductEditor')

export default function App() {
  if (!configured) return <div className="wrap py-20"><h1 className="h2">Setup needed</h1><p className="mt-3">Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then rebuild. See docs/SETUP.md.</p></div>
  return (
    <StoreProvider>
      <BrowserRouter>
        <Suspense fallback={<div className="wrap py-10"><Skeleton /></div>}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="shop" element={<Shop key="shop" />} />
              <Route path="category/:slug" element={<Shop key="category" mode="category" />} />
              <Route path="brand/:slug" element={<Shop key="brand" mode="brand" />} />
              <Route path="search" element={<Shop key="search" mode="search" />} />
              <Route path="new-arrivals" element={<Shop key="new" mode="new" />} />
              <Route path="featured" element={<Shop key="featured" mode="featured" />} />
              <Route path="offers" element={<Shop key="offers" mode="offers" />} />
              <Route path="product/:slug" element={<Product />} />
              {(['categories', 'brands', 'services', 'news'] as const).map((k) => <Route key={k} path={k} element={<Listing kind={k} />} />)}
              {(['about', 'shipping', 'returns', 'warranty', 'privacy', 'terms'] as const).map((k) => <Route key={k} path={k} element={<TextPage page={k} />} />)}
              <Route path="contact" element={<Contact />} />
              <Route path="reviews" element={<BusinessReviews />} />
              <Route path="wishlist" element={<Wishlist />} />
              <Route path="compare" element={<Compare />} />
              <Route path="cart" element={<Cart />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="order-confirmation/:reference" element={<Confirmation />} />
              <Route path="track" element={<Track />} />
              <Route path="account" element={<AccountPage />} />
              <Route path="messages/:id?" element={<Messages />} />
              <Route path="login" element={<Auth key="login" mode="login" />} />
              <Route path="register" element={<Auth key="register" mode="register" />} />
              <Route path="recover" element={<Auth key="recover" mode="recover" />} />
              <Route path="reset-password" element={<Auth key="reset" mode="reset" />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<Overview />} />
              <Route path="products" element={<ProductList />} />
              <Route path="products/:id" element={<ProductEditor />} />
              <Route path="orders" element={<OrdersAdmin />} />
              <Route path="messages/:id?" element={<Messages admin />} />
              <Route path="customers" element={<People key="c" kind="customers" />} />
              <Route path="enquiries" element={<People key="e" kind="enquiries" />} />
              {(['categories', 'brands', 'posts', 'homepage', 'announcements', 'services', 'reviews'] as const).map((k) => <Route key={k} path={k} element={<Resources key={k} name={k} />} />)}
              <Route path="settings" element={<SettingsAdmin />} />
              <Route path="account" element={<AdminAccount />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </StoreProvider>
  )
}
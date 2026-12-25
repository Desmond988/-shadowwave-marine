export default async (request: Request) => {
  const origin = new URL(request.url).origin
  const base = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  const paths = ['', '/shop', '/categories', '/brands', '/services', '/about', '/contact', '/news']
  if (base && key) {
    const get = async (table: string) => {
      const r = await fetch(`${base}/rest/v1/${table}?select=slug`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
      return r.ok ? ((await r.json()) as { slug: string }[]) : []
    }
    // RLS returns only published rows to the anonymous key.
    const [p, c, b] = await Promise.all([get('products'), get('categories'), get('brands')])
    paths.push(...p.map((x) => `/product/${x.slug}`), ...c.map((x) => `/category/${x.slug}`), ...b.map((x) => `/brand/${x.slug}`))
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths
    .map((p) => `<url><loc>${origin}${p}</loc></url>`)
    .join('')}</urlset>`
  return new Response(xml, { headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=3600' } })
}

export const config = { path: '/sitemap.xml' }

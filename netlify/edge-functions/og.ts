// Facebook and WhatsApp do not run JavaScript, so product preview tags are injected at the edge.
declare const Netlify: { env: { get(k: string): string | undefined } }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export default async (request: Request, context: { next(): Promise<Response> }) => {
  const response = await context.next()
  const url = new URL(request.url)
  const slug = url.pathname.split('/')[2]
  const base = Netlify.env.get('VITE_SUPABASE_URL')
  const key = Netlify.env.get('VITE_SUPABASE_ANON_KEY')
  if (!slug || !base || !key) return response
  try {
    const r = await fetch(`${base}/rest/v1/products?slug=eq.${encodeURIComponent(slug)}&select=name,short_description,main_image_url`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    })
    const [p] = await r.json()
    if (!p) return response
    const tags = `<title>${esc(p.name)}</title>
<meta name="description" content="${esc(p.short_description ?? p.name)}">
<meta property="og:title" content="${esc(p.name)}">
<meta property="og:description" content="${esc(p.short_description ?? '')}">
<meta property="og:type" content="product">
<meta property="og:url" content="${esc(url.origin + url.pathname)}">
<meta property="og:image" content="${esc(p.main_image_url ?? url.origin + '/brand/og.jpg')}">`
    const html = (await response.text()).replace(/<!--meta-->[\s\S]*<!--\/meta-->/, () => tags)
    const headers = new Headers(response.headers)
    headers.delete('content-length')
    return new Response(html, { status: response.status, headers })
  } catch {
    return response
  }
}

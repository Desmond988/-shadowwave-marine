// Supabase Edge Function: emails the owner when an order, enquiry or customer message arrives.
// Secrets: WEBHOOK_SECRET, RESEND_API_KEY, ALERT_EMAIL, SITE_URL (and optionally ALERT_FROM).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { buildAlert, type Hook } from './message.ts'

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void }
const env = (k: string) => Deno.env.get(k) ?? ''

Deno.serve(async (req) => {
  if (!env('WEBHOOK_SECRET') || req.headers.get('x-webhook-secret') !== env('WEBHOOK_SECRET')) return new Response('Forbidden', { status: 403 })
  const hook = (await req.json()) as Hook
  let unread: number | undefined
  if (hook.table === 'messages') {
    const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))
    const { data } = await db.from('conversations').select('admin_unread').eq('id', hook.record.conversation_id).single()
    unread = data?.admin_unread
  }
  const mail = buildAlert(hook, env('SITE_URL'), unread)
  if (!mail) return new Response('Nothing to send')
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('ALERT_FROM') || 'onboarding@resend.dev', to: env('ALERT_EMAIL'), ...mail }),
  })
  if (!res.ok) console.error('Email failed', res.status, await res.text())
  return new Response(res.ok ? 'Sent' : 'Email failed', { status: res.ok ? 200 : 502 })
})

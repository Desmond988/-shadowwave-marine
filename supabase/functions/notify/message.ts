// Decides what to email the owner. Kept free of Deno APIs so it can be unit tested.
export interface Hook { type: string; table: string; record: Record<string, any> }
export interface Mail { subject: string; text: string }

export function buildAlert(hook: Hook, site: string, adminUnread?: number): Mail | null {
  if (hook?.type !== 'INSERT' || !hook.record) return null
  const r = hook.record
  const base = site.replace(/\/$/, '')
  const clip = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').slice(0, 200)
  if (hook.table === 'orders')
    return { subject: `New order request ${clip(r.reference)}`, text: `${clip(r.full_name)} (${clip(r.country)}) sent an order request.\n${base}/admin/orders` }
  if (hook.table === 'contact_enquiries')
    return { subject: 'New website enquiry', text: `From ${clip(r.name)}.\n${base}/admin/enquiries` }
  // One email per unread conversation, not one per message.
  if (hook.table === 'messages' && !r.from_admin && (adminUnread ?? 1) <= 1)
    return { subject: 'New customer message', text: `${clip(r.body) || 'A customer sent a picture.'}\n${base}/admin/messages/${clip(r.conversation_id)}` }
  return null
}

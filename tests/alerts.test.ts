import { describe, it, expect } from 'vitest'
import { buildAlert } from '../supabase/functions/notify/message'

const msg = (from_admin: boolean) => ({ type: 'INSERT', table: 'messages', record: { from_admin, body: 'Hello', conversation_id: 'c1' } })

describe('owner alerts', () => {
  it('announces a new order with a dashboard link', () =>
    expect(buildAlert({ type: 'INSERT', table: 'orders', record: { reference: 'SW-1' } }, 'https://x.test/')!.text).toContain('https://x.test/admin/orders'))
  it('alerts on the first unread customer message', () => expect(buildAlert(msg(false), 'https://x.test', 1)!.subject).toBe('New customer message'))
  it('stays quiet for follow-up messages', () => expect(buildAlert(msg(false), 'https://x.test', 3)).toBeNull())
  it('never alerts for the admin own replies', () => expect(buildAlert(msg(true), 'https://x.test', 0)).toBeNull())
})

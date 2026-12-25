# Testing, maintenance, costs and launch checklist

## Test status at delivery
| Check | Result | Type |
|---|---|---|
| Migrations, seed, 33 security/workflow tests | Passed | Real PostgreSQL with **stand-in** Supabase auth/storage |
| 9 helper and alert tests | Passed | Run with a stand-in for Vitest |
| All routes at 360, 390, 430, 768, 1024, 1440 px: no sideways scroll or runtime errors | Passed | **Mocked** database, router and icons |
| Tap-through of menu, filters, cart, chat, admin editors, settings | No runtime errors | **Mocked**; saves do not persist |
| `npm install`, TypeScript check, Vite production build | **Not run** | Package installs were unavailable |
| Live Supabase (login, email, uploads, realtime) and Netlify | **Not run** | Needs your accounts |

Run the first build yourself: `npm install && npm run build && npm test && npm run test:db`.
TypeScript may report type errors on that first run, because the real library types were not available.

## Live acceptance test (do on a real phone, with two accounts)
- [ ] Register, confirm email, sign in, reset password
- [ ] Admin: add category, brand, product with several pictures; edit; unpublish; archive; delete
- [ ] Search, filters, wishlist, compare, cart
- [ ] Submit an order as guest and as customer; update status; track it
- [ ] Customer sends text and picture from a product page; admin replies with a picture; unread counts clear
- [ ] A second customer cannot open the first customer's conversation URL
- [ ] A normal customer cannot open /admin
- [ ] Change logo, phone, email, WhatsApp, hero; check site and WhatsApp links
- [ ] Share a product link in WhatsApp and check the preview

## Free-tier limits (checked December 2026; confirm on the providers' pricing pages)
- **Supabase Free:** 0.5 GB database, about 1 GB file storage, 5 GB data transfer, 50,000 monthly users. Projects
  **pause after about a week of low activity**. No automatic backups to rely on. Pro starts at $25/month.
- **Netlify Free:** 300 credits a month as a hard cap. A production deploy costs 15, each GB of traffic 20.
  Sites stop when credits run out until the next cycle. Personal is $9/month.
- **Email and domain:** a domain costs money yearly; email providers have their own free limits.
- **WhatsApp click-to-chat** is free and needs no API.

Upgrade when: storage passes about 70%, transfer nears the cap, pausing or missing backups is unacceptable for the business.
Pictures are resized to 1600 px before upload; at roughly 150–300 KB each, 1 GB holds a few thousand.

## Maintenance
- Weekly: check Supabase usage and Netlify credits.
- Monthly: export data (`supabase db dump`, or CSV from the table editor) and download the `media` bucket.
- Quarterly: `npm outdated`, update on a branch, run tests.
- Database changes: add a new numbered migration; do not edit ones already applied.
- A picture uploaded but never saved, or chat pictures of deleted accounts, stay in storage; delete them in the Storage screen.

## Known limitations
- Owner email alerts are optional (Setup 2b) and untested live. Customers get no email about orders or replies; no push.
- No online payment. `orders.payment_status` and `payment_reference` are reserved; a provider must be confirmed
  by a server-side webhook, never by the browser.
- Rich link previews are for product pages only; other pages share the default preview.
- Guest orders and enquiries have basic rate limits but no CAPTCHA. Add one if spam appears.
- Lists for customers and conversations show the most recent 500 and 200.
- Footer policy links and main menu items are fixed.
- No in-app account deletion; delete the user in Supabase on request.

## Launch checklist
- [ ] Build and live acceptance test pass
- [ ] Custom SMTP working; Site URL and redirect URLs correct
- [ ] Sample data removed; announcements and claims are true
- [ ] Real contact details, hero picture and policies entered (have the legal pages reviewed)
- [ ] Only one or two admin accounts, with strong passwords; MFA on Supabase, Netlify and GitHub
- [ ] robots.txt sitemap line added
- [ ] Owner has practised adding a product and replying to a message

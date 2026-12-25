# Setup and deployment

## 1. Supabase
1. Create a free project at supabase.com. Choose a region close to your customers.
2. In **SQL Editor**, run these files one at a time, in order:
   `supabase/migrations/0001_schema.sql`, `0002_security.sql`, `0003_storage.sql`, `0004_brand_rows_and_sorting.sql`, then `supabase/seed.sql`.
   Never run `supabase/tests/stub_supabase.sql` on Supabase.
3. Storage buckets (`media` public, `attachments` private, 5 MB, JPG/PNG/WebP) are created by 0003. Check they appear under **Storage**.
4. **Authentication > URL Configuration**: set Site URL to your website address, and add redirect URLs
   `https://YOUR-DOMAIN/**` and `http://localhost:5173/**`.
5. **Authentication > Emails > SMTP Settings**: connect an email provider. **Required before launch:** Supabase's
   built-in sender only delivers to your own team, so customers would never receive confirmation or password emails.
   Providers usually require a domain you own.
6. From **Project Settings > API** copy the Project URL and the `anon` public key. Never use the `service_role` key in this app.

## 2. First administrator
1. Register on the website like a customer and confirm the email (or add the user under Authentication > Users).
2. In SQL Editor run, with your email:
   ```sql
   insert into admin_roles (user_id) select id from auth.users where email = 'owner@example.com';
   ```
3. Sign out and in again. **Admin dashboard** appears on the account page.

Public registration cannot create administrators: the app has no permission to write to `admin_roles`.

## 2b. Email alerts to the owner (optional, free tier)
1. The owner creates a Resend account using the address that should receive alerts, then makes a sending API key.
   Without a verified domain, Resend's test sender delivers **only to that account's own address**, which is enough for alerts.
2. Supabase > **Edge Functions**: create `notify` with `index.ts` and `message.ts` from `supabase/functions/notify`
   (or `supabase functions deploy notify --no-verify-jwt`). Turn **off** JWT verification; the shared secret protects it.
3. Add secrets: `WEBHOOK_SECRET` (a long random string), `RESEND_API_KEY`, `ALERT_EMAIL`, `SITE_URL`.
4. **Database > Webhooks**: add three webhooks, on **Insert** of `orders`, `messages` and `contact_enquiries`,
   each calling the `notify` function with the HTTP header `x-webhook-secret: <your secret>`.
5. Send a test enquiry from the website and check the inbox and spam folder.

Free limits are 100 emails a day and 3,000 a month. Alerts beyond that are not queued.

## 3. Run locally (developer)
```bash
cp .env.example .env    # fill in the two values
npm install             # commit the package-lock.json it creates
npm run dev             # http://localhost:5173
```
Netlify's link previews and sitemap only run on Netlify or with `netlify dev`.

## 4. GitHub
```bash
git init && git add . && git commit -m "ShadowWave Marine"
git branch -M main
git remote add origin https://github.com/YOU/shadowwave-marine.git
git push -u origin main
```
`.github/workflows/ci.yml` builds and tests every push. Work on a branch, open a pull request, merge when green.

## 5. Netlify
1. **Add new project > Import from GitHub**, choose the repository. `netlify.toml` already sets the build.
2. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (available to builds and functions).
3. Deploy. Add your domain under Domain management, then update the Supabase URLs from step 1.4.
4. Add `Sitemap: https://YOUR-DOMAIN/sitemap.xml` to `public/robots.txt`.

The owner does not need to redeploy to change products, text, logos or contact details.

## 6. Sample data
`seed.sql` adds categories, a homepage layout, announcements and three products marked **SAMPLE**.
Before launch delete the sample products and "Sample Brand", and check the announcement about worldwide shipping is true.

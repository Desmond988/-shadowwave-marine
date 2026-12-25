# ShadowWave Marine

Marine equipment store with order requests, customer messaging and a phone-friendly admin dashboard.
React, TypeScript, Vite, Tailwind 4, React Router, Supabase (database, login, storage, realtime), Netlify.

- [Setup and deployment](docs/SETUP.md) — start here
- [Owner's guide](docs/ADMIN_GUIDE.md)
- [Testing, maintenance, costs and launch checklist](docs/OPERATIONS.md)

```
src/lib          Supabase client, shared state, types, helpers
src/components   Layout, product card, form and dialog pieces
src/pages        Customer pages (Messages.tsx is shared with the admin)
src/admin        Dashboard; Resources.tsx drives most content screens
supabase/        migrations, sample data, database tests
netlify/         product link previews and sitemap
public/brand     logo, favicon and sharing image made from the supplied logo
```

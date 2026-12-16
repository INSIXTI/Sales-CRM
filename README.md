# Insixti Sales CRM

Internal CRM for the Insixti sales team: brands, contacts, deals, every call, WhatsApp, email,
DM and meeting, follow-ups, and onboarding after a deal is won.

- **App:** Next.js (App Router, TypeScript, Tailwind). It works on phones and can be installed
  as an app from the browser.
- **Backend:** Supabase. Postgres holds the data and every rule, with row level security.
  Sign-in is with Google, limited to people on the team list.

## What's built so far (Phase 1)

| Area | What it does |
|---|---|
| Sign-in | Google sign-in for @insixti.com accounts. Only people listed in **Settings → Team** and set to Active can get in. |
| Brands | One record per brand. Search and filter by stage, owner and city. Card layout on phones, table on laptops. |
| Duplicate checks | While you type, the form checks the brand name, website, Instagram handle and phone numbers. An exact match blocks saving. A similar name, such as "Snitch" and "Snitch Official", shows a warning with the existing brand and its owner. The database enforces the same rules. |
| Contacts | Several contacts per brand and several numbers per contact. Numbers are stored as +91… and an Indian number doesn't need +91 typed. Each number has a status (valid, wrong, incoming off, customer care, left the company). A contact can be marked "left the company" without deleting them. There are tap-to-call and WhatsApp links. |
| Deals | One open deal per brand, and every deal has one owner. Every open stage needs a next step and a follow-up date. Lost needs a reason. Nurture needs a revisit date. Deal value is price per order × expected monthly orders (₹/month). |
| Activities | Log a call, WhatsApp, email, Instagram DM, LinkedIn message, meeting or note, with an outcome. You can update the next step in the same form. |
| Attempt counting | Each no-answer or busy call, or unanswered WhatsApp, moves the deal to **Attempting** and adds one to its count. After 3, the deal is flagged **Try DM / email**, or **Find new POC** if a number is wrong or dead, and a task is created. A connected call moves the deal to **Connected** and resets the count. |
| History | Every stage change is recorded, ready for the conversion reports. Won deals get an onboarding record automatically. |
| Settings | Admins edit the dropdown lists (cities, parent companies, categories, lead sources, lost reasons, segments) and the team. A value is hidden rather than deleted, so old records keep their label. |

Next phases: the pipeline board and onboarding screens, Today/Overdue lists and automations
(Nurture reopening, daily digest), the sheet importer, Gmail/Calendar/files, and the dashboard.

## Local development

You need Node 20+ and Docker.

```bash
npm install
npx supabase start          # local Postgres + auth + API; applies supabase/migrations
cp .env.example .env.local  # local keys are already filled in
npm run dev
```

Google sign-in needs a real Google OAuth client (see below). For local testing,
`tests/e2e/walkthrough.cjs` shows how to sign in test users with a password instead.

Checks:

```bash
npm run typecheck && npm run lint
npm run test:db                                 # migrations + database rule tests on a throwaway Postgres
npx supabase db reset && npm run build && npm start &
npm run test:e2e                                # browser walk-through (needs Playwright with Chromium)
```

## Going live

1. **Supabase project.** Create a project in the Mumbai region (ap-south-1). Then apply the migrations:

   ```bash
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```

2. **Google sign-in.**
   - In Google Cloud, create an OAuth client of type **Web application**. Set its consent screen to **Internal**, so only @insixti.com accounts can use it.
   - Add `https://<project-ref>.supabase.co/auth/v1/callback` as an authorised redirect URI.
   - In Supabase, go to **Authentication → Providers → Google** and paste the client ID and secret.
   - Under **Authentication → URL configuration**, set the site URL to the app's URL.

3. **First admins.** Add them once in the Supabase SQL editor. Everyone after that is added from **Settings → Team**.

   ```sql
   insert into public.team_members (email, full_name, role) values
     ('<siddarth's email>', 'Siddarth', 'admin'),
     ('<gautam's email>', 'Gautam', 'admin');
   ```

4. **Hosting.** Deploy on Vercel or Cloudflare with these environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the project's publishable (anon) key
   - `NEXT_PUBLIC_GOOGLE_WORKSPACE_DOMAIN`: optional, defaults to `insixti.com`

## Layout

```
supabase/migrations/   database schema, rules, automations, row level security
supabase/tests/        database rule tests (run by scripts/test-db.sh)
src/app/(app)/         signed-in screens: companies (brands), settings
src/app/login, auth/   Google sign-in and sign-out
src/lib/               Supabase clients, labels, phone parsing, form helpers
tests/e2e/             browser walk-through
```

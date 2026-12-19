# Insixti Sales CRM

Internal CRM for the Insixti sales team: brands, contacts, deals, every call, WhatsApp, email,
DM and meeting, follow-ups, and onboarding after a deal is won.

- **App:** Next.js (App Router, TypeScript, Tailwind). It works on phones and can be installed
  as an app from the browser.
- **Backend:** Supabase. Postgres holds the data and every rule, with row level security.
  Sign-in is with email and password, limited to people on the team list.

## What's built so far (Phase 1)

| Area | What it does |
|---|---|
| Sign-in | Email and password. An admin adds a teammate in **Settings → Team** and gets a one-time setup code, valid for 7 days, to pass on privately. The teammate enters that code under **Set up my account** on the sign-in page and chooses a password. Nobody else can create an account. Admins reset forgotten passwords from Settings, so no emails are sent. Google sign-in is built in but turned off. |
| Brands | One record per brand. Search and filter by stage, owner and city. Card layout on phones, table on laptops. |
| Duplicate checks | While you type, the form checks the brand name, website, Instagram handle and phone numbers. An exact match blocks saving. A similar name, such as "Snitch" and "Snitch Official", shows a warning with the existing brand and its owner. The database enforces the same rules. |
| Contacts | Several contacts per brand and several numbers per contact. Numbers are stored as +91… and an Indian number doesn't need +91 typed. Each number has a status (valid, wrong, incoming off, customer care, left the company). A contact can be marked "left the company" without deleting them. There are tap-to-call and WhatsApp links. |
| Deals | One open deal per brand, and every deal has one owner. Every open stage needs a next step and a follow-up date. Stages match the sales sheet: Research (POC not found), New, DNP, Wrong number, Disconnected, Connected, Interested, Meeting fixed, Closed, Not interested. Not interested needs a reason and can have a revisit date. Deal value is price per order × expected monthly orders (₹/month). |
| Activities | Log a call, WhatsApp, email, Instagram DM, LinkedIn message, meeting or note, with an outcome. You can update the next step in the same form. |
| Attempt counting | Each no-answer or busy call, or unanswered WhatsApp, moves the deal to **DNP**; a wrong number moves it to **Wrong number** and a switched-off number to **Disconnected**. Each adds one to its attempt count. After 3, the deal is flagged **Try DM / email**, or **Find new POC** if a number is wrong or dead, and a task is created. A connected call moves the deal to **Connected** and resets the count. |
| History | Every stage change is recorded, ready for the conversion reports. Won deals get an onboarding record automatically. |
| Settings | Admins edit the dropdown lists (cities, parent companies, categories, lead sources, lost reasons, segments) and the team. A value is hidden rather than deleted, so old records keep their label. |

Next phases: the pipeline board and onboarding screens, Today/Overdue lists and automations
(revisit-date reopening, daily digest), the sheet importer, Gmail/Calendar/files, and the dashboard.

## Local development

You need Node 20+ and Docker.

```bash
npm install
npx supabase start          # local Postgres + auth + API; applies supabase/migrations
cp .env.example .env.local  # local keys are already filled in
npm run dev
```

Add `SUPABASE_SECRET_KEY` to `.env.local`; the value is `SECRET_KEY` in the output of `npx supabase status`.
To get in locally, insert yourself into `team_members` with a setup code (see step 3 below), then use **Set up my account**.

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

2. **Sign-in settings.** In Supabase, go to **Authentication → Sign In / Providers**:
   - Keep **Email** enabled.
   - Turn **off** "Allow new users to sign up". The app creates accounts itself, and only for emails on the team list.
   - Under **Authentication → URL configuration**, set the site URL to the app's URL.

3. **First admins.** Add them once in the Supabase SQL editor. Pick a setup code for each person, made of 8 letters or digits, and give it to them privately. Everyone after that is added from **Settings → Team**, which creates the codes for you.

   ```sql
   insert into public.team_members (email, full_name, role, setup_code_hash, setup_code_expires_at) values
     ('name@insixti.com', 'Name', 'admin', encode(sha256('ABCD2345'::bytea), 'hex'), now() + interval '7 days');
   ```

   Each person then opens the app, chooses **Set up my account**, and enters their email, the code (shown as ABCD-2345) and a password.

4. **Hosting.** The app runs on Render: in Render choose **New → Blueprint** and pick this repo; `render.yaml` sets up the web service and asks for the secret key. It needs these environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the project's publishable (anon) key
   - `SUPABASE_SECRET_KEY`: the project's secret (service role) key. It is server-only, so never add a `NEXT_PUBLIC_` prefix.
   - `NEXT_PUBLIC_GOOGLE_WORKSPACE_DOMAIN`: optional, defaults to `insixti.com`. Teammates must use this email domain.

   **Turning on Google sign-in later:** create a Google OAuth client (type Internal) and add it under Supabase → Providers → Google. Then set `NEXT_PUBLIC_ENABLE_GOOGLE_SIGNIN=true`.

## Layout

```
supabase/migrations/   database schema, rules, automations, row level security
supabase/tests/        database rule tests (run by scripts/test-db.sh)
src/app/(app)/         signed-in screens: companies (brands), settings
src/app/login, auth/   sign-in, account setup and sign-out
src/lib/               Supabase clients, labels, phone parsing, form helpers
tests/e2e/             browser walk-through
```

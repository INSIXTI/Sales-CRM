// End-to-end walk-through of Phase 1 against a local Supabase stack and `next start`.
// Run on a freshly reset database: `npx supabase db reset && npm run test:e2e`.
const path = require("path");
const ROOT = path.resolve(__dirname, "../..");
const { createClient } = require(path.join(ROOT, "node_modules/@supabase/supabase-js"));
const { createServerClient } = require(path.join(ROOT, "node_modules/@supabase/ssr"));
const { chromium } = require("playwright");

// Keys come from the running local stack (`supabase status`), or from the environment.
const local = (() => {
  if (process.env.SUPABASE_SECRET_KEY) return {};
  const out = require("child_process").execSync("npx supabase status -o json", { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return JSON.parse(out.slice(out.indexOf("{")));
})();
const URL_ = process.env.SUPABASE_URL ?? local.API_URL;
const ANON = process.env.SUPABASE_PUBLISHABLE_KEY ?? local.PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY ?? local.SECRET_KEY;
const APP = process.env.APP_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR ?? require("os").tmpdir();
const admin = createClient(URL_, SECRET, { auth: { persistSession: false } });

async function ensureUser(email, name, role) {
  await admin.from("team_members").upsert({ email, full_name: name, role }, { onConflict: "email", ignoreDuplicates: true }).then(() => {});
  const { data: existing } = await admin.from("team_members").select("id").ilike("email", email);
  if (!existing?.length) await admin.from("team_members").insert({ email, full_name: name, role });
  const { error } = await admin.auth.admin.createUser({ email, password: "test-pass-123", email_confirm: true });
  if (error && !/already/i.test(error.message)) throw error;
}

async function sessionCookies(email) {
  const jar = [];
  const sb = createServerClient(URL_, ANON, {
    cookies: { getAll: () => jar.map(({ name, value }) => ({ name, value })), setAll: (c) => c.forEach((x) => { const i = jar.findIndex((j) => j.name === x.name); if (i >= 0) jar.splice(i, 1); jar.push(x); }) },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password: "test-pass-123" });
  if (error) throw error;
  return jar.map((c) => ({ name: c.name, value: c.value, domain: "localhost", path: "/" }));
}

const assert = (ok, msg) => { if (!ok) throw new Error("FAILED: " + msg); console.log("ok -", msg); };

(async () => {
  await ensureUser("admin@insixti.com", "Siddarth (test)", "admin");
  await ensureUser("rep@insixti.com", "Gautam (test)", "rep");
  await admin.auth.admin.createUser({ email: "outsider@insixti.com", password: "test-pass-123", email_confirm: true });

  const browser = await chromium.launch();
  const errors = [];
  async function pageAs(email, viewport = { width: 1280, height: 900 }) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    await ctx.addCookies(await sessionCookies(email));
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    return p;
  }

  // Outsider (signed in, not on team) gets bounced to login with a message
  const out = await pageAs("outsider@insixti.com");
  await out.goto(APP + "/companies");
  await out.waitForURL(/\/login/);
  assert((await out.textContent("body")).includes("isn't on the Insixti sales team"), "outsider bounced with message");

  const p = await pageAs("admin@insixti.com");
  await p.goto(APP + "/companies");
  assert((await p.textContent("h1")) === "Brands", "brands page loads for admin");
  await p.screenshot({ path: SHOTS + "/01-empty.png" });

  // Add a brand with a contact
  await p.click("text=+ Add brand");
  await p.fill('input[name="name"]', "Nobero");
  await p.fill('input[name="website"]', "https://www.nobero.com");
  await p.fill('input[name="instagram_handle"]', "@nobero");
  await p.fill('input[name="follower_count"]', "250K");
  await p.selectOption('select[name="city_id"]', { label: "Hyderabad" });
  await p.selectOption('select[name="category_id"]', { label: "Apparel" });
  await p.check('label:has-text("Mumbai") input[name="served_city_ids"]');
  await p.fill('input[name="contact_full_name"]', "Sreedhar Pogaku");
  await p.fill('input[name="contact_designation"]', "Head of Logistics");
  await p.fill('input[name="contact_phones"]', "99639 02680 / 75004 58838");
  await p.fill('input[name="next_step"]', "Email details");
  await p.screenshot({ path: SHOTS + "/02-new.png", fullPage: true });
  await p.click('button:has-text("Add brand")');
  await p.waitForURL(/\/companies\/[0-9a-f-]{36}$/);
  await p.waitForSelector("h1:has-text(\"Nobero\")");
  const noberoUrl = p.url();
  const body = await p.textContent("body");
  assert(body.includes("Nobero") && body.includes("New"), "brand created as New");
  assert(body.includes("Sreedhar Pogaku") && body.includes("99639 02680") && body.includes("75004 58838"), "contact + two phones saved");
  assert(body.includes("250K"), "followers parsed from 250K");
  await p.screenshot({ path: SHOTS + "/03-detail.png", fullPage: true });

  // Duplicate warnings on a second brand
  await p.goto(APP + "/companies/new");
  await p.fill('input[name="name"]', "Nobero Official");
  await p.waitForSelector("text=Similar brands already exist", { timeout: 5000 });
  assert(await p.isEnabled('button:has-text("Add brand")'), "similar name only warns");
  await p.fill('input[name="contact_full_name"]', "Someone");
  await p.fill('input[name="contact_phones"]', "+91 99639-02680");
  await p.waitForSelector("text=Already in the CRM", { timeout: 5000 });
  assert(await p.isDisabled('button:has-text("Add brand")'), "exact phone match blocks saving");
  await p.screenshot({ path: SHOTS + "/04-duplicate.png", fullPage: true });
  await p.fill('input[name="contact_phones"]', "");
  await p.fill('input[name="name"]', "nobero ");
  await p.waitForSelector("text=Brand name: ", { timeout: 5000 });
  assert(await p.isDisabled('button:has-text("Add brand")'), "exact name match blocks saving");

  // Log three unanswered calls -> DNP x3 + flag
  await p.goto(noberoUrl);
  for (const outcome of ["No answer", "Busy", "No answer"]) {
    await p.click('label:has-text("Call") >> nth=0');
    await p.click(`[aria-label="Outcome"] label:has-text("${outcome}")`);
    await p.click('button:has-text("Log activity")');
    await p.waitForSelector("text=Logged.");
    await p.waitForTimeout(300);
  }
  await p.reload();
  const b2 = await p.textContent("body");
  assert(b2.includes("DNP") && b2.includes("3 unanswered attempts"), "3 no-answers -> DNP x3");
  assert(b2.includes("Try DM / email"), "switch-channel flag shown");
  const { data: tasks } = await admin.from("tasks").select("title");
  assert(tasks.length === 1, "follow-up task created: " + tasks[0]?.title);

  // Mark a number wrong; move deal to Lost without a reason -> error, then with reason
  await p.selectOption('select[aria-label="Number status"] >> nth=0', "wrong");
  await p.waitForTimeout(800);
  await p.selectOption('select[name="stage"]', "lost");
  await p.click('button:has-text("Save deal")');
  // browser validation blocks the empty required select; fill it
  await p.selectOption('select[name="lost_reason_id"]', { label: "Ghosted" });
  await p.click('button:has-text("Save deal")');
  await p.waitForSelector("text=Start a new deal");
  assert((await p.textContent("body")).includes("The last deal was"), "lost deal closed; new deal offered");
  await p.screenshot({ path: SHOTS + "/05-lost.png", fullPage: true });

  // Start a new deal at Meeting fixed
  await p.selectOption('select[name="stage"]', "meeting_scheduled");
  await p.selectOption('select[name="owner_id"]', { label: "Gautam (test)" });
  await p.fill('input[name="next_step"]', "Meeting with founder");
  await p.click('button:has-text("Start new deal")');
  await p.waitForSelector("text=Owner: Gautam (test)");
  assert((await p.textContent("body")).includes("Meeting fixed"), "new Meeting fixed deal started for Gautam");

  // List filters
  await p.goto(APP + "/companies?stage=meeting_scheduled");
  assert((await p.textContent("tbody")).includes("Nobero"), "stage filter finds Nobero");
  await p.goto(APP + "/companies?stage=won");
  assert((await p.textContent("body")).includes("No brands match"), "won filter empty");

  // Settings as admin: add a city, duplicate rejected
  await p.goto(APP + "/settings");
  const cityCard = p.locator("section", { has: p.locator("h2", { hasText: "Cities" }) });
  await cityCard.locator('input[name="label"][placeholder="Add a value…"]').fill("Agra");
  await cityCard.locator('button:has-text("Add")').click();
  await p.waitForSelector('input[value="Agra"]');
  await cityCard.locator('input[placeholder="Add a value…"]').fill("BANGALORE ");
  await cityCard.locator('button:has-text("Add")').click();
  await p.waitForSelector("text=That value is already in the list.");
  assert(true, "admin adds city; duplicate city rejected");
  await p.screenshot({ path: SHOTS + "/06-settings.png", fullPage: true });

  // Invite a new teammate, who then sets up their own account from the sign-in page
  await p.goto(APP + "/settings");
  await p.fill('input[name="full_name"]', "Shivam (test)");
  await p.fill('input[name="email"]', "newbie@insixti.com");
  await p.click('form:has(input[name="full_name"]) button:has-text("Add")');
  await p.waitForSelector("text=Setup code for Shivam (test)");
  const code = (await p.textContent("body")).match(/Setup code for Shivam \(test\): ([A-Z0-9]{4}-[A-Z0-9]{4})/)[1];
  assert(Boolean(code), "admin sees a one-time setup code");
  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto(APP + "/companies");
  await fresh.waitForURL(/\/login/);
  await fresh.waitForLoadState("networkidle");
  await fresh.fill('input[name="email"]', "newbie@insixti.com");
  await fresh.fill('input[name="password"]', "wrong-password");
  await fresh.click('button:has-text("Sign in")');
  await fresh.waitForSelector("text=Wrong email or password");
  await fresh.click("button:has-text(\"Set up my account\")");
  await fresh.fill('input[name="email"]', "newbie@insixti.com");
  await fresh.fill('input[name="code"]', "AAAA-BBBB");
  await fresh.fill('input[name="password"]', "my-own-pass-1");
  await fresh.fill('input[name="confirm"]', "my-own-pass-1");
  await fresh.click('button:has-text("Set up my account")');
  await fresh.waitForSelector("text=don't match, or the code has expired");
  assert(true, "wrong setup code rejected");
  await fresh.fill('input[name="code"]', code.toLowerCase());
  await fresh.fill('input[name="password"]', "my-own-pass-1");
  await fresh.fill('input[name="confirm"]', "my-own-pass-1");
  await fresh.click('button:has-text("Set up my account")');
  await fresh.waitForURL(/\/companies/);
  assert((await fresh.textContent("body")).includes("Shivam (test)"), "invited member sets up account and lands in the CRM");
  // Someone not on the team cannot create an account
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(APP + "/login", { waitUntil: "networkidle" });
  await stranger.click("button:has-text(\"Set up my account\")");
  await stranger.fill('input[name="email"]', "random@insixti.com");
  await stranger.fill('input[name="code"]', code);
  await stranger.fill('input[name="password"]', "whatever-123");
  await stranger.fill('input[name="confirm"]', "whatever-123");
  await stranger.click('button:has-text("Set up my account")');
  await stranger.waitForSelector("text=don't match, or the code has expired");
  assert(true, "uninvited email cannot set up an account");
  // Admin resets the newbie's password; the new one works
  const row = p.locator("li", { hasText: "newbie@insixti.com" });
  await row.locator("text=Set password").click();
  await row.locator('input[name="password"]').fill("reset-pass-99");
  await row.locator('button:has-text("Save")').click();
  await p.waitForSelector("text=Password set.");
  await fresh.context().clearCookies();
  await fresh.goto(APP + "/login", { waitUntil: "networkidle" });
  await fresh.fill('input[name="email"]', "newbie@insixti.com");
  await fresh.fill('input[name="password"]', "reset-pass-99");
  await fresh.click('button:has-text("Sign in")');
  await fresh.waitForURL(/\/companies/);
  assert(true, "admin password reset works");
  await fresh.screenshot({ path: SHOTS + "/11-after-login.png" });

  // Rep: sees data, cannot edit settings
  const r = await pageAs("rep@insixti.com", { width: 390, height: 844 });
  await r.goto(APP + "/companies");
  assert((await r.textContent("body")).includes("Nobero"), "rep sees all brands");
  await r.screenshot({ path: SHOTS + "/07-mobile-list.png", fullPage: true });
  await r.goto(noberoUrl);
  await r.screenshot({ path: SHOTS + "/08-mobile-detail.png", fullPage: true });
  await r.goto(APP + "/settings");
  assert((await r.textContent("body")).includes("Only admins can change these.") && (await r.locator('input[placeholder="Add a value…"]').count()) === 0, "rep cannot edit settings");

  console.log("browser errors:", errors.length ? errors : "none");
  await browser.close();
  console.log("E2E PASSED");
})().catch((e) => { console.error(e); process.exit(1); });

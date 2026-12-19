-- Insixti Sales CRM: core schema
-- Records: companies (brands), contacts (+ phone numbers), deals, activities,
-- stage history, tasks and post-win onboarding. Editable dropdown lists live in `options`.

create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.team_role as enum ('admin', 'rep');

create type public.option_kind as enum (
  'city', 'parent_company', 'category', 'lead_source', 'lost_reason', 'segment'
);

create type public.deal_stage as enum (
  'research',           -- no POC found yet
  'to_contact',
  'attempting',         -- no conversation yet; attempts counted automatically
  'connected',          -- spoken to them, interest not clear yet
  'interested',         -- pitch deck or details sent
  'meeting_scheduled',
  'meeting_done',       -- meeting done / proposal sent
  'contract_sent',
  'won',
  'lost',
  'nurture'
);

create type public.inventory_model as enum ('stocked', 'made_to_order');
create type public.delivery_setup as enum ('none', 'third_party', 'own_quick_delivery');
create type public.fit_flag as enum ('good', 'too_small', 'not_suitable');
create type public.role_type as enum ('founder', 'ecommerce_head', 'operations', 'marketing', 'other');
create type public.phone_status as enum ('unverified', 'valid', 'wrong', 'incoming_off', 'customer_care', 'left_company');
create type public.service_type as enum ('delivery_60_min', 'delivery_3_hour', 'warehousing_only', 'full_fulfilment');
create type public.no_answer_flag as enum ('needs_new_poc', 'switch_channel');
create type public.activity_type as enum ('call', 'whatsapp', 'email', 'instagram_dm', 'linkedin', 'meeting', 'note');
create type public.activity_outcome as enum (
  'connected', 'no_answer', 'busy', 'switched_off', 'wrong_number',
  'sent', 'replied', 'no_reply', 'meeting_held', 'meeting_no_show'
);
create type public.step_status as enum ('not_started', 'in_progress', 'done', 'blocked');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- "Snitch Official " -> "snitchofficial"; used for exact duplicate checks on brand names.
create or replace function public.norm_name(p text) returns text
language sql immutable as $$
  select nullif(regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', '', 'g'), '')
$$;

-- "https://www.Snitch.co.in/shop" -> "snitch.co.in"
create or replace function public.norm_domain(p text) returns text
language sql immutable as $$
  select nullif(
    regexp_replace(
      regexp_replace(lower(trim(coalesce(p, ''))), '^[a-z]+://', ''),
      '^www\.|[/?#].*$', '', 'g'),
    '')
$$;

-- "https://instagram.com/Snitch.co.in/" or "@Snitch.co.in" -> "snitch.co.in"
create or replace function public.norm_instagram(p text) returns text
language sql immutable as $$
  select nullif(
    regexp_replace(
      regexp_replace(lower(trim(coalesce(p, ''))), '^(https?://)?(www\.)?instagram\.com/', ''),
      '^@|[/?#].*$', '', 'g'),
    '')
$$;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Team (only listed, active people can use the CRM)
-- ---------------------------------------------------------------------------
create table public.team_members (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  full_name   text not null,
  role        public.team_role not null default 'rep',
  active      boolean not null default true,
  user_id     uuid unique references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index team_members_email_key on public.team_members (lower(email));
create trigger team_members_updated before update on public.team_members
  for each row execute function public.set_updated_at();

-- Link a team member row to the auth user when they first sign in.
create or replace function public.link_team_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.team_members set user_id = new.id
   where lower(email) = lower(new.email) and user_id is null;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.link_team_member();

create or replace function public.current_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.team_members where user_id = auth.uid() and active
$$;

create or replace function public.is_team_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where user_id = auth.uid() and active)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where user_id = auth.uid() and active and role = 'admin')
$$;

-- ---------------------------------------------------------------------------
-- Editable dropdown lists
-- ---------------------------------------------------------------------------
create table public.options (
  id          uuid primary key default gen_random_uuid(),
  kind        public.option_kind not null,
  label       text not null check (btrim(label) <> ''),
  sort_order  int not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
-- "BANGLORE" and "Banglore " are the same city.
create unique index options_kind_label_key on public.options (kind, public.norm_name(label));

-- Lost reasons used by automations are looked up by code, not by label.
alter table public.options add column code text;
create unique index options_kind_code_key on public.options (kind, code) where code is not null;

-- ---------------------------------------------------------------------------
-- Companies (one per brand)
-- ---------------------------------------------------------------------------
create table public.companies (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null check (btrim(name) <> ''),
  name_key              text generated always as (public.norm_name(name)) stored,
  website               text,
  website_domain        text generated always as (public.norm_domain(website)) stored,
  instagram_handle      text,
  instagram_key         text generated always as (public.norm_instagram(instagram_handle)) stored,
  follower_count        integer check (follower_count >= 0),
  followers_updated_at  date,
  parent_company_id     uuid references public.options (id),
  city_id               uuid references public.options (id),
  category_id           uuid references public.options (id),
  segment_id            uuid references public.options (id),
  lead_source_id        uuid references public.options (id),
  inventory_model       public.inventory_model,
  delivery_setup        public.delivery_setup,
  fit_flag              public.fit_flag,
  notes                 text,
  import_ref            text,
  created_by            uuid references public.team_members (id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create unique index companies_name_key on public.companies (name_key);
create unique index companies_domain_key on public.companies (website_domain) where website_domain is not null;
create unique index companies_instagram_key on public.companies (instagram_key) where instagram_key is not null;
create index companies_name_trgm on public.companies using gin (name_key gin_trgm_ops);
create trigger companies_updated before update on public.companies
  for each row execute function public.set_updated_at();

-- Cities a brand wants served ("reach out once we're live in Mumbai").
create table public.company_served_cities (
  company_id  uuid not null references public.companies (id) on delete cascade,
  city_id     uuid not null references public.options (id),
  primary key (company_id, city_id)
);

-- ---------------------------------------------------------------------------
-- Contacts
-- ---------------------------------------------------------------------------
create table public.contacts (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  full_name       text not null check (btrim(full_name) <> ''),
  designation     text,
  role_type       public.role_type,
  email           text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  has_whatsapp    boolean,
  left_company    boolean not null default false,
  lead_source_id  uuid references public.options (id),
  notes           text,
  import_ref      text,
  created_by      uuid references public.team_members (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index contacts_company_idx on public.contacts (company_id);
create unique index contacts_email_key on public.contacts (lower(email)) where email is not null;
create trigger contacts_updated before update on public.contacts
  for each row execute function public.set_updated_at();

-- One contact can have several numbers; each number is stored once in E.164 (+919876543210).
create table public.contact_phones (
  id          uuid primary key default gen_random_uuid(),
  contact_id  uuid not null references public.contacts (id) on delete cascade,
  phone_e164  text not null check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  status      public.phone_status not null default 'unverified',
  is_primary  boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index contact_phones_number_key on public.contact_phones (phone_e164);
create index contact_phones_contact_idx on public.contact_phones (contact_id);

-- ---------------------------------------------------------------------------
-- Deals (one open deal per brand)
-- ---------------------------------------------------------------------------
create table public.deals (
  id                       uuid primary key default gen_random_uuid(),
  company_id               uuid not null references public.companies (id) on delete cascade,
  owner_id                 uuid not null references public.team_members (id),
  primary_contact_id       uuid references public.contacts (id) on delete set null,
  stage                    public.deal_stage not null default 'research',
  next_step                text,
  next_follow_up           date,
  service_interest         public.service_type[] not null default '{}',
  quoted_price_per_order   numeric(10, 2) check (quoted_price_per_order >= 0),
  expected_monthly_orders  integer check (expected_monthly_orders >= 0),
  -- Monthly value in INR: price per order x expected monthly orders.
  deal_value               numeric(14, 2) generated always as (quoted_price_per_order * expected_monthly_orders) stored,
  lost_reason_id           uuid references public.options (id),
  lost_note                text,
  revisit_date             date,
  attempt_count            integer not null default 0 check (attempt_count >= 0),
  no_answer_flag           public.no_answer_flag,
  stage_changed_at         timestamptz not null default now(),
  closed_at                timestamptz,
  import_ref               text,
  created_by               uuid references public.team_members (id),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),

  constraint deals_lost_needs_reason
    check (stage <> 'lost' or lost_reason_id is not null),
  constraint deals_nurture_needs_revisit
    check (stage <> 'nurture' or revisit_date is not null),
  constraint deals_open_needs_next_step
    check (stage in ('won', 'lost', 'nurture')
           or (nullif(btrim(next_step), '') is not null and next_follow_up is not null))
);
create unique index deals_one_open_per_company
  on public.deals (company_id) where stage not in ('won', 'lost');
create index deals_owner_follow_up_idx on public.deals (owner_id, next_follow_up);
create index deals_stage_idx on public.deals (stage);
create trigger deals_updated before update on public.deals
  for each row execute function public.set_updated_at();

create table public.deal_stage_history (
  id          bigint generated always as identity primary key,
  deal_id     uuid not null references public.deals (id) on delete cascade,
  from_stage  public.deal_stage,
  to_stage    public.deal_stage not null,
  changed_by  uuid references public.team_members (id),
  changed_at  timestamptz not null default now()
);
create index deal_stage_history_deal_idx on public.deal_stage_history (deal_id, changed_at);

create or replace function public.track_deal_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    new.stage_changed_at := now();
    new.closed_at := case when new.stage in ('won', 'lost') then now() else null end;
    if new.stage not in ('to_contact', 'attempting') then
      new.no_answer_flag := null;
    end if;
  end if;
  return new;
end $$;
create trigger deals_track_stage before insert or update of stage on public.deals
  for each row execute function public.track_deal_stage();

create or replace function public.log_deal_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    insert into public.deal_stage_history (deal_id, from_stage, to_stage, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.stage end, new.stage, public.current_member_id());
  end if;
  return null;
end $$;
create trigger deals_log_stage after insert or update of stage on public.deals
  for each row execute function public.log_deal_stage();

-- ---------------------------------------------------------------------------
-- Activities (every call, WhatsApp, email, DM and meeting)
-- ---------------------------------------------------------------------------
create table public.activities (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  deal_id      uuid references public.deals (id) on delete set null,
  contact_id   uuid references public.contacts (id) on delete set null,
  type         public.activity_type not null,
  outcome      public.activity_outcome,
  notes        text,
  occurred_at  timestamptz not null default now(),
  rep_id       uuid references public.team_members (id),
  rep_name     text,           -- for imported history by people who are not CRM users
  source       text not null default 'manual' check (source in ('manual', 'import', 'gmail', 'calendar')),
  external_id  text,
  created_at   timestamptz not null default now()
);
create index activities_company_idx on public.activities (company_id, occurred_at desc);
create index activities_deal_idx on public.activities (deal_id, occurred_at desc);
create unique index activities_external_key on public.activities (source, external_id) where external_id is not null;

-- ---------------------------------------------------------------------------
-- Tasks (follow-ups created by people or automations)
-- ---------------------------------------------------------------------------
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid references public.companies (id) on delete cascade,
  deal_id      uuid references public.deals (id) on delete cascade,
  assignee_id  uuid not null references public.team_members (id),
  title        text not null check (btrim(title) <> ''),
  kind         text not null default 'manual' check (kind in ('manual', 'no_answer', 'nurture_reopen', 'onboarding')),
  due_date     date not null default current_date,
  done_at      timestamptz,
  created_by   uuid references public.team_members (id),
  created_at   timestamptz not null default now()
);
create index tasks_assignee_due_idx on public.tasks (assignee_id, due_date) where done_at is null;

-- ---------------------------------------------------------------------------
-- Attempt counting: no-answer calls/WhatsApps move a deal to Attempting and
-- count up; after 3 the deal is flagged and a follow-up task is created.
-- A connected call moves it to Connected and clears the count.
-- ---------------------------------------------------------------------------
create or replace function public.apply_activity_to_deal() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  d public.deals%rowtype;
  phone_problem boolean;
begin
  if new.deal_id is null or new.type not in ('call', 'whatsapp') or new.source = 'import' then
    return null;
  end if;
  select * into d from public.deals where id = new.deal_id for update;
  if not found or d.stage not in ('research', 'to_contact', 'attempting') then
    return null;
  end if;

  if new.outcome in ('no_answer', 'busy', 'switched_off', 'no_reply', 'wrong_number') then
    d.attempt_count := d.attempt_count + 1;
    if d.attempt_count >= 3 and d.no_answer_flag is null then
      -- Wrong/dead numbers point to finding a new POC; plain no-answers to switching channel.
      select exists (
        select 1 from public.contact_phones p
        join public.contacts c on c.id = p.contact_id
        where c.company_id = d.company_id and p.status in ('wrong', 'incoming_off', 'customer_care', 'left_company')
      ) or new.outcome = 'wrong_number' into phone_problem;
      d.no_answer_flag := case when phone_problem then 'needs_new_poc' else 'switch_channel' end;
      insert into public.tasks (company_id, deal_id, assignee_id, title, kind, due_date)
      values (d.company_id, d.id, d.owner_id,
              case when phone_problem then 'Find a new POC (3+ unanswered attempts)'
                   else 'Try DM or email instead (3+ unanswered attempts)' end,
              'no_answer', current_date);
    end if;
    update public.deals
       set stage = 'attempting', attempt_count = d.attempt_count, no_answer_flag = d.no_answer_flag
     where id = d.id;
  elsif new.outcome in ('connected', 'replied') then
    update public.deals set stage = 'connected', attempt_count = 0, no_answer_flag = null
     where id = d.id;
  end if;
  return null;
end $$;
create trigger activities_apply after insert on public.activities
  for each row execute function public.apply_activity_to_deal();

-- ---------------------------------------------------------------------------
-- Onboarding after a deal is won
-- ---------------------------------------------------------------------------
create table public.onboardings (
  deal_id               uuid primary key references public.deals (id) on delete cascade,
  document_signing      public.step_status not null default 'not_started',
  tech_integration      public.step_status not null default 'not_started',
  coming_soon_website   public.step_status not null default 'not_started',
  inventory_onboarding  public.step_status not null default 'not_started',
  brand_affiliation     public.step_status not null default 'not_started',
  signed_date           date,
  commercials           text,          -- e.g. "70 and 140" (₹ per order for each service)
  domain_name           text,
  dead_for_now          boolean not null default false,
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create trigger onboardings_updated before update on public.onboardings
  for each row execute function public.set_updated_at();

create or replace function public.start_onboarding() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage = 'won' and (tg_op = 'INSERT' or old.stage is distinct from 'won') then
    insert into public.onboardings (deal_id, commercials)
    values (new.id, case when new.quoted_price_per_order is not null
                         then new.quoted_price_per_order::text end)
    on conflict (deal_id) do nothing;
  end if;
  return null;
end $$;
create trigger deals_start_onboarding after insert or update of stage on public.deals
  for each row execute function public.start_onboarding();

-- ---------------------------------------------------------------------------
-- Duplicate check used by the forms before saving.
-- Exact matches (name, website domain, Instagram handle, phone) are blocked by
-- unique indexes; this function also returns similar brand names as warnings.
-- ---------------------------------------------------------------------------
create or replace function public.find_duplicates(
  p_name text default null,
  p_website text default null,
  p_instagram text default null,
  p_phones text[] default null,
  p_exclude_company uuid default null
) returns table (
  match_field   text,     -- name | website | instagram | phone
  match_type    text,     -- exact | similar
  company_id    uuid,
  company_name  text,
  owner_name    text,
  detail        text
)
language sql stable security invoker set search_path = public as $$
  with owner as (
    select d.company_id, t.full_name
      from public.deals d join public.team_members t on t.id = d.owner_id
     where d.stage not in ('won', 'lost')
  )
  select 'name', case when c.name_key = public.norm_name(p_name) then 'exact' else 'similar' end,
         c.id, c.name, o.full_name, null
    from public.companies c left join owner o on o.company_id = c.id
   where public.norm_name(p_name) is not null
     and (c.name_key = public.norm_name(p_name)
          or similarity(c.name_key, public.norm_name(p_name)) >= 0.45
          -- one name contains the other: "Snitch" vs "Snitch Official"
          or (least(length(c.name_key), length(public.norm_name(p_name))) >= 4
              and (c.name_key like '%' || public.norm_name(p_name) || '%'
                   or public.norm_name(p_name) like '%' || c.name_key || '%')))
     and c.id is distinct from p_exclude_company
  union all
  select 'website', 'exact', c.id, c.name, o.full_name, c.website_domain
    from public.companies c left join owner o on o.company_id = c.id
   where public.norm_domain(p_website) is not null and c.website_domain = public.norm_domain(p_website)
     and c.id is distinct from p_exclude_company
  union all
  select 'instagram', 'exact', c.id, c.name, o.full_name, c.instagram_key
    from public.companies c left join owner o on o.company_id = c.id
   where public.norm_instagram(p_instagram) is not null and c.instagram_key = public.norm_instagram(p_instagram)
     and c.id is distinct from p_exclude_company
  union all
  select 'phone', 'exact', c.id, c.name, o.full_name, ct.full_name || ' · ' || p.phone_e164
    from public.contact_phones p
    join public.contacts ct on ct.id = p.contact_id
    join public.companies c on c.id = ct.company_id
    left join owner o on o.company_id = c.id
   where p_phones is not null and p.phone_e164 = any (p_phones)
$$;

-- ---------------------------------------------------------------------------
-- Row level security: every active team member can read and edit everything;
-- only admins delete records or change the team and dropdown lists.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['companies', 'company_served_cities', 'contacts', 'contact_phones',
                           'deals', 'activities', 'tasks', 'onboardings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s read" on public.%1$I for select to authenticated using (public.is_team_member())', t);
    execute format('create policy "%1$s insert" on public.%1$I for insert to authenticated with check (public.is_team_member())', t);
    execute format('create policy "%1$s update" on public.%1$I for update to authenticated using (public.is_team_member()) with check (public.is_team_member())', t);
    execute format('create policy "%1$s delete" on public.%1$I for delete to authenticated using (public.is_admin())', t);
  end loop;
end $$;

-- Removing a wanted city or a phone number is ordinary editing, not deleting a record.
create policy "company_served_cities member delete" on public.company_served_cities
  for delete to authenticated using (public.is_team_member());
create policy "contact_phones member delete" on public.contact_phones
  for delete to authenticated using (public.is_team_member());

alter table public.deal_stage_history enable row level security;
create policy "deal_stage_history read" on public.deal_stage_history
  for select to authenticated using (public.is_team_member());

alter table public.team_members enable row level security;
create policy "team read" on public.team_members
  for select to authenticated using (public.is_team_member());
create policy "team admin write" on public.team_members
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.options enable row level security;
create policy "options read" on public.options
  for select to authenticated using (public.is_team_member());
create policy "options admin write" on public.options
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

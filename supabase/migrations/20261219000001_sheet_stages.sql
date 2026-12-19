-- Pipeline stages now match the team's sheet statuses:
-- Research (POC not found) · New · DNP · Wrong number · Disconnected · Connected ·
-- Interested · Meeting fixed · Closed (won) · Not interested (lost, with a reason).
-- Logging a call sets DNP / Wrong number / Disconnected / Connected automatically.

-- Things that depend on deals.stage have to come off while the type changes.
drop trigger deals_track_stage on public.deals;
drop trigger deals_log_stage on public.deals;
drop trigger deals_start_onboarding on public.deals;
drop index public.deals_one_open_per_company;
drop index public.deals_stage_idx;
alter table public.deals
  drop constraint deals_lost_needs_reason,
  drop constraint deals_nurture_needs_revisit,
  drop constraint deals_open_needs_next_step,
  alter column stage drop default;

alter type public.deal_stage rename to deal_stage_old;
create type public.deal_stage as enum (
  'research',           -- no POC found yet
  'to_contact',         -- shown as "New": POC found, not called yet
  'dnp',                -- did not pick up
  'wrong_number',
  'disconnected',       -- number switched off / not reachable
  'connected',
  'interested',
  'meeting_scheduled',  -- shown as "Meeting fixed"
  'won',                -- shown as "Closed"
  'lost'                -- shown as "Not interested"; needs a reason, revisit date optional
);

create or replace function pg_temp.map_stage(s text) returns public.deal_stage
language sql immutable as $$
  select (case s
    when 'attempting' then 'dnp'
    when 'meeting_done' then 'meeting_scheduled'
    when 'contract_sent' then 'meeting_scheduled'
    when 'nurture' then 'lost'
    else s end)::public.deal_stage
$$;

-- Old nurture deals become "Not interested" with reason "Not interested now" and keep their revisit date.
update public.deals set lost_reason_id = (select id from public.options where kind = 'lost_reason' and code = 'not_interested')
 where stage::text = 'nurture' and lost_reason_id is null;

alter table public.deals alter column stage type public.deal_stage using pg_temp.map_stage(stage::text);
alter table public.deals alter column stage set default 'research';
alter table public.deal_stage_history
  alter column from_stage type public.deal_stage using pg_temp.map_stage(from_stage::text),
  alter column to_stage type public.deal_stage using pg_temp.map_stage(to_stage::text);
drop type public.deal_stage_old;

alter table public.deals
  add constraint deals_lost_needs_reason check (stage <> 'lost' or lost_reason_id is not null),
  add constraint deals_open_needs_next_step check (
    stage in ('won', 'lost') or (nullif(btrim(next_step), '') is not null and next_follow_up is not null));
create unique index deals_one_open_per_company on public.deals (company_id) where stage not in ('won', 'lost');
create index deals_stage_idx on public.deals (stage);

create or replace function public.track_deal_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    new.stage_changed_at := now();
    new.closed_at := case when new.stage in ('won', 'lost') then now() else null end;
    if new.stage not in ('to_contact', 'dnp', 'wrong_number', 'disconnected') then
      new.no_answer_flag := null;
    end if;
  end if;
  return new;
end $$;

-- Call / WhatsApp results move the deal: no answer, busy or no reply -> DNP; wrong number -> Wrong number;
-- switched off -> Disconnected. Each counts as an attempt; after 3 the deal is flagged and a task is made.
-- Connected or replied -> Connected and the count resets.
create or replace function public.apply_activity_to_deal() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  d public.deals%rowtype;
  next_stage public.deal_stage;
  phone_problem boolean;
begin
  if new.deal_id is null or new.type not in ('call', 'whatsapp') or new.source = 'import' then
    return null;
  end if;
  select * into d from public.deals where id = new.deal_id for update;
  if not found or d.stage not in ('research', 'to_contact', 'dnp', 'wrong_number', 'disconnected') then
    return null;
  end if;

  next_stage := case
    when new.outcome in ('no_answer', 'busy', 'no_reply') then 'dnp'
    when new.outcome = 'wrong_number' then 'wrong_number'
    when new.outcome = 'switched_off' then 'disconnected'
  end;

  if next_stage is not null then
    d.attempt_count := d.attempt_count + 1;
    if d.attempt_count >= 3 and d.no_answer_flag is null then
      select next_stage in ('wrong_number', 'disconnected') or exists (
        select 1 from public.contact_phones p
        join public.contacts c on c.id = p.contact_id
        where c.company_id = d.company_id and p.status in ('wrong', 'incoming_off', 'customer_care', 'left_company')
      ) into phone_problem;
      d.no_answer_flag := case when phone_problem then 'needs_new_poc' else 'switch_channel' end;
      insert into public.tasks (company_id, deal_id, assignee_id, title, kind, due_date)
      values (d.company_id, d.id, d.owner_id,
              case when phone_problem then 'Find a new POC (3+ unanswered attempts)'
                   else 'Try DM or email instead (3+ unanswered attempts)' end,
              'no_answer', current_date);
    end if;
    update public.deals
       set stage = next_stage, attempt_count = d.attempt_count, no_answer_flag = d.no_answer_flag
     where id = d.id;
  elsif new.outcome in ('connected', 'replied') then
    update public.deals set stage = 'connected', attempt_count = 0, no_answer_flag = null
     where id = d.id;
  end if;
  return null;
end $$;

create trigger deals_track_stage before insert or update of stage on public.deals
  for each row execute function public.track_deal_stage();
create trigger deals_log_stage after insert or update of stage on public.deals
  for each row execute function public.log_deal_stage();
create trigger deals_start_onboarding after insert or update of stage on public.deals
  for each row execute function public.start_onboarding();

-- Replacing functions resets their grants; keep them off the public API.
revoke execute on function public.track_deal_stage() from public, anon, authenticated;
revoke execute on function public.apply_activity_to_deal() from public, anon, authenticated;

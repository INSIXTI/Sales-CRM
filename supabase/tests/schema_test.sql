-- Behaviour tests for the core schema. Run with scripts/test-db.sh.
\set ON_ERROR_STOP on
grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;
grant all on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'admin@insixti.com');
insert into public.team_members (email, full_name, role) values
  ('Admin@insixti.com', 'Admin One', 'admin'),
  ('rep@insixti.com', 'Rep Two', 'rep'),
  ('gone@insixti.com', 'Former Rep', 'rep');
update public.team_members set active = false where email = 'gone@insixti.com';
-- Users who sign in after being added get linked by email (case-insensitive).
insert into auth.users values ('00000000-0000-0000-0000-00000000000b', 'rep@insixti.com');
insert into auth.users values ('00000000-0000-0000-0000-00000000000c', 'stranger@gmail.com');
update public.team_members set user_id = '00000000-0000-0000-0000-00000000000a' where email = 'Admin@insixti.com';

create function pg_temp.expect_error(sql text, fragment text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'expected error containing "%" but statement succeeded: %', fragment, sql;
exception when others then
  if position(fragment in sqlerrm) = 0 and position(fragment in coalesce(sqlstate, '')) = 0 then
    raise exception 'expected error containing "%", got: %', fragment, sqlerrm;
  end if;
end $$;

create function pg_temp.assert(ok boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'assertion failed: %', msg; end if;
end $$;

select pg_temp.assert((select user_id from team_members where email = 'rep@insixti.com') = '00000000-0000-0000-0000-00000000000b', 'rep linked on sign-in');

-- ---- normalisation
select pg_temp.assert(norm_name('  Snitch Official ') = 'snitchofficial', 'norm_name');
select pg_temp.assert(norm_domain('https://www.Snitch.co.in/shop?x=1') = 'snitch.co.in', 'norm_domain');
select pg_temp.assert(norm_instagram('https://instagram.com/Snitch.co.in/') = 'snitch.co.in', 'norm_instagram url');
select pg_temp.assert(norm_instagram('@snitch.co.in') = 'snitch.co.in', 'norm_instagram at');

-- ---- options: "BANGLORE" vs "Banglore " cannot both exist
select pg_temp.expect_error($$insert into options (kind, label) values ('city', 'BANGALORE ')$$, 'options_kind_label_key');

-- ---- companies: exact duplicates blocked
insert into companies (name, website, instagram_handle) values ('Snitch', 'https://snitch.co.in', '@snitch.co.in');
select pg_temp.expect_error($$insert into companies (name) values ('SNITCH ')$$, 'companies_name_key');
select pg_temp.expect_error($$insert into companies (name, website) values ('Other', 'www.snitch.co.in/')$$, 'companies_domain_key');
select pg_temp.expect_error($$insert into companies (name, instagram_handle) values ('Other2', 'instagram.com/Snitch.co.in')$$, 'companies_instagram_key');

-- ---- contacts and phones
insert into contacts (company_id, full_name, designation)
  select id, 'Devender Singh', 'Head of Operations' from companies where name = 'Snitch';
insert into contact_phones (contact_id, phone_e164, is_primary)
  select id, '+918283840847', true from contacts where full_name = 'Devender Singh';
select pg_temp.expect_error($$insert into contact_phones (contact_id, phone_e164) select id, '+918283840847' from contacts limit 1$$, 'contact_phones_number_key');
select pg_temp.expect_error($$insert into contact_phones (contact_id, phone_e164) select id, '98283 840847' from contacts limit 1$$, 'contact_phones_phone_e164_check');

-- ---- similar-name warning and duplicate lookup
select pg_temp.assert(exists (select 1 from find_duplicates(p_name => 'Snitch Official') where match_type = 'similar'), 'similar name found');
select pg_temp.assert(exists (select 1 from find_duplicates(p_name => 'snitch') where match_type = 'exact'), 'exact name found');
select pg_temp.assert(exists (select 1 from find_duplicates(p_phones => array['+918283840847']) where match_field = 'phone'), 'phone dup found');
select pg_temp.assert(not exists (select 1 from find_duplicates(p_name => 'Zivame')), 'no false positive');

-- ---- deals: required fields
select pg_temp.expect_error($$insert into deals (company_id, owner_id, stage) select c.id, t.id, 'to_contact' from companies c, team_members t where t.role='admin' limit 1$$, 'deals_open_needs_next_step');
insert into deals (company_id, owner_id, stage, next_step, next_follow_up, quoted_price_per_order, expected_monthly_orders)
  select c.id, t.id, 'to_contact', 'Call ops head', current_date, 140, 2000
    from companies c, team_members t where c.name = 'Snitch' and t.role = 'admin';
select pg_temp.assert((select deal_value from deals) = 280000, 'deal value = price x orders');
select pg_temp.expect_error($$insert into deals (company_id, owner_id, stage, next_step, next_follow_up) select c.id, t.id, 'research', 'x', current_date from companies c, team_members t where c.name='Snitch' and t.role='admin'$$, 'deals_one_open_per_company');
select pg_temp.expect_error($$update deals set stage = 'lost'$$, 'deals_lost_needs_reason');
select pg_temp.expect_error($$insert into deals (company_id, stage, next_step, next_follow_up) select id, 'research', 'x', current_date from companies limit 1$$, 'owner_id');

-- ---- attempt counting via activities
insert into activities (company_id, deal_id, type, outcome) select company_id, id, 'call', 'no_answer' from deals;
select pg_temp.assert((select stage = 'dnp' and attempt_count = 1 from deals), 'first no-answer -> DNP, 1');
insert into activities (company_id, deal_id, type, outcome) select company_id, id, 'whatsapp', 'no_reply' from deals;
insert into activities (company_id, deal_id, type, outcome) select company_id, id, 'call', 'busy' from deals;
select pg_temp.assert((select attempt_count = 3 and no_answer_flag = 'switch_channel' from deals), '3 attempts -> switch channel flag');
select pg_temp.assert((select count(*) = 1 from tasks where kind = 'no_answer'), 'no-answer task created');
insert into activities (company_id, deal_id, type, outcome) select company_id, id, 'call', 'no_answer' from deals;
select pg_temp.assert((select count(*) = 1 from tasks where kind = 'no_answer'), 'task not duplicated');
-- imported history never changes deals
insert into activities (company_id, deal_id, type, outcome, source) select company_id, id, 'call', 'connected', 'import' from deals;
select pg_temp.assert((select stage = 'dnp' from deals), 'import activity ignored');
insert into activities (company_id, deal_id, type, outcome) select company_id, id, 'call', 'connected' from deals;
select pg_temp.assert((select stage = 'connected' and attempt_count = 0 and no_answer_flag is null from deals), 'connect resets');

-- ---- wrong number / switched off set their own stages
insert into companies (name) values ('Libas');
insert into deals (company_id, owner_id, stage, next_step, next_follow_up)
  select c.id, t.id, 'to_contact', 'Call', current_date from companies c, team_members t where c.name = 'Libas' and t.role = 'admin';
insert into activities (company_id, deal_id, type, outcome) select d.company_id, d.id, 'call', 'wrong_number' from deals d join companies c on c.id = d.company_id where c.name = 'Libas';
select pg_temp.assert((select stage = 'wrong_number' from deals d join companies c on c.id = d.company_id where c.name = 'Libas'), 'wrong number -> Wrong number stage');
insert into activities (company_id, deal_id, type, outcome) select d.company_id, d.id, 'call', 'switched_off' from deals d join companies c on c.id = d.company_id where c.name = 'Libas';
insert into activities (company_id, deal_id, type, outcome) select d.company_id, d.id, 'call', 'switched_off' from deals d join companies c on c.id = d.company_id where c.name = 'Libas';
select pg_temp.assert((select stage = 'disconnected' and no_answer_flag = 'needs_new_poc' from deals d join companies c on c.id = d.company_id where c.name = 'Libas'), 'switched off -> Disconnected, 3rd -> new POC');

-- ---- needs-new-POC when numbers are bad
insert into companies (name) values ('Okhai');
insert into contacts (company_id, full_name) select id, 'Krupa Shah' from companies where name = 'Okhai';
insert into contact_phones (contact_id, phone_e164, status) select id, '+919723166333', 'incoming_off' from contacts where full_name = 'Krupa Shah';
insert into deals (company_id, owner_id, stage, next_step, next_follow_up)
  select c.id, t.id, 'to_contact', 'Call', current_date from companies c, team_members t where c.name = 'Okhai' and t.role = 'rep' and t.active;
insert into activities (company_id, deal_id, type, outcome)
  select d.company_id, d.id, 'call', 'no_answer' from deals d join companies c on c.id = d.company_id, generate_series(1, 3) where c.name = 'Okhai';
select pg_temp.assert((select no_answer_flag = 'needs_new_poc' from deals d join companies c on c.id = d.company_id where c.name = 'Okhai'), 'bad numbers -> new POC');

-- ---- stage history, won -> onboarding, new deal allowed after close
select pg_temp.assert((select count(*) from deal_stage_history h join deals d on d.id = h.deal_id join companies c on c.id = d.company_id where c.name = 'Snitch') = 3, 'history: to_contact, dnp, connected');
update deals set stage = 'won' where company_id = (select id from companies where name = 'Snitch');
select pg_temp.assert((select closed_at is not null from deals where stage = 'won'), 'closed_at set');
select pg_temp.assert((select commercials = '140.00' from onboardings), 'onboarding created with commercials');
insert into deals (company_id, owner_id, stage, next_step, next_follow_up)
  select c.id, t.id, 'research', 'Upsell', current_date from companies c, team_members t where c.name = 'Snitch' and t.role = 'admin';
update deals set stage = 'lost', revisit_date = current_date + 30, lost_reason_id = (select id from options where code = 'not_interested') where stage = 'research';

-- ---- row level security
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select pg_temp.assert((select count(*) from companies) = 0, 'outsider sees nothing');
select pg_temp.expect_error($$insert into companies (name) values ('Hack')$$, 'row-level security');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select pg_temp.assert((select count(*) from companies) = 3, 'rep sees all companies');
insert into companies (name) values ('Rep Brand');
update companies set notes = 'edited by rep' where name = 'Okhai';
delete from companies where name = 'Rep Brand';
select pg_temp.assert((select count(*) from companies where name = 'Rep Brand') = 1, 'rep cannot delete');
select pg_temp.expect_error($$insert into options (kind, label) values ('city', 'Agra')$$, 'row-level security');
select pg_temp.assert((select count(*) from find_duplicates(p_name => 'okhai')) = 1, 'rep can run duplicate check');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into options (kind, label) values ('city', 'Agra');
delete from companies where name = 'Rep Brand';
select pg_temp.assert((select count(*) from companies where name = 'Rep Brand') = 0, 'admin can delete');
reset role;

-- ---- create_company_with_deal is atomic
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select create_company_with_deal(jsonb_build_object(
  'company', jsonb_build_object('name', 'Nobero', 'website', 'nobero.com', 'follower_count', 250000,
                                'city_id', (select id from options where kind = 'city' and label = 'Hyderabad'),
                                'served_city_ids', jsonb_build_array((select id from options where kind = 'city' and label = 'Mumbai'))),
  'contact', jsonb_build_object('full_name', 'Sreedhar Pogaku', 'designation', 'Head of Logistics', 'phones', jsonb_build_array('+919963902680', '+917500458838')),
  'deal', jsonb_build_object('owner_id', (select id from team_members where email = 'rep@insixti.com'), 'next_step', 'Email details', 'next_follow_up', current_date)));
select pg_temp.assert((select stage = 'to_contact' and primary_contact_id is not null from deals d join companies c on c.id = d.company_id where c.name = 'Nobero'), 'rpc deal to_contact with contact');
select pg_temp.assert((select count(*) = 2 from contact_phones p join contacts ct on ct.id = p.contact_id where ct.full_name = 'Sreedhar Pogaku'), 'rpc phones');
select pg_temp.assert((select created_by is not null from companies where name = 'Nobero'), 'created_by set');
-- a duplicate phone rolls back the whole thing
select pg_temp.expect_error($$select create_company_with_deal(jsonb_build_object(
  'company', jsonb_build_object('name', 'Brand New'),
  'contact', jsonb_build_object('full_name', 'X', 'phones', jsonb_build_array('+919963902680')),
  'deal', jsonb_build_object('owner_id', (select id from team_members where email = 'rep@insixti.com'), 'next_step', 'x', 'next_follow_up', current_date)))$$, 'contact_phones_number_key');
select pg_temp.assert(not exists (select 1 from companies where name = 'Brand New'), 'rolled back');
reset role;

select 'ALL SCHEMA TESTS PASSED' as result;

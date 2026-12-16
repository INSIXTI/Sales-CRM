-- Creates a brand with its first contact (optional) and its first deal in one transaction,
-- so a failed duplicate check never leaves half a record behind. Runs with the caller's
-- permissions, so row level security still applies.
create or replace function public.create_company_with_deal(payload jsonb)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  c jsonb := payload -> 'company';
  ct jsonb := payload -> 'contact';
  d jsonb := payload -> 'deal';
  me uuid := public.current_member_id();
  new_company uuid;
  new_contact uuid;
  phone text;
  first_phone boolean := true;
begin
  insert into public.companies (
    name, website, instagram_handle, follower_count, followers_updated_at,
    parent_company_id, city_id, category_id, segment_id, lead_source_id,
    inventory_model, delivery_setup, fit_flag, notes, created_by)
  values (
    btrim(c ->> 'name'), nullif(btrim(c ->> 'website'), ''), nullif(btrim(c ->> 'instagram_handle'), ''),
    (c ->> 'follower_count')::int,
    case when c ->> 'follower_count' is not null then current_date end,
    (c ->> 'parent_company_id')::uuid, (c ->> 'city_id')::uuid, (c ->> 'category_id')::uuid,
    (c ->> 'segment_id')::uuid, (c ->> 'lead_source_id')::uuid,
    (c ->> 'inventory_model')::public.inventory_model, (c ->> 'delivery_setup')::public.delivery_setup,
    (c ->> 'fit_flag')::public.fit_flag, nullif(btrim(c ->> 'notes'), ''), me)
  returning id into new_company;

  insert into public.company_served_cities (company_id, city_id)
  select new_company, x::uuid from jsonb_array_elements_text(coalesce(c -> 'served_city_ids', '[]')) x;

  if ct is not null and nullif(btrim(ct ->> 'full_name'), '') is not null then
    insert into public.contacts (company_id, full_name, designation, role_type, email, has_whatsapp, lead_source_id, created_by)
    values (new_company, btrim(ct ->> 'full_name'), nullif(btrim(ct ->> 'designation'), ''),
            (ct ->> 'role_type')::public.role_type, nullif(btrim(ct ->> 'email'), ''),
            (ct ->> 'has_whatsapp')::boolean, (ct ->> 'lead_source_id')::uuid, me)
    returning id into new_contact;

    for phone in select jsonb_array_elements_text(coalesce(ct -> 'phones', '[]')) loop
      insert into public.contact_phones (contact_id, phone_e164, is_primary)
      values (new_contact, phone, first_phone);
      first_phone := false;
    end loop;
  end if;

  insert into public.deals (company_id, owner_id, primary_contact_id, stage, next_step, next_follow_up, created_by)
  values (new_company, (d ->> 'owner_id')::uuid, new_contact,
          coalesce((d ->> 'stage')::public.deal_stage, case when new_contact is null then 'research'::public.deal_stage else 'to_contact'::public.deal_stage end),
          nullif(btrim(d ->> 'next_step'), ''), (d ->> 'next_follow_up')::date, me);

  return new_company;
end $$;

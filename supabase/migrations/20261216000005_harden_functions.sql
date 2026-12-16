-- Security hardening flagged by the Supabase advisor.

-- Pin search_path on the plain helper functions.
alter function public.norm_name(text) set search_path = public;
alter function public.norm_domain(text) set search_path = public;
alter function public.norm_instagram(text) set search_path = public;
alter function public.set_updated_at() set search_path = public;

-- Trigger functions are never called directly over the API.
do $$
declare f text;
begin
  foreach f in array array['apply_activity_to_deal()', 'link_team_member()', 'log_deal_stage()',
                           'start_onboarding()', 'track_deal_stage()']
  loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- Access helpers are used by row level security, so signed-in users keep them; visitors don't need them.
revoke execute on function public.current_member_id() from public, anon;
revoke execute on function public.is_team_member() from public, anon;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.current_member_id() to authenticated;
grant execute on function public.is_team_member() to authenticated;
grant execute on function public.is_admin() to authenticated;

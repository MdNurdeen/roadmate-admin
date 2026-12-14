-- RoadMate Admin Panel v1: server-side admin lock + read-only dashboard RPC.
-- Run ONCE in the Supabase SQL editor for project neardriver, before/with
-- publishing the roadmate-admin repo. Safe to re-run.
--
-- Security design:
--   * admin_allowlist holds the ONLY emails that may read admin data.
--     No client role can read or write it (RLS on, no policies, revoked).
--   * is_roadmate_admin() checks the signed-in user's email from the JWT
--     against the allowlist. SECURITY DEFINER so it can read the table.
--   * admin_dashboard() is the ONLY data path for the panel. It raises
--     'not an admin' for everyone else, so a non-admin driver who signs
--     in gets zero rows. No service-role/secret key is ever in the page.
--   * Read-only: this file creates no update/delete path for admin data.
--   * Chat message TEXT is never returned, only message counts.
--   * Exact request coordinates are never returned.

create table if not exists public.admin_allowlist (
  email text primary key,
  added_at timestamptz not null default now()
);
alter table public.admin_allowlist enable row level security;
revoke all on public.admin_allowlist from anon, authenticated;
-- No policies on purpose: only SECURITY DEFINER functions below touch it.

insert into public.admin_allowlist (email) values
  ('mohammednurdeen01@gmail.com'),
  ('nurankhe786@gmail.com')
on conflict (email) do nothing;

create or replace function public.is_roadmate_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admin_allowlist
     where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_roadmate_admin() from public, anon;
grant execute on function public.is_roadmate_admin() to authenticated;

create or replace function public.admin_dashboard()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_drivers jsonb;
  v_requests jsonb;
  v_reports jsonb;
  v_blocks jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not public.is_roadmate_admin() then raise exception 'not an admin'; end if;

  select coalesce(jsonb_agg(d order by d.created_at desc), '[]'::jsonb)
    into v_drivers
    from (
      select
        p.id,
        p.first_name as name,
        u.email,
        p.platform,
        p.vehicle as vehicle_legacy,
        v.make as vehicle_make,
        v.colour as vehicle_colour,
        v.plate as vehicle_plate,
        p.help_offered,
        p.verified,
        p.rating,
        p.helps_given,
        p.terms_version,
        p.terms_accepted_at,
        p.created_at,
        u.created_at as auth_created_at,
        u.last_sign_in_at,
        (pr.available = true
          and pr.updated_at > now() - interval '15 minutes') as live_now,
        pr.updated_at as presence_updated_at,
        (a.active = true
          and (a.expires_at is null or a.expires_at > now())
          and (a.paused_until is null or a.paused_until < now())) as alert_now,
        (select count(*) from public.help_requests r
          where r.requester_id = p.id) as requested_count,
        (select count(*) from public.help_requests r
          where r.helper_id = p.id and r.status = 'resolved') as completed_as_helper,
        (select count(*) from public.help_requests r
          where r.cancelled_by = p.id) as cancellations_by,
        (select count(*) from public.ratings rt
          where rt.ratee_id = p.id) as ratings_received,
        (select count(*) from public.reports rp
          where rp.reported_id = p.id) as reports_against,
        (select count(*) from public.reports rp
          where rp.reporter_id = p.id) as reports_made
      from public.profiles p
      left join auth.users u on u.id = p.id
      left join public.driver_vehicle v on v.driver_id = p.id
      left join public.presence pr on pr.driver_id = p.id
      left join public.alert_shifts a on a.driver_id = p.id
    ) d;

  select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb)
    into v_requests
    from (
      select
        hr.id,
        hr.help_type,
        hr.offer_amount,
        hr.note,
        hr.status,
        hr.created_at,
        hr.accepted_at,
        hr.closed_at,
        hr.reopened_at,
        hr.cancel_reason,
        hr.cancelled_by,
        cp.first_name as cancelled_by_name,
        cu.email as cancelled_by_email,
        case when hr.cancelled_by is null then null
             when hr.cancelled_by = hr.requester_id then 'requester'
             else 'helper' end as cancelled_by_role,
        hr.requester_id,
        rp.first_name as requester_name,
        ru.email as requester_email,
        hr.helper_id,
        hp.first_name as helper_name,
        hu.email as helper_email,
        (select count(*) from public.messages m
          where m.request_id = hr.id) as message_count,
        (select rt.stars from public.ratings rt
          where rt.request_id = hr.id and rt.rater_id = hr.requester_id)
          as stars_from_requester,
        (select rt.stars from public.ratings rt
          where rt.request_id = hr.id and rt.rater_id = hr.helper_id)
          as stars_from_helper,
        coalesce((
          select jsonb_agg(jsonb_build_object(
                   'driver_id', x.driver_id,
                   'name', xp.first_name,
                   'email', xu.email,
                   'reason', x.reason,
                   'created_at', x.created_at)
                 order by x.created_at)
            from public.request_exclusions x
            left join public.profiles xp on xp.id = x.driver_id
            left join auth.users xu on xu.id = x.driver_id
           where x.request_id = hr.id
        ), '[]'::jsonb) as helper_cancellations
      from public.help_requests hr
      left join public.profiles rp on rp.id = hr.requester_id
      left join auth.users ru on ru.id = hr.requester_id
      left join public.profiles hp on hp.id = hr.helper_id
      left join auth.users hu on hu.id = hr.helper_id
      left join public.profiles cp on cp.id = hr.cancelled_by
      left join auth.users cu on cu.id = hr.cancelled_by
    ) r;

  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb)
    into v_reports
    from (
      select
        rp.id, rp.reason, rp.note, rp.created_at, rp.request_id,
        rp.reporter_id, a.first_name as reporter_name, au.email as reporter_email,
        rp.reported_id, b.first_name as reported_name, bu.email as reported_email
      from public.reports rp
      left join public.profiles a on a.id = rp.reporter_id
      left join auth.users au on au.id = rp.reporter_id
      left join public.profiles b on b.id = rp.reported_id
      left join auth.users bu on bu.id = rp.reported_id
    ) x;

  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb)
    into v_blocks
    from (
      select
        bl.created_at,
        bl.blocker_id, a.first_name as blocker_name, au.email as blocker_email,
        bl.blocked_id, b.first_name as blocked_name, bu.email as blocked_email
      from public.blocks bl
      left join public.profiles a on a.id = bl.blocker_id
      left join auth.users au on au.id = bl.blocker_id
      left join public.profiles b on b.id = bl.blocked_id
      left join auth.users bu on bu.id = bl.blocked_id
    ) x;

  return jsonb_build_object(
    'generated_at', now(),
    'drivers', v_drivers,
    'requests', v_requests,
    'reports', v_reports,
    'blocks', v_blocks
  );
end $$;
revoke all on function public.admin_dashboard() from public, anon;
grant execute on function public.admin_dashboard() to authenticated;

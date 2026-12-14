-- =====================================================================
-- RoadMate admin panel v2 (Dec 2026)
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once. Needs the new app's SQL (v2, v3) first.
--
-- Every function here checks rm_is_admin() first and refuses everyone
-- else, so a normal user who calls them gets nothing. Admins are the
-- emails in admin_allowlist (plus anyone in the admins table).
-- Chat message text is never returned, only how many messages a job had.
-- =====================================================================

create or replace function public.rm_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.admins where user_id = auth.uid())
    or exists (select 1 from public.admin_allowlist
                where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))));
$$;
revoke all on function public.rm_is_admin() from public, anon;
grant execute on function public.rm_is_admin() to authenticated;

-- the app's own admin page uses is_admin(): let the allowlist in there too
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.rm_is_admin();
$$;

-- verified badge: service role or an admin
create or replace function public.guard_verified_flag()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.verified is distinct from old.verified
     and coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role','') <> 'service_role'
     and not public.rm_is_admin() then
    raise exception 'Only an admin can change verification status';
  end if;
  return new;
end $$;

create or replace function public.rm_admin_check()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.rm_is_admin() then raise exception 'Admins only.'; end if;
end $$;
revoke all on function public.rm_admin_check() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Who am I
-- ---------------------------------------------------------------------
create or replace function public.admin_me()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('admin', public.rm_is_admin(), 'email', auth.jwt() ->> 'email');
$$;
revoke all on function public.admin_me() from public, anon;
grant execute on function public.admin_me() to authenticated;

-- ---------------------------------------------------------------------
-- Live: open and active jobs, helpers online, live positions
-- ---------------------------------------------------------------------
create or replace function public.admin_live()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  perform public.rm_admin_check();
  select jsonb_build_object(
    'now', now(),
    'jobs', coalesce((select jsonb_agg(j order by j->>'created_at') from (
      select jsonb_build_object(
        'id', r.id, 'status', r.status, 'type', r.help_type, 'offer', r.offer_amount, 'note', r.note,
        'created_at', r.created_at, 'reopened_at', r.reopened_at, 'accepted_at', r.accepted_at, 'arrived_at', r.arrived_at,
        'done_req', r.done_by_requester_at, 'done_help', r.done_by_helper_at,
        'lat', r.exact_lat, 'lng', r.exact_lng,
        'requester', jsonb_build_object('id', q.id, 'name', q.first_name, 'rating', q.rating),
        'helper', case when h.id is null then null else jsonb_build_object('id', h.id, 'name', h.first_name, 'rating', h.rating) end,
        'counters', (select count(*) from public.counter_offers c where c.request_id = r.id and c.status = 'pending'),
        'price_change', (select jsonb_build_object('from', p.from_amount, 'to', p.to_amount) from public.price_change_requests p
                          where p.request_id = r.id and p.status = 'pending' order by p.created_at desc limit 1),
        'messages', (select count(*) from public.messages m where m.request_id = r.id),
        'positions', coalesce((select jsonb_agg(jsonb_build_object('who', case when l.driver_id = r.requester_id then 'requester' else 'helper' end,
                                 'lat', l.lat, 'lng', l.lng, 'at', l.updated_at))
                               from public.request_locations l where l.request_id = r.id), '[]')) j
      from public.help_requests r
      join public.profiles q on q.id = r.requester_id
      left join public.profiles h on h.id = r.helper_id
      where r.status in ('open','accepted')) x), '[]'),
    'helpers', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.first_name, 'rating', p.rating, 'helps', p.helps_given, 'verified', p.verified,
        'lat', coalesce(pr.approx_lat, s.approx_lat), 'lng', coalesce(pr.approx_lng, s.approx_lng),
        'seen', greatest(pr.updated_at, s.updated_at), 'radius_km', s.radius_km,
        'busy', exists (select 1 from public.help_requests b where b.helper_id = p.id and b.status = 'accepted')))
      from public.profiles p
      left join public.presence pr on pr.driver_id = p.id
      left join public.alert_shifts s on s.driver_id = p.id
      where (pr.available and pr.updated_at > now() - interval '20 minutes')
         or (s.active and s.expires_at > now() and (s.paused_until is null or s.paused_until < now()))), '[]')
  ) into out;
  return out;
end $$;
revoke all on function public.admin_live() from public, anon;
grant execute on function public.admin_live() to authenticated;

-- ---------------------------------------------------------------------
-- Requests: search and list
-- ---------------------------------------------------------------------
create or replace function public.admin_requests(p_q text default null, p_status text default null, p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb; q text := nullif(lower(btrim(coalesce(p_q, ''))), '');
begin
  perform public.rm_admin_check();
  select coalesce(jsonb_agg(x order by (x->>'created_at') desc), '[]') into out from (
    select jsonb_build_object(
      'id', r.id, 'status', r.status, 'type', r.help_type, 'offer', r.offer_amount,
      'created_at', r.created_at, 'accepted_at', r.accepted_at, 'closed_at', r.closed_at,
      'cancel_reason', r.cancel_reason,
      'cancelled_by', case when r.cancelled_by is null then null when r.cancelled_by = r.requester_id then 'requester'
                           when r.cancelled_by = r.helper_id then 'helper' else 'other' end,
      'requester', jsonb_build_object('id', a.id, 'name', a.first_name),
      'helper', case when b.id is null then null else jsonb_build_object('id', b.id, 'name', b.first_name) end) x
    from public.help_requests r
    join public.profiles a on a.id = r.requester_id
    left join public.profiles b on b.id = r.helper_id
    left join auth.users ua on ua.id = a.id
    left join auth.users ub on ub.id = b.id
    where (p_status is null or p_status = '' or r.status = p_status)
      and (q is null or r.id::text like q || '%' or lower(a.first_name) like '%' || q || '%' or lower(coalesce(b.first_name, '')) like '%' || q || '%'
           or lower(coalesce(ua.email, '')) like '%' || q || '%' or lower(coalesce(ub.email, '')) like '%' || q || '%'
           or lower(r.help_type) like '%' || q || '%')
    order by r.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) z;
  return out;
end $$;
revoke all on function public.admin_requests(text, text, int, int) from public, anon;
grant execute on function public.admin_requests(text, text, int, int) to authenticated;

-- ---------------------------------------------------------------------
-- One request in full: timeline, offers, price changes, ratings, reports
-- ---------------------------------------------------------------------
create or replace function public.admin_request(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.help_requests; out jsonb;
begin
  perform public.rm_admin_check();
  select * into r from public.help_requests where id = p_id;
  if not found then raise exception 'This request no longer exists.'; end if;
  select jsonb_build_object(
    'request', jsonb_build_object('id', r.id, 'status', r.status, 'type', r.help_type, 'offer', r.offer_amount, 'note', r.note,
       'lat', r.exact_lat, 'lng', r.exact_lng, 'created_at', r.created_at, 'accepted_at', r.accepted_at, 'arrived_at', r.arrived_at,
       'reopened_at', r.reopened_at, 'closed_at', r.closed_at, 'done_req', r.done_by_requester_at, 'done_help', r.done_by_helper_at,
       'cancel_reason', r.cancel_reason,
       'cancelled_by', case when r.cancelled_by is null then null when r.cancelled_by = r.requester_id then 'requester'
                            when r.cancelled_by = r.helper_id then 'helper' else 'other' end),
    'requester', (select jsonb_build_object('id', p.id, 'name', p.first_name, 'email', u.email, 'rating', p.rating, 'status', p.account_status)
                    from public.profiles p left join auth.users u on u.id = p.id where p.id = r.requester_id),
    'helper', (select jsonb_build_object('id', p.id, 'name', p.first_name, 'email', u.email, 'rating', p.rating, 'status', p.account_status,
                      'car', (select jsonb_build_object('make', v.make, 'colour', v.colour, 'plate', v.plate) from public.driver_vehicle v where v.driver_id = p.id))
                 from public.profiles p left join auth.users u on u.id = p.id where p.id = r.helper_id),
    'counters', coalesce((select jsonb_agg(jsonb_build_object('helper', p.first_name, 'helper_id', c.helper_id, 'amount', c.amount, 'status', c.status,
                        'at', c.created_at, 'answered', c.responded_at) order by c.created_at)
                 from public.counter_offers c join public.profiles p on p.id = c.helper_id where c.request_id = r.id), '[]'),
    'price_changes', coalesce((select jsonb_agg(jsonb_build_object('by', case when x.requested_by = r.requester_id then 'requester' else 'helper' end,
                        'from', x.from_amount, 'to', x.to_amount, 'status', x.status, 'at', x.created_at, 'answered', x.responded_at) order by x.created_at)
                 from public.price_change_requests x where x.request_id = r.id), '[]'),
    'ratings', coalesce((select jsonb_agg(jsonb_build_object('by', case when g.rater_id = r.requester_id then 'requester' else 'helper' end,
                        'stars', g.stars, 'compliments', d.compliments, 'reason', d.reason, 'note', d.note, 'at', g.created_at) order by g.created_at)
                 from public.ratings g left join public.rating_details d on d.request_id = g.request_id and d.rater_id = g.rater_id
                 where g.request_id = r.id), '[]'),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'by', p.first_name, 'about', p2.first_name, 'reason', u.reason, 'note', u.note,
                        'at', u.created_at, 'reviewed', u.reviewed_at) order by u.created_at)
                 from public.user_reports u join public.profiles p on p.id = u.reporter_id join public.profiles p2 on p2.id = u.reported_id
                 where u.request_id = r.id), '[]'),
    'excluded', coalesce((select jsonb_agg(jsonb_build_object('helper', p.first_name, 'reason', e.reason, 'at', e.created_at) order by e.created_at)
                 from public.request_exclusions e join public.profiles p on p.id = e.driver_id where e.request_id = r.id), '[]'),
    'messages', (select count(*) from public.messages m where m.request_id = r.id),
    'trip_shares', (select count(*) from public.trip_shares t where t.request_id = r.id)
  ) into out;
  return out;
end $$;
revoke all on function public.admin_request(uuid) from public, anon;
grant execute on function public.admin_request(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- People: search and list
-- ---------------------------------------------------------------------
create or replace function public.admin_people(p_q text default null, p_filter text default null, p_limit int default 100, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb; q text := nullif(lower(btrim(coalesce(p_q, ''))), '');
begin
  perform public.rm_admin_check();
  select coalesce(jsonb_agg(x order by (x->>'joined') desc), '[]') into out from (
    select jsonb_build_object(
      'id', p.id, 'name', p.first_name, 'email', u.email, 'joined', p.created_at, 'last_seen', u.last_sign_in_at,
      'helper', coalesce(p.is_helper, false), 'verified', coalesce(p.verified, false), 'rating', p.rating, 'helps', p.helps_given,
      'status', coalesce(p.account_status, 'active'),
      'asked', (select count(*) from public.help_requests r where r.requester_id = p.id),
      'reports', (select count(*) from public.user_reports x where x.reported_id = p.id)) x
    from public.profiles p left join auth.users u on u.id = p.id
    where (q is null or lower(coalesce(p.first_name, '')) like '%' || q || '%' or lower(coalesce(u.email, '')) like '%' || q || '%' or p.id::text like q || '%')
      and (coalesce(p_filter, '') = ''
           or (p_filter = 'helpers' and p.is_helper)
           or (p_filter = 'flagged' and coalesce(p.account_status, 'active') <> 'active')
           or (p_filter = 'new' and p.created_at > now() - interval '7 days'))
    order by p.created_at desc
    limit least(greatest(coalesce(p_limit, 100), 1), 500) offset greatest(coalesce(p_offset, 0), 0)) z;
  return out;
end $$;
revoke all on function public.admin_people(text, text, int, int) from public, anon;
grant execute on function public.admin_people(text, text, int, int) to authenticated;

-- ---------------------------------------------------------------------
-- One person in full
-- ---------------------------------------------------------------------
create or replace function public.admin_person(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  perform public.rm_admin_check();
  select jsonb_build_object(
    'profile', jsonb_build_object('id', p.id, 'name', p.first_name, 'email', u.email, 'phone', u.phone,
       'provider', u.raw_app_meta_data ->> 'provider', 'joined', p.created_at, 'last_seen', u.last_sign_in_at,
       'photo', p.photo_data, 'platform', p.platform, 'helper', coalesce(p.is_helper, false), 'helper_since', p.helper_confirmed_at,
       'help_types', p.help_types, 'gear', p.gear, 'free_help', p.free_help, 'verified', coalesce(p.verified, false),
       'rating', p.rating, 'helps', p.helps_given, 'status', coalesce(p.account_status, 'active'),
       'status_reason', p.status_reason, 'status_at', p.status_at, 'reviewed_at', p.reviewed_at, 'terms', p.terms_version),
    'car', (select jsonb_build_object('make', v.make, 'colour', v.colour, 'plate', v.plate, 'at', v.updated_at) from public.driver_vehicle v where v.driver_id = p.id),
    'online', exists (select 1 from public.presence pr where pr.driver_id = p.id and pr.available and pr.updated_at > now() - interval '20 minutes')
              or exists (select 1 from public.alert_shifts s where s.driver_id = p.id and s.active and s.expires_at > now()),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'role', case when r.requester_id = p.id then 'asked' else 'helped' end,
               'other', case when r.requester_id = p.id then hp.first_name else rq.first_name end,
               'type', r.help_type, 'offer', r.offer_amount, 'status', r.status, 'at', r.created_at, 'cancel_reason', r.cancel_reason) order by r.created_at desc)
             from (select * from public.help_requests where requester_id = p.id or helper_id = p.id order by created_at desc limit 60) r
             join public.profiles rq on rq.id = r.requester_id left join public.profiles hp on hp.id = r.helper_id), '[]'),
    'ratings_got', coalesce((select jsonb_agg(jsonb_build_object('request_id', g.request_id, 'from', f.first_name, 'stars', g.stars,
               'compliments', d.compliments, 'reason', d.reason, 'note', d.note, 'at', g.created_at) order by g.created_at desc)
             from public.ratings g join public.profiles f on f.id = g.rater_id
             left join public.rating_details d on d.request_id = g.request_id and d.rater_id = g.rater_id
             where g.ratee_id = p.id), '[]'),
    'reports_about', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'by', f.first_name, 'by_id', x.reporter_id, 'reason', x.reason, 'note', x.note,
               'request_id', x.request_id, 'at', x.created_at, 'reviewed', x.reviewed_at) order by x.created_at desc)
             from public.user_reports x join public.profiles f on f.id = x.reporter_id where x.reported_id = p.id), '[]'),
    'reports_made', coalesce((select jsonb_agg(jsonb_build_object('about', f.first_name, 'about_id', x.reported_id, 'reason', x.reason, 'at', x.created_at) order by x.created_at desc)
             from public.user_reports x join public.profiles f on f.id = x.reported_id where x.reporter_id = p.id), '[]'),
    'blocked_by', (select count(*) from public.blocks b where b.blocked_id = p.id),
    'blocks', (select count(*) from public.blocks b where b.blocker_id = p.id)
  ) into out
  from public.profiles p left join auth.users u on u.id = p.id where p.id = p_id;
  if out is null then raise exception 'This person no longer exists.'; end if;
  return out;
end $$;
revoke all on function public.admin_person(uuid) from public, anon;
grant execute on function public.admin_person(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Safety: what needs a look
-- ---------------------------------------------------------------------
create or replace function public.admin_safety()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  perform public.rm_admin_check();
  select jsonb_build_object(
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'by', a.first_name, 'by_id', a.id, 'about', b.first_name, 'about_id', b.id,
               'about_status', coalesce(b.account_status, 'active'), 'reason', x.reason, 'note', x.note, 'request_id', x.request_id,
               'at', x.created_at, 'reviewed', x.reviewed_at) order by (x.reviewed_at is null) desc, x.created_at desc)
             from (select * from public.user_reports order by created_at desc limit 200) x
             join public.profiles a on a.id = x.reporter_id join public.profiles b on b.id = x.reported_id), '[]'),
    'low_ratings', coalesce((select jsonb_agg(jsonb_build_object('request_id', d.request_id, 'by', a.first_name, 'about', b.first_name, 'about_id', b.id,
               'stars', d.stars, 'reason', d.reason, 'note', d.note, 'at', d.created_at) order by d.created_at desc)
             from public.rating_details d join public.profiles a on a.id = d.rater_id join public.profiles b on b.id = d.ratee_id
             where (d.stars <= 2 or d.reason is not null) and d.created_at > now() - interval '90 days'), '[]'),
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.first_name, 'status', p.account_status,
               'reason', p.status_reason, 'at', p.status_at) order by p.status_at desc nulls last)
             from public.profiles p where coalesce(p.account_status, 'active') <> 'active'), '[]')
  ) into out;
  return out;
end $$;
revoke all on function public.admin_safety() from public, anon;
grant execute on function public.admin_safety() to authenticated;

-- ---------------------------------------------------------------------
-- Numbers for the last N days (days counted in Halifax time)
-- ---------------------------------------------------------------------
create or replace function public.admin_numbers(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb; d int := least(greatest(coalesce(p_days, 30), 1), 365); since timestamptz;
begin
  perform public.rm_admin_check();
  since := date_trunc('day', now() at time zone 'America/Halifax') at time zone 'America/Halifax' - make_interval(days => d - 1);
  with r as (select * from public.help_requests where created_at >= since)
  select jsonb_build_object(
    'days', d, 'since', since,
    'totals', (select jsonb_build_object(
        'requests', count(*),
        'matched', count(*) filter (where accepted_at is not null),
        'resolved', count(*) filter (where status = 'resolved'),
        'cancelled', count(*) filter (where status = 'cancelled'),
        'open', count(*) filter (where status in ('open','accepted')),
        'money', coalesce(sum(offer_amount) filter (where status = 'resolved'), 0),
        'avg_offer', round(avg(offer_amount) filter (where status = 'resolved'), 2),
        'median_wait_min', round((percentile_cont(0.5) within group (order by extract(epoch from (accepted_at - coalesce(reopened_at, created_at))) / 60.0)
                                  filter (where accepted_at is not null))::numeric, 1)) from r),
    'people', jsonb_build_object(
        'total', (select count(*) from public.profiles),
        'helpers', (select count(*) from public.profiles where is_helper),
        'verified', (select count(*) from public.profiles where verified),
        'new', (select count(*) from public.profiles where created_at >= since),
        'flagged', (select count(*) from public.profiles where coalesce(account_status, 'active') <> 'active')),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', g.day, 'requests', coalesce(c.n, 0), 'resolved', coalesce(c.ok, 0),
                 'cancelled', coalesce(c.cx, 0), 'signups', coalesce(s.n, 0)) order by g.day)
               from generate_series((since at time zone 'America/Halifax')::date, (now() at time zone 'America/Halifax')::date, interval '1 day') g(day)
               left join (select (created_at at time zone 'America/Halifax')::date dd, count(*) n,
                                 count(*) filter (where status = 'resolved') ok, count(*) filter (where status = 'cancelled') cx
                            from r group by 1) c on c.dd = g.day::date
               left join (select (created_at at time zone 'America/Halifax')::date dd, count(*) n from public.profiles
                           where created_at >= since group by 1) s on s.dd = g.day::date), '[]'),
    'by_type', coalesce((select jsonb_agg(jsonb_build_object('type', help_type, 'n', n, 'resolved', ok, 'avg_offer', avg_o) order by n desc)
               from (select help_type, count(*) n, count(*) filter (where status = 'resolved') ok, round(avg(offer_amount), 2) avg_o
                       from r group by 1) t), '[]'),
    'cancels', coalesce((select jsonb_agg(jsonb_build_object('reason', reason, 'who', who, 'n', n) order by n desc)
               from (select coalesce(nullif(split_part(cancel_reason, ' — ', 1), ''), 'No reason given') reason,
                            case when cancelled_by is null then 'no one (expired or system)' when cancelled_by = requester_id then 'requester'
                                 when cancelled_by = helper_id then 'helper' else 'other' end who, count(*) n
                       from r where status = 'cancelled' group by 1, 2) t), '[]'),
    'top_helpers', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.first_name, 'helps', t.n, 'rating', p.rating, 'earned', t.money) order by t.n desc)
               from (select helper_id, count(*) n, sum(offer_amount) money from r where status = 'resolved' and helper_id is not null
                      group by 1 order by 2 desc limit 10) t join public.profiles p on p.id = t.helper_id), '[]')
  ) into out;
  return out;
end $$;
revoke all on function public.admin_numbers(int) from public, anon;
grant execute on function public.admin_numbers(int) to authenticated;

-- ---------------------------------------------------------------------
-- Actions
-- ---------------------------------------------------------------------
-- Account standing: active (unpause / clear), warned, paused, banned
create or replace function public.admin_set_account(p_user uuid, p_status text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.rm_admin_check();
  if p_status not in ('active','warned','paused','banned') then raise exception 'Unknown account status.'; end if;
  update public.profiles set account_status = p_status, status_at = now(), reviewed_at = now(),
         status_reason = nullif(left(btrim(coalesce(p_note, '')), 200), '')
   where id = p_user;
  if not found then raise exception 'This person no longer exists.'; end if;
  if p_status = 'active' then
    update public.user_reports set reviewed_at = now() where reported_id = p_user and reviewed_at is null;
  end if;
  if p_status in ('paused','banned') then
    update public.alert_shifts set active = false where driver_id = p_user;
    update public.presence set available = false where driver_id = p_user;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_set_account(uuid, text, text) from public, anon;
grant execute on function public.admin_set_account(uuid, text, text) to authenticated;

create or replace function public.admin_set_verified(p_user uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.rm_admin_check();
  update public.profiles set verified = coalesce(p_on, false) where id = p_user;
  if not found then raise exception 'This person no longer exists.'; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_set_verified(uuid, boolean) from public, anon;
grant execute on function public.admin_set_verified(uuid, boolean) to authenticated;

-- Mark a report handled (or not)
create or replace function public.admin_review_report(p_id uuid, p_done boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.rm_admin_check();
  update public.user_reports set reviewed_at = case when coalesce(p_done, true) then now() else null end where id = p_id;
  if not found then raise exception 'This report no longer exists.'; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_review_report(uuid, boolean) from public, anon;
grant execute on function public.admin_review_report(uuid, boolean) to authenticated;

-- Close a stuck job: 'cancel' or 'resolve' (resolve counts as a help given)
create or replace function public.admin_close_request(p_id uuid, p_action text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.help_requests; v_note text := nullif(left(btrim(coalesce(p_note, '')), 200), '');
begin
  perform public.rm_admin_check();
  select * into r from public.help_requests where id = p_id for update;
  if not found then raise exception 'This request no longer exists.'; end if;
  if r.status not in ('open','accepted') then raise exception 'This request is already closed.'; end if;
  if p_action = 'cancel' then
    update public.help_requests set status = 'cancelled', closed_at = now(),
           cancel_reason = 'Closed by RoadMate' || coalesce(' — ' || v_note, ''), cancelled_by = null
     where id = p_id;
  elsif p_action = 'resolve' then
    if r.helper_id is null then raise exception 'Nobody took this request, so it can only be cancelled.'; end if;
    update public.help_requests set status = 'resolved', closed_at = now(),
           done_by_requester_at = coalesce(done_by_requester_at, now()), done_by_helper_at = coalesce(done_by_helper_at, now())
     where id = p_id;
    update public.profiles set helps_given = coalesce(helps_given, 0) + 1 where id = r.helper_id;
  else
    raise exception 'Choose cancel or resolve.';
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_close_request(uuid, text, text) from public, anon;
grant execute on function public.admin_close_request(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Check: each line should say "ok".
-- ---------------------------------------------------------------------
select 'admin functions' as part,
       case when count(*) = 12 then 'ok' else 'MISSING (' || count(*) || ' of 12)' end as result
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('rm_is_admin','admin_me','admin_live','admin_requests','admin_request','admin_people',
       'admin_person','admin_safety','admin_numbers','admin_set_account','admin_set_verified','admin_review_report')
union all
select 'close request', case when count(*) = 1 then 'ok' else 'MISSING' end
  from pg_proc where proname = 'admin_close_request'
union all
select 'admin emails', count(*)::text || ' on the list' from public.admin_allowlist;

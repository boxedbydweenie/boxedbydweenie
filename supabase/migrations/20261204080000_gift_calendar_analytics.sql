-- Gift Calendar analytics: first-party app events, order source, and one admin-only summary function.

-- Where an order was placed ('app' or 'website'). Older orders stay null (unknown).
alter table public.orders add column if not exists source text check (source in ('app', 'website'));

-- Light, first-party events from the Gift Calendar app. No names, emails or dates are stored here.
create table if not exists public.app_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  visitor text not null check (length(visitor) between 8 and 64),
  session text check (length(session) <= 64),
  name text not null check (name in (
    'app_open', 'page_view', 'signed_up', 'signed_in', 'person_added', 'occasion_added', 'invite_shared',
    'greet_choice', 'gift_flow_start', 'gift_chosen', 'voucher_start', 'checkout_start', 'install_prompt',
    'app_installed', 'push_enabled', 'plan_viewed', 'import_people'
  )),
  path text check (length(path) <= 120),
  props jsonb not null default '{}'::jsonb check (pg_column_size(props) < 1500),
  device text check (device in ('phone', 'tablet', 'desktop')),
  standalone boolean not null default false
);
create index if not exists app_events_at_idx on public.app_events (at);
create index if not exists app_events_name_at_idx on public.app_events (name, at);
alter table public.app_events enable row level security;
drop policy if exists "Anyone logs app events" on public.app_events;
create policy "Anyone logs app events" on public.app_events for insert to anon, authenticated
  with check (user_id is not distinct from auth.uid() and at > now() - interval '5 minutes' and at < now() + interval '5 minutes');
drop policy if exists "Admins read app events" on public.app_events;
create policy "Admins read app events" on public.app_events for select to authenticated using (public.is_admin());
grant insert on public.app_events to anon, authenticated;

-- Everything the admin Gift Calendar page shows, for the last p_days days.
create or replace function public.admin_gift_calendar_analytics(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d int := greatest(1, least(coalesce(p_days, 30), 365));
  since timestamptz := date_trunc('day', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos' - make_interval(days => d - 1);
  paid text[] := array['paid', 'packed', 'out_for_delivery', 'delivered'];
  result jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;

  with
  people as (
    select u.user_id, p.value as person
    from public.user_data u, jsonb_array_elements(case when jsonb_typeof(u.value) = 'array' then u.value else '[]'::jsonb end) p
    where u.key = 'people'
  ),
  dates as (
    select pe.user_id, pe.person, dt.value as dt,
      (dt.value->>'month')::int as m, (dt.value->>'day')::int as dd
    from people pe, jsonb_array_elements(coalesce(pe.person->'dates', '[]'::jsonb)) dt
    where (dt.value->>'month') ~ '^\d+$' and (dt.value->>'day') ~ '^\d+$'
  ),
  nextd as (
    select *, case
      when make_date(extract(year from current_date)::int, m, 1) + (dd - 1) >= current_date
        then make_date(extract(year from current_date)::int, m, 1) + (dd - 1)
      else make_date(extract(year from current_date)::int + 1, m, 1) + (dd - 1) end as nxt
    from dates where m between 1 and 12 and dd between 1 and 31
  ),
  ev as (select * from public.app_events where at >= since),
  days as (select generate_series(0, d - 1) as i),
  app_orders as (select * from public.orders where source = 'app'),
  calendar_users as (
    select user_id from public.user_data where key in ('people', 'moments', 'custom_moments')
    union select user_id from public.app_events where user_id is not null
  )
  select jsonb_build_object(
    'days', d,
    'since', since,
    'generated_at', now(),
    'tracking_since', (select min(at) from public.app_events),

    'accounts', jsonb_build_object(
      'total', (select count(*) from auth.users),
      'new', (select count(*) from auth.users where created_at >= since),
      'calendar_users', (select count(*) from calendar_users),
      'with_people', (select count(distinct user_id) from people),
      'corporate', (select count(*) from auth.users where raw_user_meta_data->>'entity' = 'corporate'),
      'individual', (select count(*) from auth.users where raw_user_meta_data->>'entity' = 'individual'),
      'not_stated', (select count(*) from auth.users where coalesce(raw_user_meta_data->>'entity', '') not in ('corporate', 'individual')),
      'with_phone', (select count(*) from auth.users where coalesce(raw_user_meta_data->>'phone', '') <> ''),
      'push_devices', (select count(*) from public.push_subscriptions),
      'push_users', (select count(distinct user_id) from public.push_subscriptions)
    ),

    'activity', jsonb_build_object(
      'dau', (select count(distinct visitor) from public.app_events where at >= now() - interval '1 day'),
      'wau', (select count(distinct visitor) from public.app_events where at >= now() - interval '7 days'),
      'mau', (select count(distinct visitor) from public.app_events where at >= now() - interval '30 days'),
      'visitors', (select count(distinct visitor) from ev),
      'signed_in_visitors', (select count(distinct user_id) from ev where user_id is not null),
      'sessions', (select count(distinct session) from ev),
      'page_views', (select count(*) from ev where name = 'page_view'),
      'installed_visitors', (select count(distinct visitor) from ev where standalone),
      'installs', (select count(*) from ev where name = 'app_installed'),
      'devices', (select coalesce(jsonb_object_agg(coalesce(device, 'unknown'), c), '{}'::jsonb) from (select device, count(distinct visitor) c from ev group by device) x),
      'top_pages', (select coalesce(jsonb_agg(jsonb_build_object('path', path, 'views', c, 'visitors', v) order by c desc), '[]'::jsonb)
        from (select path, count(*) c, count(distinct visitor) v from ev where name = 'page_view' and path is not null group by path order by c desc limit 12) x)
    ),

    'dates', jsonb_build_object(
      'people', (select count(*) from people),
      'dates', (select count(*) from dates),
      'per_user', (select round(avg(c), 1) from (select count(*) c from people group by user_id) x),
      'next_30', (select count(*) from nextd where nxt <= current_date + 30),
      'next_7', (select count(*) from nextd where nxt <= current_date + 7),
      'with_budget', (select count(*) from people where coalesce((person->'notes'->>'budget') ~ '^\d+$' and (person->'notes'->>'budget')::bigint > 0, false)),
      'avg_budget', (select round(avg((person->'notes'->>'budget')::bigint)) from people where (person->'notes'->>'budget') ~ '^\d+$' and (person->'notes'->>'budget')::bigint > 0),
      'types', (select coalesce(jsonb_object_agg(t, c), '{}'::jsonb) from (select coalesce(nullif(dt->>'type', ''), 'other') t, count(*) c from dates group by 1) x),
      'relationships', (select coalesce(jsonb_agg(jsonb_build_object('label', r, 'count', c) order by c desc), '[]'::jsonb)
        from (select coalesce(nullif(person->>'relationship', ''), 'Not set') r, count(*) c from people group by 1 order by c desc limit 10) x),
      'months', (select coalesce(jsonb_agg(jsonb_build_object('month', mo, 'count', coalesce(c, 0)) order by mo), '[]'::jsonb)
        from generate_series(1, 12) mo left join (select m, count(*) c from dates group by m) x on x.m = mo),
      'own_occasions', (select coalesce(sum(jsonb_array_length(value)), 0) from public.user_data where key = 'custom_moments' and jsonb_typeof(value) = 'array'),
      'top_moments', (select coalesce(jsonb_agg(jsonb_build_object('slug', s, 'users', c) order by c desc), '[]'::jsonb)
        from (select s.value #>> '{}' s, count(*) c from public.user_data u, jsonb_array_elements(case when jsonb_typeof(u.value) = 'array' then u.value else '[]'::jsonb end) s
              where u.key = 'moments' and jsonb_typeof(s.value) = 'string' group by 1 order by c desc limit 12) x),
      'invite_links', (select count(*) from public.date_invites),
      'shared_replies', (select count(*) from public.shared_dates),
      'shared_replies_period', (select count(*) from public.shared_dates where created_at >= since),
      'owners_with_replies', (select count(distinct owner) from public.shared_dates),
      'reminders_sent', (select count(*) from public.reminder_log where sent_on >= since::date),
      'reminders_total', (select count(*) from public.reminder_log)
    ),

    'gifting', jsonb_build_object(
      'funnel', jsonb_build_array(
        jsonb_build_object('step', 'Opened the app', 'count', (select count(distinct visitor) from ev where name in ('app_open', 'page_view'))),
        jsonb_build_object('step', 'Added someone', 'count', (select count(distinct visitor) from ev where name = 'person_added')),
        jsonb_build_object('step', 'Started a gift', 'count', (select count(distinct visitor) from ev where name in ('gift_flow_start', 'voucher_start'))),
        jsonb_build_object('step', 'Reached checkout', 'count', (select count(distinct visitor) from ev where name = 'checkout_start')),
        jsonb_build_object('step', 'Paid', 'count', (select count(distinct lower(customer->>'email')) from app_orders where status = any(paid) and created_at >= since))
      ),
      'greet_choices', (select coalesce(jsonb_object_agg(k, c), '{}'::jsonb) from (select coalesce(props->>'choice', 'unknown') k, count(*) c from ev where name = 'greet_choice' group by 1) x),
      'orders', (select count(*) from app_orders where created_at >= since),
      'paid_orders', (select count(*) from app_orders where status = any(paid) and created_at >= since),
      'revenue', (select coalesce(sum(total), 0) from app_orders where status = any(paid) and created_at >= since),
      'revenue_all_time', (select coalesce(sum(total), 0) from app_orders where status = any(paid)),
      'paid_all_time', (select count(*) from app_orders where status = any(paid)),
      'avg_order', (select round(avg(total)) from app_orders where status = any(paid) and created_at >= since),
      'abandoned', (select count(*) from app_orders where status = 'pending' and created_at >= since and created_at < now() - interval '1 hour'),
      'vouchers', (select count(*) from public.gift_cards g join app_orders o on o.ref = g.order_ref where o.status = any(paid) and o.created_at >= since),
      'voucher_value', (select coalesce(sum(g.amount), 0) from public.gift_cards g join app_orders o on o.ref = g.order_ref where o.status = any(paid) and o.created_at >= since),
      'site_revenue', (select coalesce(sum(total), 0) from public.orders where status = any(paid) and created_at >= since),
      'top_products', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'qty', q, 'revenue', r) order by r desc), '[]'::jsonb)
        from (select i.value->>'name' n, sum(coalesce((i.value->>'quantity')::int, 1)) q, sum(coalesce((i.value->>'price')::bigint, 0) * coalesce((i.value->>'quantity')::int, 1)) r
              from app_orders o, jsonb_array_elements(o.items) i where o.status = any(paid) and o.created_at >= since group by 1 order by r desc limit 8) x)
    ),

    'daily', (select jsonb_agg(jsonb_build_object(
        'date', day,
        'signups', (select count(*) from auth.users where (created_at at time zone 'Africa/Lagos')::date = day),
        'visitors', (select count(distinct visitor) from ev where (at at time zone 'Africa/Lagos')::date = day),
        'people_added', (select count(*) from ev where name = 'person_added' and (at at time zone 'Africa/Lagos')::date = day),
        'gifts_started', (select count(*) from ev where name in ('gift_flow_start', 'voucher_start') and (at at time zone 'Africa/Lagos')::date = day),
        'paid_orders', (select count(*) from app_orders where status = any(paid) and (created_at at time zone 'Africa/Lagos')::date = day),
        'revenue', (select coalesce(sum(total), 0) from app_orders where status = any(paid) and (created_at at time zone 'Africa/Lagos')::date = day),
        'replies', (select count(*) from public.shared_dates where (created_at at time zone 'Africa/Lagos')::date = day),
        'reminders', (select count(*) from public.reminder_log where sent_on = day)
      ) order by day)
      from (select ((since at time zone 'Africa/Lagos')::date + i) as day from days) dd),

    'corporate_signups', (select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) from (
        select jsonb_build_object(
          'name', trim(coalesce(raw_user_meta_data->>'first_name', '') || ' ' || coalesce(raw_user_meta_data->>'last_name', '')),
          'email', email, 'company', raw_user_meta_data->>'company', 'role', raw_user_meta_data->>'role',
          'department', raw_user_meta_data->>'department', 'phone', raw_user_meta_data->>'phone', 'created_at', created_at,
          'people', (select count(*) from people p where p.user_id = u.id)) x
        from auth.users u where raw_user_meta_data->>'entity' = 'corporate' order by created_at desc limit 100) c),

    'recent_signups', (select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) from (
        select jsonb_build_object(
          'name', coalesce(nullif(trim(coalesce(raw_user_meta_data->>'first_name', '') || ' ' || coalesce(raw_user_meta_data->>'last_name', '')), ''), raw_user_meta_data->>'name'),
          'email', email, 'entity', raw_user_meta_data->>'entity', 'company', raw_user_meta_data->>'company',
          'created_at', created_at, 'last_sign_in_at', last_sign_in_at,
          'people', (select count(*) from people p where p.user_id = u.id)) x
        from auth.users u order by created_at desc limit 25) r)
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_gift_calendar_analytics(integer) from public, anon;
grant execute on function public.admin_gift_calendar_analytics(integer) to authenticated;

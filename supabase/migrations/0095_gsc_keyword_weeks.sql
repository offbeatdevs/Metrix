-- Keyword history from Google Search Console, one row per keyword per week (Monday start, UTC).
-- Filled by the OAuth sync (src/server/gsc/keywords.ts): a 16-month backfill on first sync, then the
-- latest finished weeks on every resync. gsc_queries (0058) stays as the 90-day snapshot used for
-- prompt ideas; this table is what the Keywords page reads for trends.
--
-- Members can read their own brand's rows. Writes are service-role only, after the server checks the
-- caller. Rows older than 16 months (Google's own limit) are removed by gsc_keyword_weeks_cleanup().
-- Idempotent.

create table if not exists gsc_keyword_weeks (
  project_id uuid not null references projects(id) on delete cascade,
  week_start date not null,
  query text not null check (char_length(query) between 1 and 200),
  clicks integer not null default 0 check (clicks >= 0),
  impressions integer not null default 0 check (impressions >= 0),
  position numeric(6, 1) not null default 0 check (position >= 0),
  primary key (project_id, week_start, query)
);

create index if not exists gsc_keyword_weeks_project_query_idx on gsc_keyword_weeks (project_id, query, week_start);

alter table gsc_keyword_weeks enable row level security;
drop policy if exists "gsc_keyword_weeks_select_members" on gsc_keyword_weeks;
create policy "gsc_keyword_weeks_select_members" on gsc_keyword_weeks
  for select to authenticated using (is_org_member(org_id_for_project(project_id)));
revoke all on gsc_keyword_weeks from anon, authenticated;
grant select on gsc_keyword_weeks to authenticated;
grant select, insert, update, delete on gsc_keyword_weeks to service_role;

-- Keywords a member pinned. Pinned keywords are fetched every week even when they are outside the top set.
create table if not exists gsc_tracked_keywords (
  project_id uuid not null references projects(id) on delete cascade,
  query text not null check (char_length(query) between 1 and 200),
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (project_id, query)
);

alter table gsc_tracked_keywords enable row level security;
drop policy if exists "gsc_tracked_keywords_select_members" on gsc_tracked_keywords;
create policy "gsc_tracked_keywords_select_members" on gsc_tracked_keywords
  for select to authenticated using (is_org_member(org_id_for_project(project_id)));
revoke all on gsc_tracked_keywords from anon, authenticated;
grant select on gsc_tracked_keywords to authenticated;
grant select, insert, update, delete on gsc_tracked_keywords to service_role;

-- Backfill progress, so a brand is backfilled once and the page can say "loading history".
alter table gsc_connections add column if not exists keywords_backfilled_at timestamptz;
alter table gsc_connections add column if not exists keywords_backfill_started_at timestamptz;
grant select (keywords_backfilled_at, keywords_backfill_started_at) on gsc_connections to authenticated;

-- Keywords are stored lowercased (Search Console reports them that way), so joins are exact matches.

-- Per-keyword totals for a current and a previous window, plus clicks per week in the current window.
-- Pinned keywords come first and are always included; the rest are the top keywords by clicks.
-- position_sum is position x impressions, so the caller can weight average position by impressions.
-- Runs as the caller, so row level security limits it to brands the member can read.
create or replace function gsc_keyword_summary(p_project uuid, p_prev_from date, p_cur_from date, p_cur_to date, p_limit integer default 1000)
returns table (
  query text,
  pinned boolean,
  cur_clicks bigint,
  cur_impressions bigint,
  cur_position_sum numeric,
  prev_clicks bigint,
  prev_impressions bigint,
  prev_position_sum numeric,
  weekly_clicks jsonb
)
language sql
stable
security invoker
set search_path = public
as $$
  with agg as (
    select
      k.query,
      coalesce(sum(k.clicks) filter (where k.week_start >= p_cur_from), 0) as cur_clicks,
      coalesce(sum(k.impressions) filter (where k.week_start >= p_cur_from), 0) as cur_impressions,
      coalesce(sum(k.position * k.impressions) filter (where k.week_start >= p_cur_from), 0) as cur_position_sum,
      coalesce(sum(k.clicks) filter (where k.week_start < p_cur_from), 0) as prev_clicks,
      coalesce(sum(k.impressions) filter (where k.week_start < p_cur_from), 0) as prev_impressions,
      coalesce(sum(k.position * k.impressions) filter (where k.week_start < p_cur_from), 0) as prev_position_sum,
      coalesce(jsonb_object_agg(k.week_start, k.clicks) filter (where k.week_start >= p_cur_from), '{}'::jsonb) as weekly_clicks
    from gsc_keyword_weeks k
    where k.project_id = p_project and k.week_start between p_prev_from and p_cur_to
    group by k.query
  ),
  pins as (
    select t.query from gsc_tracked_keywords t where t.project_id = p_project
  )
  select
    coalesce(a.query, p.query) as query,
    p.query is not null as pinned,
    coalesce(a.cur_clicks, 0)::bigint,
    coalesce(a.cur_impressions, 0)::bigint,
    coalesce(a.cur_position_sum, 0),
    coalesce(a.prev_clicks, 0)::bigint,
    coalesce(a.prev_impressions, 0)::bigint,
    coalesce(a.prev_position_sum, 0),
    coalesce(a.weekly_clicks, '{}'::jsonb)
  from agg a
  full join pins p on p.query = a.query
  -- Keywords seen only in the previous window still show (as "lost") when they mattered.
  order by (p.query is not null) desc, coalesce(a.cur_clicks, 0) desc, coalesce(a.cur_impressions, 0) desc, coalesce(a.prev_clicks, 0) desc, 1
  limit greatest(1, least(p_limit, 2000));
$$;

revoke all on function gsc_keyword_summary(uuid, date, date, date, integer) from public, anon;
grant execute on function gsc_keyword_summary(uuid, date, date, date, integer) to authenticated, service_role;

-- Weekly totals across every stored keyword, for the trend chart and the headline tiles.
create or replace function gsc_keyword_trend(p_project uuid, p_from date, p_to date)
returns table (week_start date, clicks bigint, impressions bigint, position_sum numeric)
language sql
stable
security invoker
set search_path = public
as $$
  select k.week_start, sum(k.clicks)::bigint, sum(k.impressions)::bigint, sum(k.position * k.impressions)
  from gsc_keyword_weeks k
  where k.project_id = p_project and k.week_start between p_from and p_to
  group by k.week_start
  order by k.week_start;
$$;

revoke all on function gsc_keyword_trend(uuid, date, date) from public, anon;
grant execute on function gsc_keyword_trend(uuid, date, date) to authenticated, service_role;

create or replace function gsc_keyword_weeks_cleanup()
returns void
language sql
security definer
set search_path = public
as $$
  delete from gsc_keyword_weeks where week_start < current_date - interval '16 months';
$$;

revoke all on function gsc_keyword_weeks_cleanup() from public, anon, authenticated;
grant execute on function gsc_keyword_weeks_cleanup() to service_role;

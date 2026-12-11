-- Google Analytics 4 connected per brand with the customer's own Google login (read-only OAuth), next to
-- the Search Console connection (0071). See src/server/ga4/* for the sync and src/lib/ga4/* for the maths.
--
-- One connection per brand: the Google account, the GA4 property it reads, and the refresh token, stored
-- ENCRYPTED by the app (AES-256-GCM, key GSC_TOKEN_KEY, never in the database). Signed-in members can see
-- who connected, which property and when it last synced, never the token. Writes are service-role only,
-- after the server checks the caller. Daily rows are kept for 16 months. Idempotent.

create table if not exists ga4_connections (
  project_id uuid primary key references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  google_email text,
  property_id text check (property_id ~ '^properties/[0-9]+$'),
  property_name text,
  currency_code text check (currency_code ~ '^[A-Z]{3}$'),
  -- Properties the Google account can read, so the customer can switch without reconnecting.
  available_properties jsonb not null default '[]'::jsonb,
  refresh_token_enc text not null,
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  last_error text,
  backfilled_at timestamptz
);

-- Sessions, engaged sessions, key events and revenue per day and default channel group.
create table if not exists ga4_channel_days (
  project_id uuid not null references projects(id) on delete cascade,
  day date not null,
  channel text not null check (char_length(channel) between 1 and 120),
  sessions integer not null default 0 check (sessions >= 0),
  engaged_sessions integer not null default 0 check (engaged_sessions >= 0),
  key_events numeric(14, 2) not null default 0 check (key_events >= 0),
  revenue numeric(14, 2) not null default 0,
  primary key (project_id, day, channel)
);

-- The same metrics per day for sessions whose source is an AI assistant (chatgpt.com, perplexity.ai, ...).
create table if not exists ga4_ai_days (
  project_id uuid not null references projects(id) on delete cascade,
  day date not null,
  source text not null check (char_length(source) between 1 and 200),
  sessions integer not null default 0 check (sessions >= 0),
  engaged_sessions integer not null default 0 check (engaged_sessions >= 0),
  key_events numeric(14, 2) not null default 0 check (key_events >= 0),
  revenue numeric(14, 2) not null default 0,
  primary key (project_id, day, source)
);

-- Top landing pages for the latest 28 days, replaced on every sync.
create table if not exists ga4_landing_pages (
  project_id uuid not null references projects(id) on delete cascade,
  landing_page text not null check (char_length(landing_page) between 1 and 500),
  sessions integer not null default 0 check (sessions >= 0),
  key_events numeric(14, 2) not null default 0 check (key_events >= 0),
  revenue numeric(14, 2) not null default 0,
  period_start date not null,
  period_end date not null,
  primary key (project_id, landing_page)
);

alter table ga4_connections enable row level security;
alter table ga4_channel_days enable row level security;
alter table ga4_ai_days enable row level security;
alter table ga4_landing_pages enable row level security;

drop policy if exists "ga4_connections_select_members" on ga4_connections;
create policy "ga4_connections_select_members" on ga4_connections for select to authenticated using (is_org_member(org_id));
drop policy if exists "ga4_channel_days_select_members" on ga4_channel_days;
create policy "ga4_channel_days_select_members" on ga4_channel_days for select to authenticated using (is_org_member(org_id_for_project(project_id)));
drop policy if exists "ga4_ai_days_select_members" on ga4_ai_days;
create policy "ga4_ai_days_select_members" on ga4_ai_days for select to authenticated using (is_org_member(org_id_for_project(project_id)));
drop policy if exists "ga4_landing_pages_select_members" on ga4_landing_pages;
create policy "ga4_landing_pages_select_members" on ga4_landing_pages for select to authenticated using (is_org_member(org_id_for_project(project_id)));

revoke all on ga4_connections, ga4_channel_days, ga4_ai_days, ga4_landing_pages from anon, authenticated;
-- The token column is deliberately left out.
grant select (project_id, org_id, google_email, property_id, property_name, currency_code, available_properties, connected_at, last_synced_at, last_error, backfilled_at)
  on ga4_connections to authenticated;
grant select on ga4_channel_days, ga4_ai_days, ga4_landing_pages to authenticated;
grant select, insert, update, delete on ga4_connections, ga4_channel_days, ga4_ai_days, ga4_landing_pages to service_role;

create or replace function ga4_cleanup()
returns void
language sql
security definer
set search_path = public
as $$
  delete from ga4_channel_days where day < current_date - interval '16 months';
  delete from ga4_ai_days where day < current_date - interval '16 months';
$$;
revoke all on function ga4_cleanup() from public, anon, authenticated;
grant execute on function ga4_cleanup() to service_role;

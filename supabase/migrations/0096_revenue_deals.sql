-- Revenue tab (MVP): closed deals uploaded as CSV, each classified by the source the buyer named.
-- See src/lib/revenue/* for the rules and maths and src/server/revenue/* for storage.
--
-- Privacy: holds customer company names and deal values. Members can read their own brands' deals;
-- writes are service-role only after the server checks the caller. The uploaded file itself is never
-- stored, only the parsed rows. Rows older than 24 months are removed by revenue_cleanup(), and a
-- brand's data can be deleted at any time from the tab. Idempotent.

create table if not exists revenue_uploads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  filename text check (char_length(filename) <= 200),
  deal_count integer not null default 0,
  skipped integer not null default 0,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  rules_version text not null,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists revenue_uploads_project_idx on revenue_uploads (project_id, created_at desc);

create table if not exists revenue_deals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  upload_id uuid not null references revenue_uploads(id) on delete cascade,
  external_id text check (char_length(external_id) <= 100),
  company text not null check (char_length(company) between 1 and 200),
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null check (status in ('won', 'lost', 'open')),
  closed_at date,
  ga4_channel text check (char_length(ga4_channel) <= 120),
  landing_page text check (char_length(landing_page) <= 500),
  self_reported text check (char_length(self_reported) <= 2000),
  call_note text check (char_length(call_note) <= 2000),
  -- Classification (spec "deal_source"); one per deal in the MVP.
  source text not null,
  is_ai boolean not null default false,
  confidence text not null check (confidence in ('high', 'medium', 'low')),
  evidence text not null default '',
  method text check (method in ('self_reported', 'call_note', 'both', 'manual')),
  rules_version text not null,
  overridden_by uuid references auth.users(id) on delete set null,
  overridden_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists revenue_deals_project_idx on revenue_deals (project_id, status);

-- What an ad platform claims for paid search, entered by the customer to compare with CRM revenue.
create table if not exists revenue_settings (
  project_id uuid primary key references projects(id) on delete cascade,
  paid_claimed numeric(14, 2) check (paid_claimed >= 0),
  updated_at timestamptz not null default now()
);

-- Who uploaded, viewed, exported, overrode or deleted deal data. Service-role only.
create table if not exists revenue_audit (
  id bigserial primary key,
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('upload', 'view', 'export', 'override', 'delete')),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists revenue_audit_project_idx on revenue_audit (project_id, created_at desc);

alter table revenue_uploads enable row level security;
alter table revenue_deals enable row level security;
alter table revenue_settings enable row level security;
alter table revenue_audit enable row level security;

drop policy if exists "revenue_uploads_select_members" on revenue_uploads;
create policy "revenue_uploads_select_members" on revenue_uploads for select to authenticated using (is_org_member(org_id_for_project(project_id)));
drop policy if exists "revenue_deals_select_members" on revenue_deals;
create policy "revenue_deals_select_members" on revenue_deals for select to authenticated using (is_org_member(org_id_for_project(project_id)));
drop policy if exists "revenue_settings_select_members" on revenue_settings;
create policy "revenue_settings_select_members" on revenue_settings for select to authenticated using (is_org_member(org_id_for_project(project_id)));

revoke all on revenue_uploads, revenue_deals, revenue_settings, revenue_audit from anon, authenticated;
grant select on revenue_uploads, revenue_deals, revenue_settings to authenticated;
grant select, insert, update, delete on revenue_uploads, revenue_deals, revenue_settings, revenue_audit to service_role;
grant usage, select on sequence revenue_audit_id_seq to service_role;

-- Retention: deal data is kept for 24 months after upload; the audit trail for 36.
create or replace function revenue_cleanup()
returns void
language sql
security definer
set search_path = public
as $$
  delete from revenue_uploads where created_at < now() - interval '24 months';
  delete from revenue_audit where created_at < now() - interval '36 months';
$$;
revoke all on function revenue_cleanup() from public, anon, authenticated;
grant execute on function revenue_cleanup() to service_role;

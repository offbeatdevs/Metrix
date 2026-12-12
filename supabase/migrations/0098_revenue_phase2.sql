-- Revenue tab, phase 2 pieces that need no outside app registration:
--   * original_source: what the rules said before a person corrected a deal, so corrections can be reviewed
--   * transcript_note: the AI mention found in an uploaded call transcript (an excerpt, never the transcript)
--   * hash_company_names: store company names as codes instead of readable names
--   * revenue_crm_connections: a read-only HubSpot private-app token per brand, stored ENCRYPTED by the app
--     (AES-256-GCM, key GSC_TOKEN_KEY, never in the database), never readable by signed-in users.
-- Idempotent.

alter table revenue_deals add column if not exists original_source text;
alter table revenue_deals add column if not exists transcript_note text check (char_length(transcript_note) <= 1000);
alter table revenue_settings add column if not exists hash_company_names boolean not null default false;

create table if not exists revenue_crm_connections (
  project_id uuid primary key references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  provider text not null check (provider in ('hubspot')),
  token_enc text not null,
  portal_id text,
  -- HubSpot internal names of the deal properties holding the buyer's own answer and the call note.
  self_reported_property text check (self_reported_property ~ '^[a-z][a-z0-9_]{0,99}$'),
  call_note_property text check (call_note_property ~ '^[a-z][a-z0-9_]{0,99}$'),
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  last_error text,
  deal_count integer not null default 0
);

alter table revenue_crm_connections enable row level security;
drop policy if exists "revenue_crm_select_members" on revenue_crm_connections;
create policy "revenue_crm_select_members" on revenue_crm_connections for select to authenticated using (is_org_member(org_id));
revoke all on revenue_crm_connections from anon, authenticated;
-- The token column is deliberately left out.
grant select (project_id, org_id, provider, portal_id, self_reported_property, call_note_property, connected_at, last_synced_at, last_error, deal_count)
  on revenue_crm_connections to authenticated;
grant select, insert, update, delete on revenue_crm_connections to service_role;

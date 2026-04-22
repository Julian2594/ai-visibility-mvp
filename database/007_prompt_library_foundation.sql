create extension if not exists pgcrypto;

alter table public.analysis_items
  add column if not exists evaluator_version text,
  add column if not exists prompt_set_key text,
  add column if not exists prompt_set_version text,
  add column if not exists prompt_origin text,
  add column if not exists counts_toward_visibility_score boolean,
  add column if not exists prompt_library_id uuid,
  add column if not exists prompt_candidate_id uuid;

alter table public.analysis_runs
  add column if not exists kpi_schema_version text,
  add column if not exists rule_manifest_json jsonb default '{}'::jsonb;

update public.analysis_items
set
  evaluator_version = coalesce(evaluator_version, 'analysis_normalizer_v1'),
  prompt_set_key = coalesce(prompt_set_key, 'core'),
  prompt_set_version = coalesce(prompt_set_version, 'core_v1'),
  prompt_origin = coalesce(prompt_origin, 'legacy_rule_file'),
  counts_toward_visibility_score = coalesce(counts_toward_visibility_score, true)
where evaluator_version is null
   or prompt_set_key is null
   or prompt_set_version is null
   or prompt_origin is null
   or counts_toward_visibility_score is null;

update public.analysis_runs
set
  kpi_schema_version = coalesce(kpi_schema_version, 'analysis_item_result_v1'),
  rule_manifest_json = case
    when rule_manifest_json is null or rule_manifest_json = '{}'::jsonb then
      jsonb_build_object(
        'prompt_set_key', 'core',
        'prompt_set_version', 'core_v1',
        'prompt_origin', 'legacy_rule_file',
        'rule_version', rule_version
      )
    else rule_manifest_json
  end
where kpi_schema_version is null
   or rule_manifest_json is null
   or rule_manifest_json = '{}'::jsonb;

alter table public.analysis_items
  alter column evaluator_version set default 'analysis_normalizer_v1',
  alter column evaluator_version set not null,
  alter column prompt_set_key set default 'core',
  alter column prompt_set_key set not null,
  alter column prompt_set_version set default 'core_v1',
  alter column prompt_set_version set not null,
  alter column prompt_origin set default 'legacy_rule_file',
  alter column prompt_origin set not null,
  alter column counts_toward_visibility_score set default true,
  alter column counts_toward_visibility_score set not null;

alter table public.analysis_runs
  alter column kpi_schema_version set default 'analysis_item_result_v1',
  alter column kpi_schema_version set not null,
  alter column rule_manifest_json set default '{}'::jsonb,
  alter column rule_manifest_json set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'analysis_runs_rule_manifest_json_is_object'
      and conrelid = 'public.analysis_runs'::regclass
  ) then
    alter table public.analysis_runs
      add constraint analysis_runs_rule_manifest_json_is_object
      check (jsonb_typeof(rule_manifest_json) = 'object');
  end if;
end
$$;

create table if not exists public.prompt_library (
  id uuid primary key default gen_random_uuid(),
  prompt_text text not null,
  prompt_hash text not null unique,
  sector_key text,
  target_type text,
  geo_scope text,
  geo_name text,
  language_code text,
  locale text,
  persona_key text,
  intent_stage text,
  prompt_bucket text,
  source_type text not null,
  lifecycle_status text not null,
  is_core boolean not null default false,
  is_active boolean not null default true,
  rule_version text,
  core_prompt_set_version text,
  quality_score numeric,
  relevance_score numeric,
  discrimination_score numeric,
  stability_score numeric,
  evidence_richness_score numeric,
  actionability_score numeric,
  times_used integer not null default 0,
  last_used_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  risk_flags jsonb not null default '[]'::jsonb,
  supersedes_prompt_id uuid null references public.prompt_library (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint prompt_library_target_type_valid check (
    target_type is null or target_type in ('website', 'service', 'product', 'brand')
  ),
  constraint prompt_library_source_type_valid check (
    source_type in (
      'legacy_rule_file',
      'rule_file',
      'manual_seed',
      'manual_import',
      'prompt_candidate',
      'optimizer'
    )
  ),
  constraint prompt_library_lifecycle_status_valid check (
    lifecycle_status in ('draft', 'approved', 'retired', 'archived')
  ),
  constraint prompt_library_times_used_non_negative check (times_used >= 0),
  constraint prompt_library_metadata_is_object check (jsonb_typeof(metadata) = 'object'),
  constraint prompt_library_risk_flags_is_array check (jsonb_typeof(risk_flags) = 'array'),
  constraint prompt_library_core_version_required check (
    is_core = false or core_prompt_set_version is not null
  ),
  constraint prompt_library_supersedes_self_check check (
    supersedes_prompt_id is null or supersedes_prompt_id <> id
  )
);

create table if not exists public.prompt_sets (
  id uuid primary key default gen_random_uuid(),
  set_key text not null,
  set_type text not null,
  set_version text not null,
  name text not null,
  description text,
  status text not null,
  compatibility_notes text,
  selection_policy jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint prompt_sets_set_key_version_unique unique (set_key, set_version),
  constraint prompt_sets_set_type_valid check (
    set_type in ('core', 'diagnostic', 'exploratory')
  ),
  constraint prompt_sets_status_valid check (
    status in ('draft', 'active', 'deprecated', 'archived')
  ),
  constraint prompt_sets_selection_policy_is_object check (
    jsonb_typeof(selection_policy) = 'object'
  )
);

create table if not exists public.prompt_set_items (
  id uuid primary key default gen_random_uuid(),
  prompt_set_id uuid not null references public.prompt_sets (id) on delete cascade,
  prompt_library_id uuid not null references public.prompt_library (id),
  role text not null,
  prompt_bucket text,
  counts_toward_visibility_score boolean not null default false,
  weight numeric not null default 1,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint prompt_set_items_prompt_set_prompt_unique unique (prompt_set_id, prompt_library_id),
  constraint prompt_set_items_weight_positive check (weight > 0)
);

create table if not exists public.kpi_evaluator_versions (
  id uuid primary key default gen_random_uuid(),
  evaluator_version text not null unique,
  evaluator_name text not null,
  kpi_schema_version text not null,
  output_schema jsonb not null default '{}'::jsonb,
  normalization_notes text,
  status text not null default 'active',
  activated_at timestamptz,
  deprecated_at timestamptz,
  created_at timestamptz not null default now(),
  constraint kpi_evaluator_versions_output_schema_is_object check (
    jsonb_typeof(output_schema) = 'object'
  ),
  constraint kpi_evaluator_versions_status_valid check (
    status in ('draft', 'active', 'deprecated', 'archived')
  ),
  constraint kpi_evaluator_versions_deprecation_window check (
    deprecated_at is null
    or activated_at is null
    or deprecated_at >= activated_at
  )
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'analysis_items_prompt_library_id_fkey'
      and conrelid = 'public.analysis_items'::regclass
  ) then
    alter table public.analysis_items
      add constraint analysis_items_prompt_library_id_fkey
      foreign key (prompt_library_id)
      references public.prompt_library (id);
  end if;
end
$$;

insert into public.prompt_sets (
  set_key,
  set_type,
  set_version,
  name,
  description,
  status,
  compatibility_notes,
  selection_policy
)
select
  'core',
  'core',
  'core_v1',
  'Legacy Core V1',
  'Compatibility-preserving legacy prompt set for existing analysis items.',
  'active',
  'Represents the legacy rule-file prompt pack before prompt library import.',
  jsonb_build_object(
    'source', 'legacy_rule_file',
    'visibility_score_scope', 'core_only'
  )
where not exists (
  select 1
  from public.prompt_sets
  where set_key = 'core'
    and set_version = 'core_v1'
);

insert into public.kpi_evaluator_versions (
  evaluator_version,
  evaluator_name,
  kpi_schema_version,
  output_schema,
  normalization_notes,
  status,
  activated_at
)
select
  'analysis_normalizer_v1',
  'Analysis Normalizer',
  'analysis_item_result_v1',
  jsonb_build_object(
    'schema_name', 'analysis_item_result',
    'schema_version', 'analysis_item_result_v1'
  ),
  'Legacy MVP structured analysis item evaluator and normalizer.',
  'active',
  now()
where not exists (
  select 1
  from public.kpi_evaluator_versions
  where evaluator_version = 'analysis_normalizer_v1'
);

create index if not exists analysis_items_prompt_set_key_version_idx
  on public.analysis_items (prompt_set_key, prompt_set_version);

create index if not exists analysis_items_evaluator_version_idx
  on public.analysis_items (evaluator_version);

create index if not exists analysis_items_counts_toward_visibility_score_idx
  on public.analysis_items (counts_toward_visibility_score);

create index if not exists analysis_items_prompt_library_id_idx
  on public.analysis_items (prompt_library_id);

create index if not exists analysis_runs_kpi_schema_version_idx
  on public.analysis_runs (kpi_schema_version);

create index if not exists prompt_library_sector_key_idx
  on public.prompt_library (sector_key);

create index if not exists prompt_library_geo_scope_geo_name_idx
  on public.prompt_library (geo_scope, geo_name);

create index if not exists prompt_library_prompt_bucket_idx
  on public.prompt_library (prompt_bucket);

create index if not exists prompt_library_source_type_idx
  on public.prompt_library (source_type);

create index if not exists prompt_library_lifecycle_status_idx
  on public.prompt_library (lifecycle_status);

create index if not exists prompt_library_created_at_idx
  on public.prompt_library (created_at);

create index if not exists prompt_sets_set_type_idx
  on public.prompt_sets (set_type);

create index if not exists prompt_sets_set_version_idx
  on public.prompt_sets (set_version);

create index if not exists prompt_sets_created_at_idx
  on public.prompt_sets (created_at);

create index if not exists prompt_set_items_prompt_set_id_sort_order_idx
  on public.prompt_set_items (prompt_set_id, sort_order);

create index if not exists prompt_set_items_prompt_library_id_idx
  on public.prompt_set_items (prompt_library_id);

create index if not exists kpi_evaluator_versions_kpi_schema_version_idx
  on public.kpi_evaluator_versions (kpi_schema_version);

create index if not exists kpi_evaluator_versions_status_idx
  on public.kpi_evaluator_versions (status);

create index if not exists kpi_evaluator_versions_created_at_idx
  on public.kpi_evaluator_versions (created_at);

drop trigger if exists set_prompt_library_updated_at on public.prompt_library;
create trigger set_prompt_library_updated_at
before update on public.prompt_library
for each row
execute function public.set_updated_at();

drop trigger if exists set_prompt_sets_updated_at on public.prompt_sets;
create trigger set_prompt_sets_updated_at
before update on public.prompt_sets
for each row
execute function public.set_updated_at();

alter table public.prompt_library enable row level security;
alter table public.prompt_sets enable row level security;
alter table public.prompt_set_items enable row level security;
alter table public.kpi_evaluator_versions enable row level security;

grant all on public.prompt_library to service_role;
grant all on public.prompt_sets to service_role;
grant all on public.prompt_set_items to service_role;
grant all on public.kpi_evaluator_versions to service_role;

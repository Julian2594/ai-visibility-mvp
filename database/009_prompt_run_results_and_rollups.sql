create extension if not exists pgcrypto;

create table if not exists public.prompt_run_results (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  analysis_run_id uuid not null references public.analysis_runs (id) on delete cascade,
  analysis_item_id uuid null references public.analysis_items (id) on delete set null,
  prompt_library_id uuid null references public.prompt_library (id) on delete set null,
  prompt_candidate_id uuid null references public.prompt_candidates (id) on delete set null,
  prompt_set_id uuid null references public.prompt_sets (id) on delete set null,
  prompt_set_item_id uuid null references public.prompt_set_items (id) on delete set null,
  prompt_set_key text not null,
  prompt_set_version text not null,
  prompt_role text not null,
  prompt_bucket text,
  prompt_origin text,
  counts_toward_visibility_score boolean not null default false,
  evaluator_version text not null,
  kpi_schema_version text not null,
  model_provider text,
  model_name text,
  model_params jsonb not null default '{}'::jsonb,
  prompt_text text not null,
  raw_answer text,
  raw_citations jsonb not null default '[]'::jsonb,
  evaluator_output jsonb not null default '{}'::jsonb,
  target_mentioned boolean,
  target_rank_position integer,
  target_sentiment text,
  recommendation_strength text,
  competitor_mentions_count integer,
  competitor_results jsonb not null default '[]'::jsonb,
  owned_citation_count integer not null default 0,
  third_party_citation_count integer not null default 0,
  citation_count integer not null default 0,
  evidence_richness_score numeric,
  actionability_score numeric,
  confidence_score numeric,
  visibility_score numeric,
  error_message text,
  created_at timestamptz not null default now(),
  constraint prompt_run_results_model_params_is_object check (
    jsonb_typeof(model_params) = 'object'
  ),
  constraint prompt_run_results_raw_citations_is_array check (
    jsonb_typeof(raw_citations) = 'array'
  ),
  constraint prompt_run_results_evaluator_output_is_object check (
    jsonb_typeof(evaluator_output) = 'object'
  ),
  constraint prompt_run_results_competitor_results_is_array check (
    jsonb_typeof(competitor_results) = 'array'
  ),
  constraint prompt_run_results_target_rank_position_positive check (
    target_rank_position is null or target_rank_position > 0
  ),
  constraint prompt_run_results_competitor_mentions_count_non_negative check (
    competitor_mentions_count is null or competitor_mentions_count >= 0
  ),
  constraint prompt_run_results_owned_citation_count_non_negative check (
    owned_citation_count >= 0
  ),
  constraint prompt_run_results_third_party_citation_count_non_negative check (
    third_party_citation_count >= 0
  ),
  constraint prompt_run_results_citation_count_non_negative check (
    citation_count >= 0
  )
);

create table if not exists public.prompt_performance_rollups (
  id uuid primary key default gen_random_uuid(),
  prompt_library_id uuid not null references public.prompt_library (id) on delete cascade,
  prompt_set_id uuid null references public.prompt_sets (id) on delete set null,
  window_start date not null,
  window_end date not null,
  platform text,
  evaluator_version text,
  kpi_schema_version text,
  times_used integer not null default 0,
  mention_rate numeric,
  recommendation_rate numeric,
  top_3_rate numeric,
  top_recommendation_rate numeric,
  passing_mention_rate numeric,
  average_target_rank numeric,
  average_visibility_score numeric,
  average_competitor_mentions numeric,
  relevance_score numeric,
  discrimination_score numeric,
  stability_score numeric,
  evidence_richness_score numeric,
  actionability_score numeric,
  quality_score numeric,
  recommendation jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint prompt_performance_rollups_window_range_valid check (
    window_end >= window_start
  ),
  constraint prompt_performance_rollups_times_used_non_negative check (
    times_used >= 0
  ),
  constraint prompt_performance_rollups_recommendation_is_object check (
    jsonb_typeof(recommendation) = 'object'
  ),
  constraint prompt_performance_rollups_mention_rate_range check (
    mention_rate is null or (mention_rate >= 0 and mention_rate <= 1)
  ),
  constraint prompt_performance_rollups_recommendation_rate_range check (
    recommendation_rate is null or (recommendation_rate >= 0 and recommendation_rate <= 1)
  ),
  constraint prompt_performance_rollups_top_3_rate_range check (
    top_3_rate is null or (top_3_rate >= 0 and top_3_rate <= 1)
  ),
  constraint prompt_performance_rollups_top_recommendation_rate_range check (
    top_recommendation_rate is null or (top_recommendation_rate >= 0 and top_recommendation_rate <= 1)
  ),
  constraint prompt_performance_rollups_passing_mention_rate_range check (
    passing_mention_rate is null or (passing_mention_rate >= 0 and passing_mention_rate <= 1)
  ),
  constraint prompt_performance_rollups_average_target_rank_positive check (
    average_target_rank is null or average_target_rank > 0
  )
);

create unique index if not exists prompt_performance_rollups_window_unique_idx
  on public.prompt_performance_rollups (
    prompt_library_id,
    prompt_set_id,
    window_start,
    window_end,
    platform,
    evaluator_version,
    kpi_schema_version
  ) nulls not distinct;

create index if not exists prompt_run_results_project_id_idx
  on public.prompt_run_results (project_id);

create index if not exists prompt_run_results_analysis_run_id_idx
  on public.prompt_run_results (analysis_run_id);

create index if not exists prompt_run_results_analysis_item_id_idx
  on public.prompt_run_results (analysis_item_id);

create index if not exists prompt_run_results_prompt_library_id_idx
  on public.prompt_run_results (prompt_library_id);

create index if not exists prompt_run_results_prompt_candidate_id_idx
  on public.prompt_run_results (prompt_candidate_id);

create index if not exists prompt_run_results_prompt_set_key_idx
  on public.prompt_run_results (prompt_set_key);

create index if not exists prompt_run_results_prompt_role_idx
  on public.prompt_run_results (prompt_role);

create index if not exists prompt_run_results_counts_toward_visibility_score_idx
  on public.prompt_run_results (counts_toward_visibility_score);

create index if not exists prompt_run_results_evaluator_version_idx
  on public.prompt_run_results (evaluator_version);

create index if not exists prompt_run_results_kpi_schema_version_idx
  on public.prompt_run_results (kpi_schema_version);

create index if not exists prompt_run_results_created_at_idx
  on public.prompt_run_results (created_at);

create index if not exists prompt_performance_rollups_prompt_library_id_idx
  on public.prompt_performance_rollups (prompt_library_id);

create index if not exists prompt_performance_rollups_window_start_window_end_idx
  on public.prompt_performance_rollups (window_start, window_end);

create index if not exists prompt_performance_rollups_evaluator_version_kpi_schema_version_idx
  on public.prompt_performance_rollups (evaluator_version, kpi_schema_version);

create index if not exists prompt_performance_rollups_quality_score_idx
  on public.prompt_performance_rollups (quality_score);

alter table public.prompt_run_results enable row level security;
alter table public.prompt_performance_rollups enable row level security;

grant all on public.prompt_run_results to service_role;
grant all on public.prompt_performance_rollups to service_role;

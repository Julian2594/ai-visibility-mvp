create extension if not exists pgcrypto;

create table if not exists public.prompt_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid null references public.projects (id) on delete set null,
  analysis_run_id uuid null references public.analysis_runs (id) on delete set null,
  source_prompt_set_id uuid null references public.prompt_sets (id) on delete set null,
  job_type text not null,
  status text not null,
  sector_key text,
  target_type text,
  geo_scope text,
  geo_name text,
  language_code text,
  generator_version text,
  model_provider text,
  model_name text,
  input_context jsonb not null default '{}'::jsonb,
  raw_response jsonb,
  output_summary jsonb not null default '{}'::jsonb,
  validation_errors jsonb not null default '[]'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint prompt_generation_jobs_job_type_valid check (
    job_type in (
      'exploratory_generation',
      'optimizer_suggestion_generation',
      'candidate_validation',
      'other'
    )
  ),
  constraint prompt_generation_jobs_status_valid check (
    status in ('pending', 'running', 'completed', 'failed', 'cancelled')
  ),
  constraint prompt_generation_jobs_target_type_valid check (
    target_type is null or target_type in ('website', 'service', 'product', 'brand')
  ),
  constraint prompt_generation_jobs_input_context_is_object check (
    jsonb_typeof(input_context) = 'object'
  ),
  constraint prompt_generation_jobs_output_summary_is_object check (
    jsonb_typeof(output_summary) = 'object'
  ),
  constraint prompt_generation_jobs_validation_errors_is_array check (
    jsonb_typeof(validation_errors) = 'array'
  ),
  constraint prompt_generation_jobs_completed_at_required_for_terminal_status check (
    status not in ('completed', 'failed', 'cancelled') or completed_at is not null
  ),
  constraint prompt_generation_jobs_completed_at_terminal_only check (
    completed_at is null or status in ('completed', 'failed', 'cancelled')
  )
);

create table if not exists public.prompt_candidates (
  id uuid primary key default gen_random_uuid(),
  generation_job_id uuid null references public.prompt_generation_jobs (id) on delete set null,
  candidate_text text not null,
  candidate_hash text not null,
  sector_key text,
  target_type text,
  geo_scope text,
  geo_name text,
  language_code text,
  persona_key text,
  intent_stage text,
  prompt_bucket text,
  source_type text not null,
  validation_status text not null,
  review_status text not null,
  promotion_status text not null,
  rejection_reason text,
  validation_errors jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  reviewed_by text,
  reviewed_at timestamptz,
  promoted_prompt_library_id uuid null references public.prompt_library (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint prompt_candidates_target_type_valid check (
    target_type is null or target_type in ('website', 'service', 'product', 'brand')
  ),
  constraint prompt_candidates_validation_status_valid check (
    validation_status in ('pending', 'valid', 'invalid')
  ),
  constraint prompt_candidates_review_status_valid check (
    review_status in ('pending', 'approved', 'rejected', 'archived')
  ),
  constraint prompt_candidates_promotion_status_valid check (
    promotion_status in ('not_promoted', 'promoted', 'archived')
  ),
  constraint prompt_candidates_validation_errors_is_array check (
    jsonb_typeof(validation_errors) = 'array'
  ),
  constraint prompt_candidates_metadata_is_object check (
    jsonb_typeof(metadata) = 'object'
  ),
  constraint prompt_candidates_reviewed_at_requires_reviewer check (
    reviewed_at is null or reviewed_by is not null
  ),
  constraint prompt_candidates_rejection_reason_required_when_rejected check (
    review_status <> 'rejected' or rejection_reason is not null
  ),
  constraint prompt_candidates_rejection_reason_only_when_rejected check (
    rejection_reason is null or review_status = 'rejected'
  ),
  constraint prompt_candidates_promoted_prompt_library_id_requires_promoted check (
    promoted_prompt_library_id is null or promotion_status = 'promoted'
  ),
  constraint prompt_candidates_promoted_status_requires_prompt_library_id check (
    promotion_status <> 'promoted' or promoted_prompt_library_id is not null
  ),
  constraint prompt_candidates_archived_statuses_align check (
    promotion_status <> 'archived' or review_status = 'archived'
  )
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'analysis_items_prompt_candidate_id_fkey'
      and conrelid = 'public.analysis_items'::regclass
  ) then
    alter table public.analysis_items
      add constraint analysis_items_prompt_candidate_id_fkey
      foreign key (prompt_candidate_id)
      references public.prompt_candidates (id)
      on delete set null;
  end if;
end
$$;

create index if not exists prompt_generation_jobs_project_id_idx
  on public.prompt_generation_jobs (project_id);

create index if not exists prompt_generation_jobs_analysis_run_id_idx
  on public.prompt_generation_jobs (analysis_run_id);

create index if not exists prompt_generation_jobs_source_prompt_set_id_idx
  on public.prompt_generation_jobs (source_prompt_set_id);

create index if not exists prompt_generation_jobs_job_type_idx
  on public.prompt_generation_jobs (job_type);

create index if not exists prompt_generation_jobs_status_idx
  on public.prompt_generation_jobs (status);

create index if not exists prompt_generation_jobs_created_at_idx
  on public.prompt_generation_jobs (created_at);

create index if not exists prompt_candidates_generation_job_id_idx
  on public.prompt_candidates (generation_job_id);

create unique index if not exists prompt_candidates_candidate_hash_idx
  on public.prompt_candidates (candidate_hash);

create index if not exists prompt_candidates_sector_key_idx
  on public.prompt_candidates (sector_key);

create index if not exists prompt_candidates_prompt_bucket_idx
  on public.prompt_candidates (prompt_bucket);

create index if not exists prompt_candidates_validation_status_idx
  on public.prompt_candidates (validation_status);

create index if not exists prompt_candidates_review_status_idx
  on public.prompt_candidates (review_status);

create index if not exists prompt_candidates_promotion_status_idx
  on public.prompt_candidates (promotion_status);

create index if not exists prompt_candidates_created_at_idx
  on public.prompt_candidates (created_at);

create index if not exists prompt_candidates_promoted_prompt_library_id_idx
  on public.prompt_candidates (promoted_prompt_library_id);

create index if not exists analysis_items_prompt_candidate_id_idx
  on public.analysis_items (prompt_candidate_id);

drop trigger if exists set_prompt_candidates_updated_at on public.prompt_candidates;
create trigger set_prompt_candidates_updated_at
before update on public.prompt_candidates
for each row
execute function public.set_updated_at();

alter table public.prompt_generation_jobs enable row level security;
alter table public.prompt_candidates enable row level security;

grant all on public.prompt_generation_jobs to service_role;
grant all on public.prompt_candidates to service_role;

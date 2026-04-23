alter table public.prompt_performance_rollups
  add column if not exists prompt_set_version text;

update public.prompt_performance_rollups as rollups
set prompt_set_version = prompt_sets.set_version
from public.prompt_sets
where rollups.prompt_set_id = prompt_sets.id
  and rollups.prompt_set_version is null;

drop index if exists prompt_performance_rollups_window_unique_idx;

create unique index if not exists prompt_performance_rollups_window_unique_idx
  on public.prompt_performance_rollups (
    prompt_library_id,
    prompt_set_id,
    prompt_set_version,
    window_start,
    window_end,
    platform,
    evaluator_version,
    kpi_schema_version
  ) nulls not distinct;

create index if not exists prompt_performance_rollups_prompt_set_version_idx
  on public.prompt_performance_rollups (prompt_set_version);

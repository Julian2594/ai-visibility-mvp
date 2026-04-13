create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.analysis_item_competitor_count(item jsonb)
returns integer
language sql
immutable
as $$
  select coalesce(
    case
      when jsonb_typeof(item -> 'competitors_mentioned') = 'array'
        then jsonb_array_length(item -> 'competitors_mentioned')
    end,
    case
      when jsonb_typeof(item -> 'competitor_mentions') = 'array'
        then jsonb_array_length(item -> 'competitor_mentions')
    end,
    case
      when jsonb_typeof(item -> 'competitors') = 'array'
        then jsonb_array_length(item -> 'competitors')
    end,
    case
      when jsonb_typeof(item #> '{summary,competitors_mentioned}') = 'array'
        then jsonb_array_length(item #> '{summary,competitors_mentioned}')
    end,
    case
      when jsonb_typeof(item #> '{summary,competitor_mentions}') = 'array'
        then jsonb_array_length(item #> '{summary,competitor_mentions}')
    end,
    case
      when jsonb_typeof(item -> 'competitor_count') = 'number'
        then greatest((item ->> 'competitor_count')::integer, 0)
    end,
    0
  );
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('website', 'service', 'product', 'brand')),
  name text not null,
  website_url text,
  category text,
  market text,
  country text,
  description text,
  aliases jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_aliases_is_array check (jsonb_typeof(aliases) = 'array')
);

create table if not exists public.competitors (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  website_url text,
  aliases jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint competitors_aliases_is_array check (jsonb_typeof(aliases) = 'array')
);

create table if not exists public.analysis_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  status text not null default 'pending',
  mode text not null default 'web_assisted',
  rule_version text not null,
  project_snapshot jsonb not null,
  summary_json jsonb not null default '{}'::jsonb,
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint analysis_runs_project_snapshot_is_object check (jsonb_typeof(project_snapshot) = 'object'),
  constraint analysis_runs_summary_json_is_object check (jsonb_typeof(summary_json) = 'object')
);

create table if not exists public.analysis_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.analysis_runs (id) on delete cascade,
  prompt_key text not null,
  prompt_bucket text not null,
  prompt_text text not null,
  status text not null default 'pending',
  raw_output text,
  parsed_output jsonb not null default '{}'::jsonb,
  target_mentioned boolean,
  target_rank_position integer,
  source_urls jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint analysis_items_parsed_output_is_object check (jsonb_typeof(parsed_output) = 'object'),
  constraint analysis_items_source_urls_is_array check (jsonb_typeof(source_urls) = 'array')
);

create index if not exists projects_user_id_idx
  on public.projects (user_id);

create index if not exists competitors_project_id_idx
  on public.competitors (project_id);

create index if not exists analysis_runs_user_id_idx
  on public.analysis_runs (user_id);

create index if not exists analysis_runs_project_id_idx
  on public.analysis_runs (project_id);

create index if not exists analysis_items_run_id_idx
  on public.analysis_items (run_id);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

drop trigger if exists set_projects_updated_at on public.projects;
create trigger set_projects_updated_at
before update on public.projects
for each row
execute function public.set_updated_at();

drop trigger if exists set_competitors_updated_at on public.competitors;
create trigger set_competitors_updated_at
before update on public.competitors
for each row
execute function public.set_updated_at();

drop trigger if exists set_analysis_runs_updated_at on public.analysis_runs;
create trigger set_analysis_runs_updated_at
before update on public.analysis_runs
for each row
execute function public.set_updated_at();

drop trigger if exists set_analysis_items_updated_at on public.analysis_items;
create trigger set_analysis_items_updated_at
before update on public.analysis_items
for each row
execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.competitors enable row level security;
alter table public.analysis_runs enable row level security;
alter table public.analysis_items enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
on public.profiles
for insert
to authenticated
with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "projects_select_own" on public.projects;
create policy "projects_select_own"
on public.projects
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own"
on public.projects
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own"
on public.projects
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own"
on public.projects
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "competitors_select_via_project" on public.competitors;
create policy "competitors_select_via_project"
on public.competitors
for select
to authenticated
using (
  exists (
    select 1
    from public.projects
    where projects.id = competitors.project_id
      and projects.user_id = (select auth.uid())
  )
);

drop policy if exists "competitors_insert_via_project" on public.competitors;
create policy "competitors_insert_via_project"
on public.competitors
for insert
to authenticated
with check (
  exists (
    select 1
    from public.projects
    where projects.id = competitors.project_id
      and projects.user_id = (select auth.uid())
  )
);

drop policy if exists "competitors_update_via_project" on public.competitors;
create policy "competitors_update_via_project"
on public.competitors
for update
to authenticated
using (
  exists (
    select 1
    from public.projects
    where projects.id = competitors.project_id
      and projects.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.projects
    where projects.id = competitors.project_id
      and projects.user_id = (select auth.uid())
  )
);

drop policy if exists "competitors_delete_via_project" on public.competitors;
create policy "competitors_delete_via_project"
on public.competitors
for delete
to authenticated
using (
  exists (
    select 1
    from public.projects
    where projects.id = competitors.project_id
      and projects.user_id = (select auth.uid())
  )
);

drop policy if exists "analysis_runs_select_own" on public.analysis_runs;
create policy "analysis_runs_select_own"
on public.analysis_runs
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "analysis_runs_insert_own" on public.analysis_runs;
create policy "analysis_runs_insert_own"
on public.analysis_runs
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.projects
    where projects.id = analysis_runs.project_id
      and projects.user_id = (select auth.uid())
  )
);

drop policy if exists "analysis_runs_update_own" on public.analysis_runs;
create policy "analysis_runs_update_own"
on public.analysis_runs
for update
to authenticated
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.projects
    where projects.id = analysis_runs.project_id
      and projects.user_id = (select auth.uid())
  )
);

drop policy if exists "analysis_runs_delete_own" on public.analysis_runs;
create policy "analysis_runs_delete_own"
on public.analysis_runs
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "analysis_items_select_via_run" on public.analysis_items;
create policy "analysis_items_select_via_run"
on public.analysis_items
for select
to authenticated
using (
  exists (
    select 1
    from public.analysis_runs
    where analysis_runs.id = analysis_items.run_id
      and analysis_runs.user_id = (select auth.uid())
  )
);

drop policy if exists "analysis_items_insert_via_run" on public.analysis_items;
create policy "analysis_items_insert_via_run"
on public.analysis_items
for insert
to authenticated
with check (
  exists (
    select 1
    from public.analysis_runs
    where analysis_runs.id = analysis_items.run_id
      and analysis_runs.user_id = (select auth.uid())
  )
);

drop policy if exists "analysis_items_update_via_run" on public.analysis_items;
create policy "analysis_items_update_via_run"
on public.analysis_items
for update
to authenticated
using (
  exists (
    select 1
    from public.analysis_runs
    where analysis_runs.id = analysis_items.run_id
      and analysis_runs.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.analysis_runs
    where analysis_runs.id = analysis_items.run_id
      and analysis_runs.user_id = (select auth.uid())
  )
);

drop policy if exists "analysis_items_delete_via_run" on public.analysis_items;
create policy "analysis_items_delete_via_run"
on public.analysis_items
for delete
to authenticated
using (
  exists (
    select 1
    from public.analysis_runs
    where analysis_runs.id = analysis_items.run_id
      and analysis_runs.user_id = (select auth.uid())
  )
);

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.competitors to authenticated;
grant select, insert, update, delete on public.analysis_runs to authenticated;
grant select, insert, update, delete on public.analysis_items to authenticated;

grant all on public.profiles to service_role;
grant all on public.projects to service_role;
grant all on public.competitors to service_role;
grant all on public.analysis_runs to service_role;
grant all on public.analysis_items to service_role;

create or replace view public.project_metrics
with (security_invoker = true)
as
with latest_completed_runs as (
  select
    analysis_runs.id as run_id,
    analysis_runs.project_id,
    coalesce(analysis_runs.completed_at, analysis_runs.started_at, analysis_runs.created_at) as latest_run_at,
    row_number() over (
      partition by analysis_runs.project_id
      order by
        coalesce(analysis_runs.completed_at, analysis_runs.started_at, analysis_runs.created_at) desc,
        analysis_runs.created_at desc,
        analysis_runs.id desc
    ) as run_number
  from public.analysis_runs
  where analysis_runs.status = 'completed'
),
run_item_metrics as (
  select
    analysis_items.run_id,
    coalesce(avg(case when analysis_items.target_mentioned is true then 1.0 else 0.0 end), 0) as mention_rate,
    avg(analysis_items.target_rank_position) filter (
      where analysis_items.target_mentioned is true
        and analysis_items.target_rank_position is not null
    ) as average_rank,
    coalesce(
      avg(
        case
          when jsonb_array_length(analysis_items.source_urls) > 0 then 1.0
          else 0.0
        end
      ),
      0
    ) as citation_rate,
    coalesce(
      avg(public.analysis_item_competitor_count(analysis_items.parsed_output)::numeric),
      0
    ) as competitor_share,
    coalesce(
      avg(
        case
          when analysis_items.target_rank_position between 1 and 10
            then (11 - analysis_items.target_rank_position)::numeric / 10
          else 0
        end
      ),
      0
    ) as average_rank_score
  from public.analysis_items
  group by analysis_items.run_id
)
select
  projects.id as project_id,
  latest_completed_runs.latest_run_at,
  coalesce(run_item_metrics.mention_rate, 0) as mention_rate,
  run_item_metrics.average_rank,
  coalesce(run_item_metrics.citation_rate, 0) as citation_rate,
  coalesce(run_item_metrics.competitor_share, 0) as competitor_share,
  round(
    100 * (
      (0.5 * coalesce(run_item_metrics.mention_rate, 0))
      + (0.3 * coalesce(run_item_metrics.average_rank_score, 0))
      + (0.2 * coalesce(run_item_metrics.citation_rate, 0))
    )
  )::integer as visibility_score
from public.projects
left join latest_completed_runs
  on latest_completed_runs.project_id = projects.id
 and latest_completed_runs.run_number = 1
left join run_item_metrics
  on run_item_metrics.run_id = latest_completed_runs.run_id;

grant select on public.project_metrics to authenticated;
grant select on public.project_metrics to service_role;

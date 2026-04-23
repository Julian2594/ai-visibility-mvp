create or replace view public.project_metrics_v2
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

comment on view public.project_metrics_v2 is
  'Compatibility snapshot of the legacy project_metrics rollup during the V3 cutover.';

grant select on public.project_metrics_v2 to authenticated;
grant select on public.project_metrics_v2 to service_role;

create or replace view public.project_metrics_v3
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
latest_project_runs as (
  select
    latest_completed_runs.run_id,
    latest_completed_runs.project_id,
    latest_completed_runs.latest_run_at
  from latest_completed_runs
  where latest_completed_runs.run_number = 1
),
latest_run_sources as (
  select
    latest_project_runs.run_id,
    latest_project_runs.project_id,
    latest_project_runs.latest_run_at,
    exists (
      select 1
      from public.prompt_run_results
      where prompt_run_results.analysis_run_id = latest_project_runs.run_id
    ) as has_prompt_run_results
  from latest_project_runs
),
latest_run_rows as (
  select
    latest_run_sources.project_id,
    latest_run_sources.run_id,
    latest_run_sources.latest_run_at,
    'prompt_run_results'::text as metric_source,
    prompt_run_results.prompt_set_key,
    prompt_run_results.prompt_role,
    coalesce(prompt_library.intent_stage, nullif(prompt_run_results.prompt_bucket, ''), 'unknown') as intent_key,
    prompt_run_results.prompt_bucket,
    prompt_run_results.counts_toward_visibility_score,
    prompt_run_results.target_mentioned,
    prompt_run_results.target_rank_position,
    prompt_run_results.recommendation_strength,
    prompt_run_results.target_sentiment,
    coalesce(prompt_run_results.citation_count, 0) as citation_count,
    coalesce(prompt_run_results.owned_citation_count, 0) as owned_citation_count,
    coalesce(prompt_run_results.third_party_citation_count, 0) as third_party_citation_count,
    coalesce(prompt_run_results.competitor_mentions_count, 0) as competitor_mentions_count,
    prompt_run_results.evidence_richness_score,
    prompt_run_results.actionability_score,
    prompt_run_results.confidence_score,
    prompt_run_results.competitor_results as competitor_payload
  from latest_run_sources
  join public.prompt_run_results
    on prompt_run_results.analysis_run_id = latest_run_sources.run_id
  left join public.prompt_library
    on prompt_library.id = prompt_run_results.prompt_library_id
  where latest_run_sources.has_prompt_run_results is true

  union all

  select
    latest_run_sources.project_id,
    latest_run_sources.run_id,
    latest_run_sources.latest_run_at,
    'analysis_items'::text as metric_source,
    analysis_items.prompt_set_key,
    case
      when analysis_items.prompt_set_key = 'core' then 'core'
      else null
    end as prompt_role,
    coalesce(nullif(analysis_items.prompt_bucket, ''), 'unknown') as intent_key,
    analysis_items.prompt_bucket,
    analysis_items.counts_toward_visibility_score,
    analysis_items.target_mentioned,
    analysis_items.target_rank_position,
    null::text as recommendation_strength,
    null::text as target_sentiment,
    case
      when jsonb_typeof(analysis_items.source_urls) = 'array'
        then jsonb_array_length(analysis_items.source_urls)
      else 0
    end as citation_count,
    0 as owned_citation_count,
    case
      when jsonb_typeof(analysis_items.source_urls) = 'array'
        then jsonb_array_length(analysis_items.source_urls)
      else 0
    end as third_party_citation_count,
    coalesce(public.analysis_item_competitor_count(analysis_items.parsed_output), 0) as competitor_mentions_count,
    null::numeric as evidence_richness_score,
    null::numeric as actionability_score,
    null::numeric as confidence_score,
    coalesce(
      case
        when jsonb_typeof(analysis_items.parsed_output -> 'competitors_mentioned') = 'array'
          then analysis_items.parsed_output -> 'competitors_mentioned'
      end,
      case
        when jsonb_typeof(analysis_items.parsed_output -> 'competitor_mentions') = 'array'
          then analysis_items.parsed_output -> 'competitor_mentions'
      end,
      case
        when jsonb_typeof(analysis_items.parsed_output -> 'competitors') = 'array'
          then analysis_items.parsed_output -> 'competitors'
      end,
      case
        when jsonb_typeof(analysis_items.parsed_output #> '{summary,competitors_mentioned}') = 'array'
          then analysis_items.parsed_output #> '{summary,competitors_mentioned}'
      end,
      case
        when jsonb_typeof(analysis_items.parsed_output #> '{summary,competitor_mentions}') = 'array'
          then analysis_items.parsed_output #> '{summary,competitor_mentions}'
      end,
      '[]'::jsonb
    ) as competitor_payload
  from latest_run_sources
  join public.analysis_items
    on analysis_items.run_id = latest_run_sources.run_id
  where latest_run_sources.has_prompt_run_results is false
),
run_source_summary as (
  select
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    min(latest_run_rows.metric_source) as metric_source,
    count(*) as total_prompt_count,
    count(*) filter (
      where latest_run_rows.prompt_set_key = 'core'
         or latest_run_rows.prompt_role = 'core'
    ) as core_prompt_count,
    count(*) filter (
      where latest_run_rows.prompt_set_key = 'diagnostic'
         or latest_run_rows.prompt_role = 'diagnostic'
    ) as diagnostic_prompt_count,
    count(*) filter (
      where latest_run_rows.prompt_set_key = 'exploratory'
         or latest_run_rows.prompt_role = 'exploratory'
    ) as exploratory_prompt_count,
    count(*) filter (
      where not (
        latest_run_rows.prompt_set_key = 'core'
        or latest_run_rows.prompt_role = 'core'
      )
    ) as supporting_prompt_count
  from latest_run_rows
  group by latest_run_rows.project_id, latest_run_rows.run_id
),
-- This is the main-score guardrail:
-- only rows that are explicitly marked as score-eligible and belong to
-- the core prompt set / role can influence AI Visibility Score.
scored_core_rows as (
  select
    latest_run_rows.*
  from latest_run_rows
  where latest_run_rows.counts_toward_visibility_score is true
    and (
      latest_run_rows.prompt_set_key = 'core'
      or latest_run_rows.prompt_role = 'core'
    )
),
core_metrics as (
  select
    scored_core_rows.project_id,
    scored_core_rows.run_id,
    count(*) as visibility_scored_prompt_count,
    count(*) filter (where scored_core_rows.target_mentioned is true) as core_mentions_count,
    coalesce(
      avg(case when scored_core_rows.target_mentioned is true then 1.0 else 0.0 end),
      0
    ) as mention_rate,
    avg(scored_core_rows.target_rank_position) filter (
      where scored_core_rows.target_mentioned is true
        and scored_core_rows.target_rank_position is not null
    ) as average_rank,
    coalesce(
      avg(
        case
          when scored_core_rows.citation_count > 0 then 1.0
          else 0.0
        end
      ),
      0
    ) as citation_rate,
    coalesce(avg(scored_core_rows.competitor_mentions_count::numeric), 0) as competitor_share,
    coalesce(
      avg(
        case
          when scored_core_rows.target_rank_position between 1 and 10
            then (11 - scored_core_rows.target_rank_position)::numeric / 10
          else 0
        end
      ),
      0
    ) as average_rank_score
  from scored_core_rows
  group by scored_core_rows.project_id, scored_core_rows.run_id
),
intent_metrics as (
  select
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    latest_run_rows.intent_key,
    count(*) as prompt_count,
    count(*) filter (
      where latest_run_rows.prompt_set_key = 'core'
         or latest_run_rows.prompt_role = 'core'
    ) as core_prompt_count,
    count(*) filter (
      where not (
        latest_run_rows.prompt_set_key = 'core'
        or latest_run_rows.prompt_role = 'core'
      )
    ) as supporting_prompt_count,
    coalesce(
      avg(case when latest_run_rows.target_mentioned is true then 1.0 else 0.0 end),
      0
    ) as mention_rate,
    avg(latest_run_rows.target_rank_position) filter (
      where latest_run_rows.target_mentioned is true
        and latest_run_rows.target_rank_position is not null
    ) as average_rank,
    coalesce(
      avg(
        case
          when latest_run_rows.citation_count > 0 then 1.0
          else 0.0
        end
      ),
      0
    ) as citation_rate,
    coalesce(avg(latest_run_rows.competitor_mentions_count::numeric), 0) as competitor_share,
    coalesce(
      avg(
        case
          when latest_run_rows.target_rank_position between 1 and 10
            then (11 - latest_run_rows.target_rank_position)::numeric / 10
          else 0
        end
      ),
      0
    ) as average_rank_score
  from latest_run_rows
  group by
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    latest_run_rows.intent_key
),
search_intent_breakdown as (
  select
    intent_metrics.project_id,
    intent_metrics.run_id,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'intent_key', intent_metrics.intent_key,
          'prompt_count', intent_metrics.prompt_count,
          'core_prompt_count', intent_metrics.core_prompt_count,
          'supporting_prompt_count', intent_metrics.supporting_prompt_count,
          'mention_rate', round(intent_metrics.mention_rate::numeric, 4),
          'average_rank', round(intent_metrics.average_rank::numeric, 2),
          'citation_rate', round(intent_metrics.citation_rate::numeric, 4),
          'competitor_share', round(intent_metrics.competitor_share::numeric, 4),
          'visibility_score', round(
            100 * (
              (0.5 * intent_metrics.mention_rate)
              + (0.3 * intent_metrics.average_rank_score)
              + (0.2 * intent_metrics.citation_rate)
            )
          )::integer
        )
        order by intent_metrics.prompt_count desc, intent_metrics.intent_key
      ),
      '[]'::jsonb
    ) as search_intent_breakdown
  from intent_metrics
  group by intent_metrics.project_id, intent_metrics.run_id
),
recommendation_strength_counts as (
  select
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    latest_run_rows.recommendation_strength,
    count(*) as prompt_count
  from latest_run_rows
  where latest_run_rows.recommendation_strength is not null
  group by
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    latest_run_rows.recommendation_strength
),
sentiment_counts as (
  select
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    latest_run_rows.target_sentiment,
    count(*) as prompt_count
  from latest_run_rows
  where latest_run_rows.target_sentiment is not null
  group by
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    latest_run_rows.target_sentiment
),
recommendation_quality as (
  select
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    jsonb_build_object(
      'prompt_count', count(*),
      'recommendation_signal_count', count(latest_run_rows.recommendation_strength),
      'recommendation_signal_rate', round(
        avg(
          case
            when latest_run_rows.recommendation_strength is not null then 1.0
            else 0.0
          end
        )::numeric,
        4
      ),
      'average_actionability_score', round(avg(latest_run_rows.actionability_score)::numeric, 4),
      'average_confidence_score', round(avg(latest_run_rows.confidence_score)::numeric, 4),
      'recommendation_strength_breakdown', coalesce(
        (
          select jsonb_object_agg(
            recommendation_strength_counts.recommendation_strength,
            recommendation_strength_counts.prompt_count
            order by recommendation_strength_counts.recommendation_strength
          )
          from recommendation_strength_counts
          where recommendation_strength_counts.project_id = latest_run_rows.project_id
            and recommendation_strength_counts.run_id = latest_run_rows.run_id
        ),
        '{}'::jsonb
      ),
      'target_sentiment_breakdown', coalesce(
        (
          select jsonb_object_agg(
            sentiment_counts.target_sentiment,
            sentiment_counts.prompt_count
            order by sentiment_counts.target_sentiment
          )
          from sentiment_counts
          where sentiment_counts.project_id = latest_run_rows.project_id
            and sentiment_counts.run_id = latest_run_rows.run_id
        ),
        '{}'::jsonb
      )
    ) as recommendation_quality
  from latest_run_rows
  group by latest_run_rows.project_id, latest_run_rows.run_id
),
citation_evidence_strength as (
  select
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    jsonb_build_object(
      'prompt_count', count(*),
      'citation_rate', round(
        avg(
          case
            when latest_run_rows.citation_count > 0 then 1.0
            else 0.0
          end
        )::numeric,
        4
      ),
      'average_citation_count', round(avg(latest_run_rows.citation_count::numeric), 2),
      'average_owned_citation_count', round(avg(latest_run_rows.owned_citation_count::numeric), 2),
      'average_third_party_citation_count', round(avg(latest_run_rows.third_party_citation_count::numeric), 2),
      'average_evidence_richness_score', round(avg(latest_run_rows.evidence_richness_score)::numeric, 4),
      'prompts_with_owned_citations_rate', round(
        avg(
          case
            when latest_run_rows.owned_citation_count > 0 then 1.0
            else 0.0
          end
        )::numeric,
        4
      ),
      'prompts_with_third_party_citations_rate', round(
        avg(
          case
            when latest_run_rows.third_party_citation_count > 0 then 1.0
            else 0.0
          end
        )::numeric,
        4
      )
    ) as citation_evidence_strength
  from latest_run_rows
  group by latest_run_rows.project_id, latest_run_rows.run_id
),
project_competitor_totals as (
  select
    competitors.project_id,
    count(*) as tracked_competitor_count
  from public.competitors
  group by competitors.project_id
),
competitor_mentions as (
  select
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    nullif(
      trim(
        case
          when jsonb_typeof(competitor_item.value) = 'string'
            then trim(both '"' from competitor_item.value::text)
          when jsonb_typeof(competitor_item.value) = 'object'
            then coalesce(
              competitor_item.value ->> 'name',
              competitor_item.value ->> 'competitor_name',
              competitor_item.value ->> 'competitor',
              competitor_item.value ->> 'label',
              competitor_item.value ->> 'domain',
              competitor_item.value ->> 'website_url'
            )
          else null
        end
      ),
      ''
    ) as competitor_name
  from latest_run_rows
  cross join lateral jsonb_array_elements(latest_run_rows.competitor_payload) as competitor_item(value)
),
competitor_counts as (
  select
    competitor_mentions.project_id,
    competitor_mentions.run_id,
    competitor_mentions.competitor_name,
    count(*) as mention_count
  from competitor_mentions
  where competitor_mentions.competitor_name is not null
  group by
    competitor_mentions.project_id,
    competitor_mentions.run_id,
    competitor_mentions.competitor_name
),
ranked_competitors as (
  select
    competitor_counts.*,
    row_number() over (
      partition by competitor_counts.project_id, competitor_counts.run_id
      order by competitor_counts.mention_count desc, competitor_counts.competitor_name
    ) as competitor_rank
  from competitor_counts
),
top_competitors as (
  select
    ranked_competitors.project_id,
    ranked_competitors.run_id,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'competitor_name', ranked_competitors.competitor_name,
          'mention_count', ranked_competitors.mention_count,
          'is_tracked', exists (
            select 1
            from public.competitors
            where competitors.project_id = ranked_competitors.project_id
              and lower(competitors.name) = lower(ranked_competitors.competitor_name)
          )
        )
        order by ranked_competitors.competitor_rank
      ) filter (where ranked_competitors.competitor_rank <= 5),
      '[]'::jsonb
    ) as top_competitors
  from ranked_competitors
  group by ranked_competitors.project_id, ranked_competitors.run_id
),
competitor_comparison as (
  select
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    jsonb_build_object(
      'tracked_competitor_count', coalesce(project_competitor_totals.tracked_competitor_count, 0),
      'average_competitor_mentions', round(avg(latest_run_rows.competitor_mentions_count::numeric), 4),
      'prompts_with_competitors_rate', round(
        avg(
          case
            when latest_run_rows.competitor_mentions_count > 0 then 1.0
            else 0.0
          end
        )::numeric,
        4
      ),
      'top_competitors', coalesce(top_competitors.top_competitors, '[]'::jsonb)
    ) as competitor_comparison
  from latest_run_rows
  left join project_competitor_totals
    on project_competitor_totals.project_id = latest_run_rows.project_id
  left join top_competitors
    on top_competitors.project_id = latest_run_rows.project_id
   and top_competitors.run_id = latest_run_rows.run_id
  group by
    latest_run_rows.project_id,
    latest_run_rows.run_id,
    project_competitor_totals.tracked_competitor_count,
    top_competitors.top_competitors
),
growth_opportunity_candidates as (
  select
    intent_metrics.project_id,
    intent_metrics.run_id,
    intent_metrics.intent_key,
    intent_metrics.prompt_count,
    intent_metrics.core_prompt_count,
    intent_metrics.supporting_prompt_count,
    intent_metrics.mention_rate,
    intent_metrics.average_rank,
    intent_metrics.citation_rate,
    round(
      100 * (
        (0.5 * (1 - intent_metrics.mention_rate))
        + (0.3 * (1 - intent_metrics.average_rank_score))
        + (0.2 * (1 - intent_metrics.citation_rate))
      )
    )::integer as opportunity_score
  from intent_metrics
),
ranked_growth_opportunities as (
  select
    growth_opportunity_candidates.*,
    row_number() over (
      partition by growth_opportunity_candidates.project_id, growth_opportunity_candidates.run_id
      order by
        growth_opportunity_candidates.opportunity_score desc,
        growth_opportunity_candidates.prompt_count desc,
        growth_opportunity_candidates.intent_key
    ) as opportunity_rank
  from growth_opportunity_candidates
  where growth_opportunity_candidates.prompt_count > 0
),
growth_opportunities as (
  select
    ranked_growth_opportunities.project_id,
    ranked_growth_opportunities.run_id,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'intent_key', ranked_growth_opportunities.intent_key,
          'opportunity_score', ranked_growth_opportunities.opportunity_score,
          'prompt_count', ranked_growth_opportunities.prompt_count,
          'core_prompt_count', ranked_growth_opportunities.core_prompt_count,
          'supporting_prompt_count', ranked_growth_opportunities.supporting_prompt_count,
          'mention_rate', round(ranked_growth_opportunities.mention_rate::numeric, 4),
          'average_rank', round(ranked_growth_opportunities.average_rank::numeric, 2),
          'citation_rate', round(ranked_growth_opportunities.citation_rate::numeric, 4)
        )
        order by ranked_growth_opportunities.opportunity_rank
      ) filter (where ranked_growth_opportunities.opportunity_rank <= 3),
      '[]'::jsonb
    ) as growth_opportunities
  from ranked_growth_opportunities
  group by ranked_growth_opportunities.project_id, ranked_growth_opportunities.run_id
)
select
  projects.id as project_id,
  latest_run_sources.run_id as latest_run_id,
  latest_run_sources.latest_run_at,
  coalesce(run_source_summary.metric_source, 'none') as metrics_source,
  'core_only'::text as visibility_score_scope,
  coalesce(run_source_summary.total_prompt_count, 0) as total_prompt_count,
  coalesce(run_source_summary.core_prompt_count, 0) as core_prompt_count,
  coalesce(core_metrics.visibility_scored_prompt_count, 0) as visibility_scored_prompt_count,
  coalesce(run_source_summary.diagnostic_prompt_count, 0) as diagnostic_prompt_count,
  coalesce(run_source_summary.exploratory_prompt_count, 0) as exploratory_prompt_count,
  coalesce(run_source_summary.supporting_prompt_count, 0) as supporting_prompt_count,
  coalesce(core_metrics.core_mentions_count, 0) as core_mentions_count,
  coalesce(core_metrics.mention_rate, 0) as mention_rate,
  core_metrics.average_rank,
  coalesce(core_metrics.average_rank_score, 0) as average_rank_score,
  coalesce(core_metrics.citation_rate, 0) as citation_rate,
  coalesce(core_metrics.competitor_share, 0) as competitor_share,
  round(
    100 * (
      (0.5 * coalesce(core_metrics.mention_rate, 0))
      + (0.3 * coalesce(core_metrics.average_rank_score, 0))
      + (0.2 * coalesce(core_metrics.citation_rate, 0))
    )
  )::integer as visibility_score,
  round(
    100 * (
      (0.5 * coalesce(core_metrics.mention_rate, 0))
      + (0.3 * coalesce(core_metrics.average_rank_score, 0))
      + (0.2 * coalesce(core_metrics.citation_rate, 0))
    )
  )::integer as ai_visibility_score,
  coalesce(search_intent_breakdown.search_intent_breakdown, '[]'::jsonb) as search_intent_breakdown,
  coalesce(competitor_comparison.competitor_comparison, '{}'::jsonb) as competitor_comparison,
  coalesce(recommendation_quality.recommendation_quality, '{}'::jsonb) as recommendation_quality,
  coalesce(citation_evidence_strength.citation_evidence_strength, '{}'::jsonb) as citation_evidence_strength,
  coalesce(growth_opportunities.growth_opportunities, '[]'::jsonb) as growth_opportunities
from public.projects
left join latest_run_sources
  on latest_run_sources.project_id = projects.id
left join run_source_summary
  on run_source_summary.project_id = latest_run_sources.project_id
 and run_source_summary.run_id = latest_run_sources.run_id
left join core_metrics
  on core_metrics.project_id = latest_run_sources.project_id
 and core_metrics.run_id = latest_run_sources.run_id
left join search_intent_breakdown
  on search_intent_breakdown.project_id = latest_run_sources.project_id
 and search_intent_breakdown.run_id = latest_run_sources.run_id
left join competitor_comparison
  on competitor_comparison.project_id = latest_run_sources.project_id
 and competitor_comparison.run_id = latest_run_sources.run_id
left join recommendation_quality
  on recommendation_quality.project_id = latest_run_sources.project_id
 and recommendation_quality.run_id = latest_run_sources.run_id
left join citation_evidence_strength
  on citation_evidence_strength.project_id = latest_run_sources.project_id
 and citation_evidence_strength.run_id = latest_run_sources.run_id
left join growth_opportunities
  on growth_opportunities.project_id = latest_run_sources.project_id
 and growth_opportunities.run_id = latest_run_sources.run_id;

comment on view public.project_metrics_v3 is
  'Project-level V3 reporting view. AI Visibility Score is computed only from core rows where counts_toward_visibility_score = true.';

grant select on public.project_metrics_v3 to authenticated;
grant select on public.project_metrics_v3 to service_role;

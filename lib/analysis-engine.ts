import "server-only";

import {
  buildProjectSnapshot,
  buildTopCitedSources,
  type AnalysisRunSummary,
} from "@/lib/analysis-results";
import {
  createPromptRunResultsStore,
  resolvePromptRunLineage,
  LEGACY_ANALYSIS_EVALUATOR_VERSION,
  LEGACY_ANALYSIS_KPI_SCHEMA_VERSION,
} from "@/lib/prompt-run-results";
import {
  DEFAULT_ANALYSIS_MODE,
  OPENAI_MODEL_CONFIG,
  type AnalysisMode,
  requestStructuredResponse,
} from "@/lib/openai-client";
import type { GeneratedPrompt } from "@/lib/prompt-engine";
import { generatePromptsForProject } from "@/lib/prompt-engine";
import type { CompetitorRecord, ProjectRecord } from "@/lib/projects";

type SupabaseServerClient = Awaited<
  ReturnType<(typeof import("@/lib/supabase/server"))["createClient"]>
>;

type MentionedEntityType = "target" | "competitor" | "other";

type InsertedRunRow = {
  id: string;
};

type InsertedAnalysisItemRow = {
  id: string;
  prompt_key: string;
  prompt_bucket: string;
  prompt_text: string;
};

type EntityLookup = {
  targetKeys: Set<string>;
  competitorNameByKey: Map<string, string>;
};

export type AnalysisMentionedEntity = {
  name: string;
  entity_type: MentionedEntityType;
  matched: boolean;
  rank_position: number;
  snippet: string | null;
};

export type AnalysisCompetitorMention = {
  name: string;
  mentioned: true;
  rank_position: number;
};

export type AnalysisOutput = {
  answer_text: string;
  target_mentioned: boolean;
  target_rank_position: number;
  mentioned_entities: AnalysisMentionedEntity[];
  competitor_mentions: AnalysisCompetitorMention[];
  source_urls: string[];
  confidence_notes: string;
};

export type AnalysisItemResult =
  | {
      id: string;
      prompt_key: string;
      prompt_bucket: string;
      prompt_text: string;
      status: "completed";
      raw_output: string;
      parsed_output: AnalysisOutput;
      target_mentioned: boolean;
      target_rank_position: number | null;
      source_urls: string[];
    }
  | {
      id: string;
      prompt_key: string;
      prompt_bucket: string;
      prompt_text: string;
      status: "failed";
      raw_output: string;
      parsed_output: Record<string, unknown>;
      target_mentioned: false;
      target_rank_position: null;
      source_urls: [];
      error_message: string;
    };

export type AnalysisRunResult = {
  runId: string;
  status: string;
  mode: AnalysisMode;
  ruleVersion: string;
  summary: AnalysisRunSummary;
  items: AnalysisItemResult[];
};

type RunAnalysisForProjectOptions = {
  supabase: SupabaseServerClient;
  userId: string;
  project: ProjectRecord;
  competitors: CompetitorRecord[];
  prompts?: GeneratedPrompt[];
  mode?: AnalysisMode;
};

type ResolvedAnalysisPrompt = GeneratedPrompt &
  ReturnType<typeof resolvePromptRunLineage>;

const ANALYSIS_OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    answer_text: { type: "string" },
    target_mentioned: { type: "boolean" },
    target_rank_position: { type: "integer", minimum: 0 },
    mentioned_entities: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          entity_type: {
            type: "string",
            enum: ["target", "competitor", "other"],
          },
          matched: { type: "boolean" },
          rank_position: { type: "integer", minimum: 0 },
          snippet: {
            anyOf: [{ type: "string" }, { type: "null" }],
          },
        },
        required: [
          "name",
          "entity_type",
          "matched",
          "rank_position",
          "snippet",
        ],
        additionalProperties: false,
      },
    },
    competitor_mentions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          mentioned: { type: "boolean" },
          rank_position: { type: "integer", minimum: 0 },
        },
        required: ["name", "mentioned", "rank_position"],
        additionalProperties: false,
      },
    },
    source_urls: {
      type: "array",
      items: { type: "string" },
    },
    confidence_notes: { type: "string" },
  },
  required: [
    "answer_text",
    "target_mentioned",
    "target_rank_position",
    "mentioned_entities",
    "competitor_mentions",
    "source_urls",
    "confidence_notes",
  ],
  additionalProperties: false,
} as const;

class AnalysisOutputError extends Error {
  rawOutputText: string;
  parsedOutput: unknown;

  constructor(
    message: string,
    {
      rawOutputText,
      parsedOutput,
    }: {
      rawOutputText: string;
      parsedOutput: unknown;
    },
  ) {
    super(message);
    this.name = "AnalysisOutputError";
    this.rawOutputText = rawOutputText;
    this.parsedOutput = parsedOutput;
  }
}

function normalizeText(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }

  return value.replace(/\s+/g, " ").trim();
}

function normalizeOptionalText(value: unknown) {
  const normalized = normalizeText(value);
  return normalized.length ? normalized : null;
}

function normalizeEntityKey(value: string | null | undefined) {
  return normalizeText(value).toLowerCase();
}

function normalizeRankPosition(value: unknown) {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error("Rank positions must be integers greater than or equal to 0.");
  }

  return Number(value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function ensureBoolean(value: unknown, label: string) {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean.`);
  }

  return value;
}

function ensureString(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }

  return value;
}

function buildEntityLookup(
  project: ProjectRecord,
  competitors: CompetitorRecord[],
): EntityLookup {
  const targetKeys = new Set(
    [project.name, ...project.aliases].map(normalizeEntityKey).filter(Boolean),
  );
  const competitorNameByKey = new Map<string, string>();

  for (const competitor of competitors) {
    for (const key of [competitor.name, ...competitor.aliases]
      .map(normalizeEntityKey)
      .filter(Boolean)) {
      competitorNameByKey.set(key, competitor.name);
    }
  }

  return {
    targetKeys,
    competitorNameByKey,
  };
}

function normalizeSourceUrls(value: unknown) {
  if (!Array.isArray(value)) {
    throw new Error("source_urls must be an array.");
  }

  const urls = value
    .map((item) => normalizeText(item))
    .filter(Boolean)
    .flatMap((url) => {
      try {
        const parsed = new URL(url);

        if (!["http:", "https:"].includes(parsed.protocol)) {
          return [];
        }

        return [parsed.toString()];
      } catch {
        return [];
      }
    });

  return Array.from(new Set(urls));
}

function validateMentionedEntity(
  value: unknown,
  index: number,
  lookup: EntityLookup,
  project: ProjectRecord,
) {
  if (!isObject(value)) {
    throw new Error(`mentioned_entities[${index}] must be an object.`);
  }

  const name = normalizeText(ensureString(value.name, `mentioned_entities[${index}].name`));

  if (!name) {
    throw new Error(`mentioned_entities[${index}].name must not be empty.`);
  }

  ensureString(
    value.entity_type,
    `mentioned_entities[${index}].entity_type`,
  );
  ensureBoolean(value.matched, `mentioned_entities[${index}].matched`);

  const rankPosition = normalizeRankPosition(value.rank_position);
  const snippet =
    value.snippet === null
      ? null
      : normalizeOptionalText(
          ensureString(value.snippet, `mentioned_entities[${index}].snippet`),
        );
  const key = normalizeEntityKey(name);

  if (lookup.targetKeys.has(key)) {
    return {
      name: project.name,
      entity_type: "target" as const,
      matched: true,
      rank_position: rankPosition,
      snippet,
    };
  }

  const competitorName = lookup.competitorNameByKey.get(key);

  if (competitorName) {
    return {
      name: competitorName,
      entity_type: "competitor" as const,
      matched: true,
      rank_position: rankPosition,
      snippet,
    };
  }

  return {
    name,
    entity_type: "other" as const,
    matched: false,
    rank_position: rankPosition,
    snippet,
  };
}

function validateCompetitorMention(
  value: unknown,
  index: number,
  lookup: EntityLookup,
) {
  if (!isObject(value)) {
    throw new Error(`competitor_mentions[${index}] must be an object.`);
  }

  const name = normalizeText(
    ensureString(value.name, `competitor_mentions[${index}].name`),
  );

  if (!name) {
    throw new Error(`competitor_mentions[${index}].name must not be empty.`);
  }

  const mentioned = ensureBoolean(
    value.mentioned,
    `competitor_mentions[${index}].mentioned`,
  );
  const rankPosition = normalizeRankPosition(value.rank_position);
  const competitorName = lookup.competitorNameByKey.get(normalizeEntityKey(name));

  if (!mentioned || !competitorName) {
    return null;
  }

  return {
    name: competitorName,
    mentioned: true as const,
    rank_position: rankPosition,
  };
}

function dedupeMentionedEntities(entities: AnalysisMentionedEntity[]) {
  const entitiesByKey = new Map<string, AnalysisMentionedEntity>();

  for (const entity of entities) {
    const existing = entitiesByKey.get(entity.name.toLowerCase());

    if (!existing) {
      entitiesByKey.set(entity.name.toLowerCase(), entity);
      continue;
    }

    if (
      entity.rank_position > 0 &&
      (existing.rank_position === 0 || entity.rank_position < existing.rank_position)
    ) {
      entitiesByKey.set(entity.name.toLowerCase(), entity);
    }
  }

  return Array.from(entitiesByKey.values()).sort(
    (left, right) => left.rank_position - right.rank_position,
  );
}

function dedupeCompetitorMentions(mentions: AnalysisCompetitorMention[]) {
  const mentionsByKey = new Map<string, AnalysisCompetitorMention>();

  for (const mention of mentions) {
    const existing = mentionsByKey.get(mention.name.toLowerCase());

    if (!existing) {
      mentionsByKey.set(mention.name.toLowerCase(), mention);
      continue;
    }

    if (
      mention.rank_position > 0 &&
      (existing.rank_position === 0 || mention.rank_position < existing.rank_position)
    ) {
      mentionsByKey.set(mention.name.toLowerCase(), mention);
    }
  }

  return Array.from(mentionsByKey.values()).sort(
    (left, right) => left.rank_position - right.rank_position,
  );
}

function normalizeAnalysisOutput(
  value: unknown,
  project: ProjectRecord,
  competitors: CompetitorRecord[],
) {
  if (!isObject(value)) {
    throw new Error("OpenAI returned an invalid analysis payload.");
  }

  const lookup = buildEntityLookup(project, competitors);
  const answerText = normalizeText(
    ensureString(value.answer_text, "answer_text"),
  );

  if (!answerText) {
    throw new Error("answer_text must not be empty.");
  }

  if (!Array.isArray(value.mentioned_entities)) {
    throw new Error("mentioned_entities must be an array.");
  }

  if (!Array.isArray(value.competitor_mentions)) {
    throw new Error("competitor_mentions must be an array.");
  }

  const mentionedEntities = dedupeMentionedEntities(
    value.mentioned_entities.map((entity, index) =>
      validateMentionedEntity(entity, index, lookup, project),
    ),
  );
  const competitorMentions = dedupeCompetitorMentions(
    value.competitor_mentions.flatMap((mention, index) => {
      const normalizedMention = validateCompetitorMention(mention, index, lookup);
      return normalizedMention ? [normalizedMention] : [];
    }),
  );
  const targetEntity = mentionedEntities.find(
    (entity) => entity.entity_type === "target",
  );
  const targetMentioned =
    ensureBoolean(value.target_mentioned, "target_mentioned") ||
    Boolean(targetEntity);
  const normalizedTargetRankPosition = normalizeRankPosition(
    value.target_rank_position,
  );
  const candidateTargetRanks = [
    normalizedTargetRankPosition,
    targetEntity?.rank_position ?? 0,
  ].filter((rankPosition) => rankPosition > 0);
  const targetRankPosition = targetMentioned
    ? candidateTargetRanks.length
      ? Math.min(...candidateTargetRanks)
      : 0
    : 0;

  return {
    answer_text: answerText,
    target_mentioned: targetMentioned,
    target_rank_position: targetRankPosition,
    mentioned_entities: mentionedEntities,
    competitor_mentions: competitorMentions,
    source_urls: normalizeSourceUrls(value.source_urls),
    confidence_notes: normalizeText(
      ensureString(value.confidence_notes, "confidence_notes"),
    ),
  } satisfies AnalysisOutput;
}

function formatAliases(aliases: string[]) {
  return aliases.length ? aliases.join(", ") : "None";
}

function buildAnalysisSystemPrompt() {
  return [
    "You analyze recommendation visibility for an internal SaaS workflow.",
    "Use web search to answer the hidden prompt as a ChatGPT-style assistant would.",
    "Return only JSON that matches the required schema.",
    "answer_text should contain the user-facing answer body, not chain-of-thought.",
    "Use canonical target and competitor names when they match the provided aliases.",
    "Set target_rank_position to 0 when the target is not mentioned or no clear rank can be inferred.",
    "Include only saved competitors that were actually mentioned inside competitor_mentions.",
    "mentioned_entities should list distinct entities mentioned in the answer in ranked or appearance order.",
    "confidence_notes should briefly note ambiguity, sparse evidence, or ranking uncertainty.",
  ].join(" ");
}

function buildAnalysisUserPrompt(
  project: ProjectRecord,
  competitors: CompetitorRecord[],
  prompt: GeneratedPrompt,
  mode: AnalysisMode,
) {
  const competitorContext = competitors.length
    ? competitors
        .map(
          (competitor, index) =>
            `${index + 1}. Name: ${competitor.name}\n   Website URL: ${competitor.website_url ?? "Not provided"}\n   Aliases: ${formatAliases(competitor.aliases)}`,
        )
        .join("\n")
    : "None provided.";

  return [
    "Analyze one hidden recommendation prompt.",
    `Analysis mode: ${mode}`,
    "",
    "Project snapshot:",
    `- Target type: ${project.target_type}`,
    `- Name: ${project.name}`,
    `- Website URL: ${project.website_url ?? "Not provided"}`,
    `- Category: ${project.category ?? "Not provided"}`,
    `- Market: ${project.market ?? "Not provided"}`,
    `- Country: ${project.country ?? "Not provided"}`,
    `- Description: ${project.description ?? "Not provided"}`,
    `- Aliases: ${formatAliases(project.aliases)}`,
    "",
    "Saved competitors:",
    competitorContext,
    "",
    "Hidden prompt:",
    prompt.prompt_text,
    "",
    "Output rules:",
    "- Return only the JSON schema requested by the system.",
    "- Use target_mentioned=true only when the target or one of its aliases is clearly present.",
    "- competitor_mentions must use canonical saved competitor names and only include competitors that were mentioned.",
    "- mentioned_entities can include target, competitors, and other entities that appear in the answer.",
    "- source_urls should include cited or clearly used sources only.",
  ].join("\n");
}

async function analyzePrompt(
  project: ProjectRecord,
  competitors: CompetitorRecord[],
  prompt: GeneratedPrompt,
  mode: AnalysisMode,
) {
  const modeConfig = OPENAI_MODEL_CONFIG.analysisModes[mode];

  if (!modeConfig) {
    throw new Error(`Unsupported analysis mode: ${mode}`);
  }

  const { rawOutputText, parsedOutput } = await requestStructuredResponse<unknown>({
    model: modeConfig.model,
    systemPrompt: buildAnalysisSystemPrompt(),
    userPrompt: buildAnalysisUserPrompt(project, competitors, prompt, mode),
    schemaName: "analysis_item_result",
    schema: ANALYSIS_OUTPUT_SCHEMA,
    tools: modeConfig.tools,
  });

  try {
    return {
      rawOutputText,
      parsedOutput: normalizeAnalysisOutput(parsedOutput, project, competitors),
    };
  } catch (error) {
    throw new AnalysisOutputError(
      error instanceof Error
        ? error.message
        : "OpenAI returned an invalid analysis item payload.",
      {
        rawOutputText,
        parsedOutput,
      },
    );
  }
}

function buildAnalysisModelParams(mode: AnalysisMode) {
  const modeConfig = OPENAI_MODEL_CONFIG.analysisModes[mode];

  if (!modeConfig) {
    throw new Error(`Unsupported analysis mode: ${mode}`);
  }

  return {
    mode,
    tools: modeConfig.tools.map((tool) => ({ ...tool })),
  } satisfies Record<string, unknown>;
}

function buildRuleManifest(prompts: ResolvedAnalysisPrompt[], ruleVersion: string) {
  const promptSets = Array.from(
    new Map(
      prompts.map((prompt) => [
        [
          prompt.prompt_set_key,
          prompt.prompt_set_version,
          prompt.prompt_role,
          prompt.prompt_origin,
          prompt.counts_toward_visibility_score ? "eligible" : "excluded",
        ].join(":"),
        {
          prompt_set_key: prompt.prompt_set_key,
          prompt_set_version: prompt.prompt_set_version,
          prompt_role: prompt.prompt_role,
          prompt_origin: prompt.prompt_origin,
          counts_toward_visibility_score: prompt.counts_toward_visibility_score,
        },
      ]),
    ).values(),
  );

  return {
    rule_version: ruleVersion,
    evaluator_version: LEGACY_ANALYSIS_EVALUATOR_VERSION,
    kpi_schema_version: LEGACY_ANALYSIS_KPI_SCHEMA_VERSION,
    prompt_sets: promptSets,
  } satisfies Record<string, unknown>;
}

function resolvePrompts(
  project: ProjectRecord,
  prompts?: GeneratedPrompt[],
) {
  const promptsToAnalyze = prompts?.length
    ? prompts.map((prompt) => ({ ...prompt }))
    : generatePromptsForProject(project);

  const resolvedPrompts = promptsToAnalyze.map(
    (prompt) =>
      ({
        ...prompt,
        ...resolvePromptRunLineage(prompt),
      }) satisfies ResolvedAnalysisPrompt,
  );

  if (!resolvedPrompts.length) {
    throw new Error("At least one generated prompt is required for analysis.");
  }

  const ruleVersion = resolvedPrompts[0]?.rule_version;

  if (!ruleVersion) {
    throw new Error("Generated prompts must include a rule_version.");
  }

  if (resolvedPrompts.some((prompt) => prompt.rule_version !== ruleVersion)) {
    throw new Error("All prompts in a run must share the same rule_version.");
  }

  return {
    prompts: resolvedPrompts,
    ruleVersion,
  };
}

async function updateAnalysisItem(
  supabase: SupabaseServerClient,
  itemId: string,
  payload: Record<string, unknown>,
) {
  const { error } = await supabase
    .from("analysis_items")
    .update(payload)
    .eq("id", itemId);

  if (error) {
    throw new Error("We could not update an analysis item.");
  }
}

function buildFailureResult(
  item: InsertedAnalysisItemRow,
  error: unknown,
): AnalysisItemResult {
  const errorMessage =
    error instanceof Error ? error.message : "Unknown analysis item failure.";
  const rawOutput =
    error instanceof AnalysisOutputError
      ? error.rawOutputText
      : errorMessage;
  const parsedOutput =
    error instanceof AnalysisOutputError
      ? {
          error_message: errorMessage,
          raw_parsed_output: error.parsedOutput ?? null,
        }
      : {
          error_message: errorMessage,
        };

  return {
    id: item.id,
    prompt_key: item.prompt_key,
    prompt_bucket: item.prompt_bucket,
    prompt_text: item.prompt_text,
    status: "failed",
    raw_output: rawOutput,
    parsed_output: parsedOutput,
    target_mentioned: false,
    target_rank_position: null,
    source_urls: [],
    error_message: errorMessage,
  };
}

function rankScore(rankPosition: number | null) {
  if (typeof rankPosition !== "number" || rankPosition < 1 || rankPosition > 10) {
    return 0;
  }

  return (11 - rankPosition) / 10;
}

function buildRunSummary(
  items: AnalysisItemResult[],
  mode: AnalysisMode,
  ruleVersion: string,
): AnalysisRunSummary {
  const promptCount = items.length;
  const completedCount = items.filter((item) => item.status === "completed").length;
  const failedCount = promptCount - completedCount;
  const mentionedCount = items.filter((item) => item.target_mentioned).length;
  const rankedMentions = items.flatMap((item) =>
    item.target_mentioned && item.target_rank_position
      ? [item.target_rank_position]
      : [],
  );
  const citationCount = items.filter((item) => item.source_urls.length > 0).length;
  const competitorMentionTotal = items.reduce(
    (total, item) =>
      total +
      (item.status === "completed"
        ? item.parsed_output.competitor_mentions.length
        : 0),
    0,
  );

  const mentionRate = promptCount ? mentionedCount / promptCount : 0;
  const averageRank = rankedMentions.length
    ? rankedMentions.reduce((sum, rank) => sum + rank, 0) / rankedMentions.length
    : null;
  const citationRate = promptCount ? citationCount / promptCount : 0;
  const competitorShare = promptCount ? competitorMentionTotal / promptCount : 0;
  const averageRankScore = promptCount
    ? items.reduce((sum, item) => sum + rankScore(item.target_rank_position), 0) /
      promptCount
    : 0;
  const visibilityScore = Math.round(
    100 * (0.5 * mentionRate + 0.3 * averageRankScore + 0.2 * citationRate),
  );

  return {
    mode,
    rule_version: ruleVersion,
    prompt_count: promptCount,
    completed_count: completedCount,
    failed_count: failedCount,
    mention_rate: mentionRate,
    average_rank: averageRank,
    citation_rate: citationRate,
    competitor_share: competitorShare,
    visibility_score: visibilityScore,
    top_cited_sources: buildTopCitedSources(
      items.map((item) => item.source_urls),
    ),
  };
}

function resolveRunStatus(items: AnalysisItemResult[]) {
  const failedCount = items.filter((item) => item.status === "failed").length;

  if (failedCount === items.length) {
    return "failed";
  }

  if (failedCount > 0) {
    return "completed_with_errors";
  }

  return "completed";
}

function buildRunErrorMessage(items: AnalysisItemResult[]) {
  const failedCount = items.filter((item) => item.status === "failed").length;

  if (!failedCount) {
    return null;
  }

  if (failedCount === items.length) {
    return "Every analysis item failed.";
  }

  return `${failedCount} of ${items.length} analysis items failed.`;
}

export async function runAnalysisForProject({
  supabase,
  userId,
  project,
  competitors,
  prompts,
  mode = DEFAULT_ANALYSIS_MODE,
}: RunAnalysisForProjectOptions): Promise<AnalysisRunResult> {
  const { prompts: promptsToAnalyze, ruleVersion } = resolvePrompts(project, prompts);
  const projectSnapshot = buildProjectSnapshot(project, competitors);
  const promptRunResults = createPromptRunResultsStore(supabase);
  const modelParams = buildAnalysisModelParams(mode);
  const modeConfig = OPENAI_MODEL_CONFIG.analysisModes[mode];
  let runId: string | null = null;

  if (!modeConfig) {
    throw new Error(`Unsupported analysis mode: ${mode}`);
  }

  try {
    const { data: run, error: runInsertError } = await supabase
      .from("analysis_runs")
      .insert({
        user_id: userId,
        project_id: project.id,
        status: "running",
        mode,
        rule_version: ruleVersion,
        kpi_schema_version: LEGACY_ANALYSIS_KPI_SCHEMA_VERSION,
        project_snapshot: projectSnapshot,
        rule_manifest_json: buildRuleManifest(promptsToAnalyze, ruleVersion),
      })
      .select("id")
      .single();

    if (runInsertError || !run) {
      throw new Error("We could not create an analysis run.");
    }

    runId = (run as InsertedRunRow).id;

    const { data: insertedItems, error: itemInsertError } = await supabase
      .from("analysis_items")
      .insert(
        promptsToAnalyze.map((prompt) => ({
          run_id: runId,
          prompt_key: prompt.prompt_key,
          prompt_bucket: prompt.prompt_bucket,
          prompt_text: prompt.prompt_text,
          evaluator_version: LEGACY_ANALYSIS_EVALUATOR_VERSION,
          prompt_set_key: prompt.prompt_set_key,
          prompt_set_version: prompt.prompt_set_version,
          prompt_origin: prompt.prompt_origin,
          counts_toward_visibility_score: prompt.counts_toward_visibility_score,
          prompt_library_id: prompt.prompt_library_id,
          prompt_candidate_id: prompt.prompt_candidate_id,
        })),
      )
      .select("id, prompt_key, prompt_bucket, prompt_text");

    if (itemInsertError || !insertedItems?.length) {
      throw new Error("We could not create analysis items for this run.");
    }

    const itemsByPromptKey = new Map(
      (insertedItems as InsertedAnalysisItemRow[]).map((item) => [item.prompt_key, item]),
    );
    const itemResults: AnalysisItemResult[] = [];

    // Sequential processing keeps the MVP run flow easier to reason about and debug.
    for (const prompt of promptsToAnalyze) {
      const item = itemsByPromptKey.get(prompt.prompt_key);

      if (!item) {
        throw new Error(`Missing analysis item row for prompt ${prompt.prompt_key}.`);
      }

      await updateAnalysisItem(supabase, item.id, {
        status: "running",
      });

      let finalizedItem: AnalysisItemResult;

      try {
        const analysis = await analyzePrompt(project, competitors, prompt, mode);
        const targetRankPosition =
          analysis.parsedOutput.target_mentioned &&
          analysis.parsedOutput.target_rank_position > 0
            ? analysis.parsedOutput.target_rank_position
            : null;

        await updateAnalysisItem(supabase, item.id, {
          status: "completed",
          raw_output: analysis.rawOutputText,
          parsed_output: analysis.parsedOutput,
          target_mentioned: analysis.parsedOutput.target_mentioned,
          target_rank_position: targetRankPosition,
          source_urls: analysis.parsedOutput.source_urls,
        });

        const completedItem = {
          id: item.id,
          prompt_key: item.prompt_key,
          prompt_bucket: item.prompt_bucket,
          prompt_text: item.prompt_text,
          status: "completed",
          raw_output: analysis.rawOutputText,
          parsed_output: analysis.parsedOutput,
          target_mentioned: analysis.parsedOutput.target_mentioned,
          target_rank_position: targetRankPosition,
          source_urls: analysis.parsedOutput.source_urls,
        } satisfies AnalysisItemResult;
        finalizedItem = completedItem;
      } catch (error) {
        const failedItem = buildFailureResult(item, error);

        await updateAnalysisItem(supabase, item.id, {
          status: "failed",
          raw_output: failedItem.raw_output,
          parsed_output: failedItem.parsed_output,
          target_mentioned: false,
          target_rank_position: null,
          source_urls: [],
        });
        finalizedItem = failedItem;
      }

      await promptRunResults.writeFromAnalysisItemResult({
        project_id: project.id,
        analysis_run_id: runId,
        analysis_item: finalizedItem,
        prompt,
        evaluator_version: LEGACY_ANALYSIS_EVALUATOR_VERSION,
        kpi_schema_version: LEGACY_ANALYSIS_KPI_SCHEMA_VERSION,
        model_provider: "openai",
        model_name: modeConfig.model,
        model_params: modelParams,
      });

      itemResults.push(finalizedItem);
    }

    const summary = buildRunSummary(itemResults, mode, ruleVersion);
    const runStatus = resolveRunStatus(itemResults);

    const { error: finalizeRunError } = await supabase
      .from("analysis_runs")
      .update({
        status: runStatus,
        summary_json: summary,
        error_message: buildRunErrorMessage(itemResults),
        completed_at: new Date().toISOString(),
      })
      .eq("id", runId);

    if (finalizeRunError) {
      throw new Error("We could not finalize the analysis run.");
    }

    return {
      runId,
      status: runStatus,
      mode,
      ruleVersion,
      summary,
      items: itemResults,
    };
  } catch (error) {
    if (runId) {
      await supabase
        .from("analysis_runs")
        .update({
          status: "failed",
          error_message:
            error instanceof Error ? error.message : "Analysis run failed.",
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
    }

    throw error;
  }
}

import {
  PROMPT_BUCKETS,
  type PromptBucket,
  type PromptOptimizerRecommendation,
  type PromptSetVersion,
} from "./prompt-v3-domain.ts";

export const PROMPT_OPTIMIZER_VERSION = "prompt-optimizer-v1";

export const PROMPT_OPTIMIZER_THRESHOLDS = {
  needs_more_data_times_used: 10,
  promote_to_diagnostic: {
    times_used: 10,
    quality_score: 0.72,
    stability_score: 0.65,
  },
  archive: {
    times_used: 10,
    quality_score: 0.45,
  },
  consider_for_next_core_version: {
    times_used: 20,
    quality_score: 0.8,
    stability_score: 0.75,
    relevance_score: 0.8,
  },
} as const;

export const PROMPT_OPTIMIZER_COVERAGE_DEFAULTS = {
  minimum_active_prompts_per_bucket: 1,
  minimum_active_prompts_per_sector_bucket: 1,
  minimum_times_used_per_bucket: 10,
  minimum_times_used_per_sector_bucket: 10,
} as const;

export type PromptOptimizerPromptSnapshot = {
  prompt_library_id: string;
  prompt_bucket: PromptBucket | null;
  sector_key: string | null;
  risk_flags: string[];
  is_core: boolean;
  is_active: boolean;
  current_core_prompt_set_version: PromptSetVersion | null;
  times_used: number;
  quality_score: number | null;
  stability_score: number | null;
  relevance_score: number | null;
};

export type PromptOptimizerGovernance = {
  admin_only: true;
  auto_promote_to_core: false;
  requires_explicit_admin_review: true;
  requires_new_core_prompt_set_version: boolean;
  preserves_existing_core_versions: true;
};

export type PromptOptimizationDecision = {
  optimizer_version: typeof PROMPT_OPTIMIZER_VERSION;
  prompt_library_id: string;
  recommendation: PromptOptimizerRecommendation;
  explanation: string[];
  governance: PromptOptimizerGovernance;
};

export type PromptOptimizerCoverageInput = {
  prompts: readonly Pick<
    PromptOptimizerPromptSnapshot,
    "prompt_library_id" | "prompt_bucket" | "sector_key" | "is_active" | "times_used"
  >[];
  expected_buckets?: readonly PromptBucket[];
  expected_sectors?: readonly string[];
  minimum_active_prompts_per_bucket?: number;
  minimum_active_prompts_per_sector_bucket?: number;
  minimum_times_used_per_bucket?: number;
  minimum_times_used_per_sector_bucket?: number;
};

export type PromptOptimizerCoverageRecommendation = {
  optimizer_version: typeof PROMPT_OPTIMIZER_VERSION;
  scope: "bucket" | "sector_bucket";
  sector_key: string | null;
  prompt_bucket: PromptBucket;
  active_prompt_count: number;
  total_times_used: number;
  recommendation: PromptOptimizerRecommendation;
  explanation: string[];
  governance: PromptOptimizerGovernance;
};

export type RunPromptOptimizerInput = {
  prompts: readonly PromptOptimizerPromptSnapshot[];
  coverage?: Omit<PromptOptimizerCoverageInput, "prompts">;
};

export type PromptOptimizerReport = {
  optimizer_version: typeof PROMPT_OPTIMIZER_VERSION;
  prompt_recommendations: PromptOptimizationDecision[];
  coverage_recommendations: PromptOptimizerCoverageRecommendation[];
};

type CoverageThresholds = {
  minimum_active_prompts_per_bucket: number;
  minimum_active_prompts_per_sector_bucket: number;
  minimum_times_used_per_bucket: number;
  minimum_times_used_per_sector_bucket: number;
};

function normalizeRequiredString(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a non-empty string.`);
  }

  const normalized = value.trim();

  if (!normalized.length) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function normalizeOptionalString(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length ? normalized : null;
}

function readStringArray(value: unknown, label: string) {
  if (typeof value === "undefined" || value === null) {
    return [] as string[];
  }

  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }

  return Array.from(
    new Set(
      value.map((item, index) =>
        normalizeRequiredString(item, `${label}[${index}]`),
      ),
    ),
  );
}

function readNonNegativeInteger(value: unknown, label: string) {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }

  return Number(value);
}

function readUnitScore(value: unknown, label: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number between 0 and 1.`);
  }

  if (value < 0 || value > 1) {
    throw new Error(`${label} must be a finite number between 0 and 1.`);
  }

  return value;
}

function readPositiveInteger(value: unknown, label: string) {
  if (!Number.isInteger(value) || Number(value) < 1) {
    throw new Error(`${label} must be a positive integer.`);
  }

  return Number(value);
}

function formatScore(value: number) {
  return value.toFixed(2);
}

function buildGovernance(
  requiresNewCorePromptSetVersion: boolean,
): PromptOptimizerGovernance {
  return {
    admin_only: true,
    auto_promote_to_core: false,
    requires_explicit_admin_review: true,
    requires_new_core_prompt_set_version: requiresNewCorePromptSetVersion,
    preserves_existing_core_versions: true,
  };
}

function buildPromptRecommendation(
  action: PromptOptimizerRecommendation["action"],
  {
    confidence,
    reason,
    recommended_prompt_set_key,
    recommended_prompt_bucket,
    projected_quality_score,
    notes,
  }: Omit<PromptOptimizerRecommendation, "action">,
) {
  return {
    action,
    confidence,
    reason,
    recommended_prompt_set_key,
    recommended_prompt_bucket,
    projected_quality_score,
    notes,
  } satisfies PromptOptimizerRecommendation;
}

function hasHighSeverityRiskFlag(riskFlags: readonly string[]) {
  return riskFlags.some((riskFlag) => {
    const normalized = riskFlag.trim().toLowerCase();

    return (
      normalized.startsWith("high:") ||
      normalized.startsWith("high_") ||
      normalized.startsWith("severity:high") ||
      normalized.includes("high-severity") ||
      normalized.includes("high_severity")
    );
  });
}

function parsePromptSnapshot(
  snapshot: PromptOptimizerPromptSnapshot,
): PromptOptimizerPromptSnapshot {
  return {
    prompt_library_id: normalizeRequiredString(
      snapshot.prompt_library_id,
      "prompt_library_id",
    ),
    prompt_bucket: snapshot.prompt_bucket,
    sector_key: normalizeOptionalString(snapshot.sector_key),
    risk_flags: readStringArray(snapshot.risk_flags, "risk_flags"),
    is_core: Boolean(snapshot.is_core),
    is_active: Boolean(snapshot.is_active),
    current_core_prompt_set_version:
      snapshot.current_core_prompt_set_version ?? null,
    times_used: readNonNegativeInteger(snapshot.times_used, "times_used"),
    quality_score:
      snapshot.quality_score === null
        ? null
        : readUnitScore(snapshot.quality_score, "quality_score"),
    stability_score:
      snapshot.stability_score === null
        ? null
        : readUnitScore(snapshot.stability_score, "stability_score"),
    relevance_score:
      snapshot.relevance_score === null
        ? null
        : readUnitScore(snapshot.relevance_score, "relevance_score"),
  };
}

function requireScore(
  snapshot: PromptOptimizerPromptSnapshot,
  field: "quality_score" | "stability_score" | "relevance_score",
) {
  const value = snapshot[field];

  if (typeof value !== "number") {
    throw new Error(
      `${field} is required once prompt ${snapshot.prompt_library_id} has enough usage for optimizer decisions.`,
    );
  }

  return value;
}

export function recommendPromptOptimization(
  input: PromptOptimizerPromptSnapshot,
): PromptOptimizationDecision {
  const snapshot = parsePromptSnapshot(input);
  const explanation = [
    `times_used ${snapshot.times_used}`,
    `is_core ${snapshot.is_core}`,
    `high_severity_risk_flags ${hasHighSeverityRiskFlag(snapshot.risk_flags)}`,
  ];

  if (snapshot.times_used < PROMPT_OPTIMIZER_THRESHOLDS.needs_more_data_times_used) {
    return {
      optimizer_version: PROMPT_OPTIMIZER_VERSION,
      prompt_library_id: snapshot.prompt_library_id,
      recommendation: buildPromptRecommendation("needs_more_data", {
        confidence: 0.9,
        reason: `Prompt has only ${snapshot.times_used} uses, below the ${PROMPT_OPTIMIZER_THRESHOLDS.needs_more_data_times_used}-use minimum for optimizer promotion or archive decisions.`,
        recommended_prompt_set_key: null,
        recommended_prompt_bucket: snapshot.prompt_bucket,
        projected_quality_score: snapshot.quality_score,
        notes: "Keep collecting rollup data before changing prompt status.",
      }),
      explanation: [
        ...explanation,
        `requires at least ${PROMPT_OPTIMIZER_THRESHOLDS.needs_more_data_times_used} uses before deterministic lifecycle actions apply`,
      ],
      governance: buildGovernance(false),
    };
  }

  const qualityScore = requireScore(snapshot, "quality_score");
  const stabilityScore = requireScore(snapshot, "stability_score");

  explanation.push(`quality_score ${formatScore(qualityScore)}`);
  explanation.push(`stability_score ${formatScore(stabilityScore)}`);

  if (
    snapshot.times_used >= PROMPT_OPTIMIZER_THRESHOLDS.archive.times_used &&
    qualityScore < PROMPT_OPTIMIZER_THRESHOLDS.archive.quality_score
  ) {
    return {
      optimizer_version: PROMPT_OPTIMIZER_VERSION,
      prompt_library_id: snapshot.prompt_library_id,
      recommendation: buildPromptRecommendation("archive", {
        confidence: 0.88,
        reason: `Prompt has ${snapshot.times_used} uses and quality_score ${formatScore(qualityScore)}, below the ${formatScore(PROMPT_OPTIMIZER_THRESHOLDS.archive.quality_score)} archive threshold.`,
        recommended_prompt_set_key: null,
        recommended_prompt_bucket: snapshot.prompt_bucket,
        projected_quality_score: qualityScore,
        notes:
          "Admin review is still required before archiving prompt-library rows or changing selection flows.",
      }),
      explanation: [
        ...explanation,
        `archive threshold quality_score < ${formatScore(PROMPT_OPTIMIZER_THRESHOLDS.archive.quality_score)}`,
      ],
      governance: buildGovernance(false),
    };
  }

  const hasHighSeverityRisk = hasHighSeverityRiskFlag(snapshot.risk_flags);

  if (
    !snapshot.is_core &&
    snapshot.times_used >=
      PROMPT_OPTIMIZER_THRESHOLDS.consider_for_next_core_version.times_used
  ) {
    const relevanceScore = requireScore(snapshot, "relevance_score");

    explanation.push(`relevance_score ${formatScore(relevanceScore)}`);

    if (
      qualityScore >=
        PROMPT_OPTIMIZER_THRESHOLDS.consider_for_next_core_version.quality_score &&
      stabilityScore >=
        PROMPT_OPTIMIZER_THRESHOLDS.consider_for_next_core_version.stability_score &&
      relevanceScore >=
        PROMPT_OPTIMIZER_THRESHOLDS.consider_for_next_core_version.relevance_score &&
      !hasHighSeverityRisk
    ) {
      return {
        optimizer_version: PROMPT_OPTIMIZER_VERSION,
        prompt_library_id: snapshot.prompt_library_id,
        recommendation: buildPromptRecommendation(
          "consider_for_next_core_version",
          {
            confidence: 0.85,
            reason: `Prompt meets next-core review thresholds with ${snapshot.times_used} uses, quality_score ${formatScore(qualityScore)}, stability_score ${formatScore(stabilityScore)}, and relevance_score ${formatScore(relevanceScore)}.`,
            recommended_prompt_set_key: "core",
            recommended_prompt_bucket: snapshot.prompt_bucket,
            projected_quality_score: qualityScore,
            notes:
              "Explicit admin review is required. Any core promotion must happen through a new core prompt set version such as core_v2; never edit core_v1 in place.",
          },
        ),
        explanation: [
          ...explanation,
          `next-core review thresholds met`,
          `no high-severity risk flags present`,
        ],
        governance: buildGovernance(true),
      };
    }
  }

  if (
    !snapshot.is_core &&
    snapshot.times_used >=
      PROMPT_OPTIMIZER_THRESHOLDS.promote_to_diagnostic.times_used &&
    qualityScore >=
      PROMPT_OPTIMIZER_THRESHOLDS.promote_to_diagnostic.quality_score &&
    stabilityScore >=
      PROMPT_OPTIMIZER_THRESHOLDS.promote_to_diagnostic.stability_score
  ) {
    return {
      optimizer_version: PROMPT_OPTIMIZER_VERSION,
      prompt_library_id: snapshot.prompt_library_id,
      recommendation: buildPromptRecommendation("promote_to_diagnostic", {
        confidence: 0.8,
        reason: `Prompt has ${snapshot.times_used} uses, quality_score ${formatScore(qualityScore)}, and stability_score ${formatScore(stabilityScore)}, meeting the diagnostic promotion thresholds.`,
        recommended_prompt_set_key: "diagnostic",
        recommended_prompt_bucket: snapshot.prompt_bucket,
        projected_quality_score: qualityScore,
        notes: hasHighSeverityRisk
          ? "High-severity risk flags block next-core consideration, so this remains an admin-only diagnostic recommendation."
          : "Admin review is still required before adding prompts to a diagnostic prompt set.",
      }),
      explanation: [
        ...explanation,
        `diagnostic thresholds met`,
        hasHighSeverityRisk
          ? "high-severity risk flags prevent next-core consideration"
          : "no next-core governance blockers triggered",
      ],
      governance: buildGovernance(false),
    };
  }

  return {
    optimizer_version: PROMPT_OPTIMIZER_VERSION,
    prompt_library_id: snapshot.prompt_library_id,
    recommendation: buildPromptRecommendation("keep_active", {
      confidence: 0.62,
      reason:
        "Prompt has enough data to evaluate, but it does not meet the archive, diagnostic promotion, or next-core review thresholds.",
      recommended_prompt_set_key: null,
      recommended_prompt_bucket: snapshot.prompt_bucket,
      projected_quality_score: qualityScore,
      notes:
        "Keep the prompt active and continue collecting rollup evidence without changing core prompt sets.",
    }),
    explanation: [
      ...explanation,
      "prompt stays active because threshold conditions for other actions were not met",
    ],
    governance: buildGovernance(false),
  };
}

function normalizeCoverageThresholds(
  input: Omit<PromptOptimizerCoverageInput, "prompts">,
): CoverageThresholds {
  return {
    minimum_active_prompts_per_bucket: readPositiveInteger(
      input.minimum_active_prompts_per_bucket ??
        PROMPT_OPTIMIZER_COVERAGE_DEFAULTS.minimum_active_prompts_per_bucket,
      "minimum_active_prompts_per_bucket",
    ),
    minimum_active_prompts_per_sector_bucket: readPositiveInteger(
      input.minimum_active_prompts_per_sector_bucket ??
        PROMPT_OPTIMIZER_COVERAGE_DEFAULTS.minimum_active_prompts_per_sector_bucket,
      "minimum_active_prompts_per_sector_bucket",
    ),
    minimum_times_used_per_bucket: readPositiveInteger(
      input.minimum_times_used_per_bucket ??
        PROMPT_OPTIMIZER_COVERAGE_DEFAULTS.minimum_times_used_per_bucket,
      "minimum_times_used_per_bucket",
    ),
    minimum_times_used_per_sector_bucket: readPositiveInteger(
      input.minimum_times_used_per_sector_bucket ??
        PROMPT_OPTIMIZER_COVERAGE_DEFAULTS.minimum_times_used_per_sector_bucket,
      "minimum_times_used_per_sector_bucket",
    ),
  };
}

function normalizeCoveragePrompts(
  prompts: PromptOptimizerCoverageInput["prompts"],
) {
  return prompts.map((prompt) => ({
    prompt_library_id: normalizeRequiredString(
      prompt.prompt_library_id,
      "coverage prompt_library_id",
    ),
    prompt_bucket: prompt.prompt_bucket,
    sector_key: normalizeOptionalString(prompt.sector_key),
    is_active: Boolean(prompt.is_active),
    times_used: readNonNegativeInteger(prompt.times_used, "coverage times_used"),
  }));
}

function normalizeExpectedBuckets(expectedBuckets?: readonly PromptBucket[]) {
  const buckets = expectedBuckets?.length ? [...expectedBuckets] : [...PROMPT_BUCKETS];

  return Array.from(new Set(buckets));
}

function normalizeExpectedSectors(
  prompts: ReturnType<typeof normalizeCoveragePrompts>,
  expectedSectors?: readonly string[],
) {
  const sectors =
    expectedSectors?.length
      ? expectedSectors
      : prompts.flatMap((prompt) => (prompt.sector_key ? [prompt.sector_key] : []));

  return Array.from(
    new Set(
      sectors.map((sector) => normalizeRequiredString(sector, "expected_sectors item")),
    ),
  ).sort((left, right) => left.localeCompare(right));
}

function buildCoverageRecommendation(
  input: {
    scope: "bucket" | "sector_bucket";
    sector_key: string | null;
    prompt_bucket: PromptBucket;
    active_prompt_count: number;
    total_times_used: number;
    minimum_active_prompt_count: number;
    minimum_times_used: number;
  },
): PromptOptimizerCoverageRecommendation {
  const scopeLabel =
    input.scope === "sector_bucket"
      ? `sector ${input.sector_key} and bucket ${input.prompt_bucket}`
      : `bucket ${input.prompt_bucket}`;

  return {
    optimizer_version: PROMPT_OPTIMIZER_VERSION,
    scope: input.scope,
    sector_key: input.sector_key,
    prompt_bucket: input.prompt_bucket,
    active_prompt_count: input.active_prompt_count,
    total_times_used: input.total_times_used,
    recommendation: buildPromptRecommendation(
      "generate_more_exploratory_candidates",
      {
        confidence: input.active_prompt_count === 0 ? 0.9 : 0.78,
        reason: `Exploratory coverage for ${scopeLabel} is thin with ${input.active_prompt_count} active prompts and ${input.total_times_used} total uses, below the minimums of ${input.minimum_active_prompt_count} active prompts and ${input.minimum_times_used} uses.`,
        recommended_prompt_set_key: "exploratory",
        recommended_prompt_bucket: input.prompt_bucket,
        projected_quality_score: null,
        notes:
          "Generate more exploratory candidates for this gap. This is admin-facing guidance and does not promote anything into core.",
      },
    ),
    explanation: [
      `scope ${input.scope}`,
      `active_prompt_count ${input.active_prompt_count}`,
      `total_times_used ${input.total_times_used}`,
      `minimum_active_prompt_count ${input.minimum_active_prompt_count}`,
      `minimum_times_used ${input.minimum_times_used}`,
    ],
    governance: buildGovernance(false),
  };
}

export function recommendExploratoryCoverage(
  input: PromptOptimizerCoverageInput,
): PromptOptimizerCoverageRecommendation[] {
  const prompts = normalizeCoveragePrompts(input.prompts);
  const thresholds = normalizeCoverageThresholds(input);
  const expectedBuckets = normalizeExpectedBuckets(input.expected_buckets);
  const expectedSectors = normalizeExpectedSectors(prompts, input.expected_sectors);
  const activePrompts = prompts.filter((prompt) => prompt.is_active);
  const recommendations: PromptOptimizerCoverageRecommendation[] = [];

  for (const promptBucket of expectedBuckets) {
    const promptsInBucket = activePrompts.filter(
      (prompt) => prompt.prompt_bucket === promptBucket,
    );
    const totalTimesUsed = promptsInBucket.reduce(
      (sum, prompt) => sum + prompt.times_used,
      0,
    );

    if (
      promptsInBucket.length < thresholds.minimum_active_prompts_per_bucket ||
      totalTimesUsed < thresholds.minimum_times_used_per_bucket
    ) {
      recommendations.push(
        buildCoverageRecommendation({
          scope: "bucket",
          sector_key: null,
          prompt_bucket: promptBucket,
          active_prompt_count: promptsInBucket.length,
          total_times_used: totalTimesUsed,
          minimum_active_prompt_count:
            thresholds.minimum_active_prompts_per_bucket,
          minimum_times_used: thresholds.minimum_times_used_per_bucket,
        }),
      );
    }
  }

  for (const sectorKey of expectedSectors) {
    for (const promptBucket of expectedBuckets) {
      const promptsInSectorBucket = activePrompts.filter(
        (prompt) =>
          prompt.sector_key === sectorKey && prompt.prompt_bucket === promptBucket,
      );
      const totalTimesUsed = promptsInSectorBucket.reduce(
        (sum, prompt) => sum + prompt.times_used,
        0,
      );

      if (
        promptsInSectorBucket.length <
          thresholds.minimum_active_prompts_per_sector_bucket ||
        totalTimesUsed < thresholds.minimum_times_used_per_sector_bucket
      ) {
        recommendations.push(
          buildCoverageRecommendation({
            scope: "sector_bucket",
            sector_key: sectorKey,
            prompt_bucket: promptBucket,
            active_prompt_count: promptsInSectorBucket.length,
            total_times_used: totalTimesUsed,
            minimum_active_prompt_count:
              thresholds.minimum_active_prompts_per_sector_bucket,
            minimum_times_used:
              thresholds.minimum_times_used_per_sector_bucket,
          }),
        );
      }
    }
  }

  return recommendations.sort(
    (left, right) =>
      left.scope.localeCompare(right.scope) ||
      (left.sector_key ?? "").localeCompare(right.sector_key ?? "") ||
      left.prompt_bucket.localeCompare(right.prompt_bucket),
  );
}

export function runPromptOptimizer(
  input: RunPromptOptimizerInput,
): PromptOptimizerReport {
  const promptRecommendations = input.prompts
    .map((prompt) => recommendPromptOptimization(prompt))
    .sort((left, right) =>
      left.prompt_library_id.localeCompare(right.prompt_library_id),
    );
  const coverageRecommendations = recommendExploratoryCoverage({
    prompts: input.prompts,
    ...input.coverage,
  });

  return {
    optimizer_version: PROMPT_OPTIMIZER_VERSION,
    prompt_recommendations: promptRecommendations,
    coverage_recommendations: coverageRecommendations,
  };
}


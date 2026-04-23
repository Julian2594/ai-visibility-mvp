import {
  parsePromptSetVersion,
  type PromptSetVersion,
} from "@/lib/prompt-v3-domain";

export type SupportingPromptExecutionConfig = {
  diagnostic: {
    enabled: boolean;
    setVersion: PromptSetVersion;
    maxPrompts: number;
  };
  exploratory: {
    enabled: boolean;
    setVersion: PromptSetVersion;
    maxPrompts: number;
  };
  synchronousLatencyWarningPromptCount: number;
};

export type SupportingPromptExecutionConfigOverrides = {
  diagnostic?: Partial<SupportingPromptExecutionConfig["diagnostic"]>;
  exploratory?: Partial<SupportingPromptExecutionConfig["exploratory"]>;
  synchronousLatencyWarningPromptCount?: number;
};

export type SupportingPromptExecutionSummary = {
  diagnostic_enabled: boolean;
  exploratory_enabled: boolean;
  diagnostic_prompt_count: number;
  exploratory_prompt_count: number;
  supporting_prompt_count: number;
  latency_risk: {
    level: "none" | "visible" | "high";
    execution_mode: "sequential";
    warning_threshold: number;
  };
  limits: {
    diagnostic_max_prompts: number;
    exploratory_max_prompts: number;
  };
};

const DEFAULT_SUPPORTING_PROMPT_EXECUTION_CONFIG = {
  diagnostic: {
    enabled: false,
    setVersion: "diagnostic_v1",
    maxPrompts: 3,
  },
  exploratory: {
    enabled: false,
    setVersion: "exploratory_v1",
    maxPrompts: 2,
  },
  synchronousLatencyWarningPromptCount: 5,
} satisfies SupportingPromptExecutionConfig;

function normalizeBoolean(value: string | undefined, defaultValue: boolean) {
  if (typeof value !== "string") {
    return defaultValue;
  }

  const normalized = value.trim().toLowerCase();

  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["0", "false", "no", "off"].includes(normalized)) {
    return false;
  }

  throw new Error(
    "Supporting prompt flags must use true/false, yes/no, on/off, or 1/0.",
  );
}

function normalizePositiveInteger(
  value: string | number | undefined,
  fallback: number,
  label: string,
) {
  if (typeof value === "undefined") {
    return fallback;
  }

  const numericValue =
    typeof value === "number" ? value : Number(value.trim());

  if (!Number.isInteger(numericValue) || numericValue < 0) {
    throw new Error(`${label} must be an integer greater than or equal to 0.`);
  }

  return numericValue;
}

function normalizeSetVersion(
  value: string | undefined,
  fallback: PromptSetVersion,
  expectedKey: "diagnostic" | "exploratory",
) {
  const normalized = value?.trim();

  if (!normalized) {
    return fallback;
  }

  return parsePromptSetVersion(normalized, expectedKey, `${expectedKey} set version`);
}

export function getSupportingPromptExecutionConfig(
  overrides: SupportingPromptExecutionConfigOverrides = {},
): SupportingPromptExecutionConfig {
  const diagnosticEnabled =
    overrides.diagnostic?.enabled ??
    normalizeBoolean(
      process.env.ANALYSIS_ENABLE_DIAGNOSTIC_PROMPTS,
      DEFAULT_SUPPORTING_PROMPT_EXECUTION_CONFIG.diagnostic.enabled,
    );
  const exploratoryEnabled =
    overrides.exploratory?.enabled ??
    normalizeBoolean(
      process.env.ANALYSIS_ENABLE_EXPLORATORY_PROMPTS,
      DEFAULT_SUPPORTING_PROMPT_EXECUTION_CONFIG.exploratory.enabled,
    );

  return {
    diagnostic: {
      enabled: diagnosticEnabled,
      setVersion:
        overrides.diagnostic?.setVersion ??
        normalizeSetVersion(
          process.env.ANALYSIS_DIAGNOSTIC_PROMPT_SET_VERSION,
          DEFAULT_SUPPORTING_PROMPT_EXECUTION_CONFIG.diagnostic.setVersion,
          "diagnostic",
        ),
      maxPrompts: normalizePositiveInteger(
        overrides.diagnostic?.maxPrompts ??
          process.env.ANALYSIS_DIAGNOSTIC_PROMPT_LIMIT,
        DEFAULT_SUPPORTING_PROMPT_EXECUTION_CONFIG.diagnostic.maxPrompts,
        "ANALYSIS_DIAGNOSTIC_PROMPT_LIMIT",
      ),
    },
    exploratory: {
      enabled: exploratoryEnabled,
      setVersion:
        overrides.exploratory?.setVersion ??
        normalizeSetVersion(
          process.env.ANALYSIS_EXPLORATORY_PROMPT_SET_VERSION,
          DEFAULT_SUPPORTING_PROMPT_EXECUTION_CONFIG.exploratory.setVersion,
          "exploratory",
        ),
      maxPrompts: normalizePositiveInteger(
        overrides.exploratory?.maxPrompts ??
          process.env.ANALYSIS_EXPLORATORY_PROMPT_LIMIT,
        DEFAULT_SUPPORTING_PROMPT_EXECUTION_CONFIG.exploratory.maxPrompts,
        "ANALYSIS_EXPLORATORY_PROMPT_LIMIT",
      ),
    },
    synchronousLatencyWarningPromptCount: normalizePositiveInteger(
      overrides.synchronousLatencyWarningPromptCount ??
        process.env.ANALYSIS_SUPPORTING_PROMPT_SYNC_WARNING_COUNT,
      DEFAULT_SUPPORTING_PROMPT_EXECUTION_CONFIG.synchronousLatencyWarningPromptCount,
      "ANALYSIS_SUPPORTING_PROMPT_SYNC_WARNING_COUNT",
    ),
  };
}

export function summarizeSupportingPromptExecution(
  config: SupportingPromptExecutionConfig,
  counts: {
    diagnosticPromptCount: number;
    exploratoryPromptCount: number;
  },
): SupportingPromptExecutionSummary {
  const supportingPromptCount =
    counts.diagnosticPromptCount + counts.exploratoryPromptCount;

  return {
    diagnostic_enabled: config.diagnostic.enabled,
    exploratory_enabled: config.exploratory.enabled,
    diagnostic_prompt_count: counts.diagnosticPromptCount,
    exploratory_prompt_count: counts.exploratoryPromptCount,
    supporting_prompt_count: supportingPromptCount,
    latency_risk: {
      level:
        supportingPromptCount === 0
          ? "none"
          : supportingPromptCount >=
              config.synchronousLatencyWarningPromptCount
            ? "high"
            : "visible",
      execution_mode: "sequential",
      warning_threshold: config.synchronousLatencyWarningPromptCount,
    },
    limits: {
      diagnostic_max_prompts: config.diagnostic.maxPrompts,
      exploratory_max_prompts: config.exploratory.maxPrompts,
    },
  };
}

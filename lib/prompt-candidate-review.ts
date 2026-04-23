import type { PromptCandidate, PromptLibraryRecord } from "./prompt-v3-domain.ts";
import { createPromptLibrary } from "./prompt-library.ts";
import {
  createPromptCandidateValidator,
  parsePromptCandidateRecordRow,
  type PromptCandidateStorageClient,
} from "./prompt-candidate-validator.ts";

type QueryError = { message?: string } | null;

type SupabaseMaybeSingleResult<TData> = PromiseLike<{
  data: TData | null;
  error: QueryError;
}>;

function normalizeRequiredString(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a non-empty string.`);
  }

  const normalized = value.replace(/\s+/g, " ").trim();

  if (!normalized.length) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function normalizeOptionalString(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length ? normalized : null;
}

function formatSupabaseError(fallbackMessage: string, error: QueryError) {
  return error?.message ? `${fallbackMessage} ${error.message}` : fallbackMessage;
}

async function readMaybeSingleRow<TData>(
  query: SupabaseMaybeSingleResult<TData>,
  fallbackMessage: string,
) {
  const { data, error } = await query;

  if (error) {
    throw new Error(formatSupabaseError(fallbackMessage, error));
  }

  return data;
}

async function readSingleRow<TData>(
  query: SupabaseMaybeSingleResult<TData>,
  fallbackMessage: string,
) {
  const data = await readMaybeSingleRow(query, fallbackMessage);

  if (!data) {
    throw new Error(fallbackMessage);
  }

  return data;
}

function buildPromotionMetadata(
  metadata: Record<string, unknown>,
  candidateId: string,
  reviewer: string | null,
) {
  return {
    ...metadata,
    prompt_candidate_id: candidateId,
    promoted_from: "prompt_candidate_review",
    promoted_by: reviewer,
    promotion_defaults: {
      is_core: false,
      counts_toward_visibility_score: false,
      requires_explicit_core_set_version_workflow: true,
    },
  };
}

export function createPromptCandidateReview(client: PromptCandidateStorageClient) {
  const promptCandidateValidator = createPromptCandidateValidator(client);
  const promptLibrary = createPromptLibrary(client);

  async function getCandidateById(candidateId: string) {
    return promptCandidateValidator.getCandidateById(candidateId);
  }

  async function approveCandidate(candidateId: string, reviewedBy: string) {
    const normalizedReviewer = normalizeRequiredString(reviewedBy, "reviewedBy");
    const candidate = await getCandidateById(candidateId);

    if (!candidate) {
      throw new Error(`Prompt candidate ${candidateId} was not found.`);
    }

    if (candidate.validation_status !== "valid" || candidate.validation_errors.length) {
      throw new Error(
        `Prompt candidate ${candidateId} cannot be approved until validation passes.`,
      );
    }

    if (candidate.review_status === "archived") {
      throw new Error(`Prompt candidate ${candidateId} is archived and cannot be approved.`);
    }

    const row = await readSingleRow(
      client
        .from("prompt_candidates")
        .update({
          review_status: "approved",
          rejection_reason: null,
          reviewed_by: normalizedReviewer,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", candidateId)
        .select("*")
        .single(),
      `We could not approve prompt candidate ${candidateId}.`,
    );

    return parsePromptCandidateRecordRow(row);
  }

  async function rejectCandidate(
    candidateId: string,
    {
      reviewedBy,
      reason,
    }: {
      reviewedBy: string;
      reason: string;
    },
  ) {
    const normalizedReviewer = normalizeRequiredString(reviewedBy, "reviewedBy");
    const normalizedReason = normalizeRequiredString(reason, "reason");
    const candidate = await getCandidateById(candidateId);

    if (!candidate) {
      throw new Error(`Prompt candidate ${candidateId} was not found.`);
    }

    if (candidate.review_status === "archived") {
      throw new Error(`Prompt candidate ${candidateId} is archived and cannot be rejected.`);
    }

    const row = await readSingleRow(
      client
        .from("prompt_candidates")
        .update({
          review_status: "rejected",
          rejection_reason: normalizedReason,
          reviewed_by: normalizedReviewer,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", candidateId)
        .select("*")
        .single(),
      `We could not reject prompt candidate ${candidateId}.`,
    );

    return parsePromptCandidateRecordRow(row);
  }

  async function promoteCandidate(
    candidateId: string,
    options: {
      reviewedBy?: string | null;
    } = {},
  ): Promise<{
    candidate: PromptCandidate;
    promoted_prompt: PromptLibraryRecord;
  }> {
    const candidate = await getCandidateById(candidateId);

    if (!candidate) {
      throw new Error(`Prompt candidate ${candidateId} was not found.`);
    }

    if (candidate.validation_status !== "valid" || candidate.validation_errors.length) {
      throw new Error(
        `Prompt candidate ${candidateId} cannot be promoted because it is not valid.`,
      );
    }

    if (candidate.review_status !== "approved") {
      throw new Error(
        `Prompt candidate ${candidateId} cannot be promoted until it is explicitly approved.`,
      );
    }

    if (
      candidate.promotion_status === "promoted" ||
      candidate.promoted_prompt_library_id
    ) {
      throw new Error(`Prompt candidate ${candidateId} has already been promoted.`);
    }

    const existingPrompt = await promptLibrary.getPromptByHash(candidate.candidate_hash);

    if (existingPrompt) {
      throw new Error(
        `Prompt candidate ${candidateId} cannot be promoted because prompt hash ${candidate.candidate_hash} already exists in prompt_library.`,
      );
    }

    const normalizedReviewer =
      normalizeOptionalString(options.reviewedBy) ?? candidate.reviewed_by;

    if (!normalizedReviewer) {
      throw new Error(
        `Prompt candidate ${candidateId} cannot be promoted without a reviewer identity.`,
      );
    }

    const promotedPrompt = await promptLibrary.createApprovedPrompt({
      prompt_text: candidate.candidate_text,
      prompt_hash: candidate.candidate_hash,
      sector_key: candidate.sector_key,
      target_type: candidate.target_type,
      geo_scope: candidate.geo_scope,
      geo_name: candidate.geo_name,
      language_code: candidate.language_code,
      persona_key: candidate.persona_key,
      intent_stage: candidate.intent_stage,
      prompt_bucket: candidate.prompt_bucket,
      source_type: "prompt_candidate",
      lifecycle_status: "approved",
      is_core: false,
      is_active: true,
      rule_version: null,
      core_prompt_set_version: null,
      metadata: buildPromotionMetadata(
        candidate.metadata as Record<string, unknown>,
        candidate.id,
        normalizedReviewer,
      ),
    });
    const row = await readSingleRow(
      client
        .from("prompt_candidates")
        .update({
          promotion_status: "promoted",
          promoted_prompt_library_id: promotedPrompt.id,
          reviewed_by: normalizedReviewer,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", candidateId)
        .select("*")
        .single(),
      `We could not finalize promotion for prompt candidate ${candidateId}.`,
    );

    return {
      candidate: parsePromptCandidateRecordRow(row),
      promoted_prompt: promotedPrompt,
    };
  }

  async function archiveCandidate(
    candidateId: string,
    options: {
      reviewedBy: string;
      archivePromotedPrompt?: boolean;
    },
  ) {
    const normalizedReviewer = normalizeRequiredString(
      options.reviewedBy,
      "reviewedBy",
    );
    const archivePromotedPrompt = options.archivePromotedPrompt ?? true;
    const candidate = await getCandidateById(candidateId);

    if (!candidate) {
      throw new Error(`Prompt candidate ${candidateId} was not found.`);
    }

    let archivedPrompt: PromptLibraryRecord | null = null;
    let promotionStatus = candidate.promotion_status;

    if (candidate.promoted_prompt_library_id && archivePromotedPrompt) {
      archivedPrompt = await promptLibrary.archivePrompt(
        candidate.promoted_prompt_library_id,
      );
      promotionStatus = "archived";
    } else if (candidate.promotion_status === "not_promoted") {
      promotionStatus = "archived";
    }

    const row = await readSingleRow(
      client
        .from("prompt_candidates")
        .update({
          review_status: "archived",
          promotion_status: promotionStatus,
          rejection_reason: null,
          reviewed_by: normalizedReviewer,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", candidateId)
        .select("*")
        .single(),
      `We could not archive prompt candidate ${candidateId}.`,
    );

    return {
      candidate: parsePromptCandidateRecordRow(row),
      archived_prompt: archivedPrompt,
    };
  }

  return {
    getCandidateById,
    approveCandidate,
    rejectCandidate,
    promoteCandidate,
    archiveCandidate,
  };
}

import type { PromptOptimizerAction } from "./prompt-v3-domain";

export function normalizeAdminEmail(value: string | null | undefined) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  return normalized.length ? normalized : null;
}

export function parseAdminEmails(value: string | null | undefined) {
  return Array.from(
    new Set(
      (value ?? "")
        .split(/[\n,;]/)
        .map((item) => normalizeAdminEmail(item))
        .filter((item): item is string => Boolean(item)),
    ),
  ).sort((left, right) => left.localeCompare(right));
}

export function isAdminEmail(
  email: string | null | undefined,
  adminEmailsValue = process.env.ADMIN_EMAILS,
) {
  const normalizedEmail = normalizeAdminEmail(email);

  if (!normalizedEmail) {
    return false;
  }

  return parseAdminEmails(adminEmailsValue).includes(normalizedEmail);
}

export function getPromptOptimizerRequiredAction(action: PromptOptimizerAction) {
  switch (action) {
    case "archive":
      return "Review the evidence, then archive the prompt if the low-quality signal is confirmed.";
    case "promote_to_diagnostic":
      return "Review the prompt and add it through an explicit diagnostic prompt-set workflow if approved.";
    case "consider_for_next_core_version":
      return "Review it for a new versioned core prompt set. Do not edit the current core set in place.";
    case "needs_more_data":
      return "Leave the prompt active and collect more run data before changing lifecycle or set membership.";
    case "generate_more_exploratory_candidates":
      return "Generate or review more exploratory candidates to cover this gap.";
    case "keep_active":
    default:
      return "No immediate change is required beyond continued monitoring.";
  }
}

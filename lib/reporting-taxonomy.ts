import { PROMPT_BUCKETS, type PromptBucket } from "@/lib/prompt-v3-domain";

export const CLIENT_REPORT_SECTION_TITLES = [
  "AI Visibility Score",
  "Search Intent Breakdown",
  "Competitor Comparison",
  "Recommendation Quality",
  "Citation & Evidence Strength",
  "Growth Opportunities",
] as const;

export const CLIENT_REPORT_METHODOLOGY_NOTE =
  "Scores are based on a consistent set of realistic customer searches across AI answer engines, so progress can be tracked over time. Additional diagnostic searches may be used to identify growth opportunities, but they do not change the main AI Visibility Score.";

export const CLIENT_SAFE_VERSION_LABELS = [
  "Core prompt set version",
  "Evaluator version",
  "KPI schema version",
] as const;

export const FORBIDDEN_CLIENT_REPORT_LABELS = [
  "Benchmark AI Visibility Score",
  "Expanded Visibility Score",
  "Experimental Discovery Insights",
] as const;

export const FORBIDDEN_CLIENT_REPORT_TERMS = [
  "Core Prompt Set",
  "Diagnostic Prompt Set",
  "Exploratory Prompt Set",
  "Prompt Library",
  "Prompt Candidates",
  "Prompt Performance Rollups",
  "Prompt Optimizer",
  "KPI Evaluation Engine",
  "Scoring Engine",
] as const;

const PROMPT_BUCKET_LABELS: Record<PromptBucket, string> = {
  best_options: "Best options",
  local_nearby: "Local / nearby",
  trust_reviews: "Trust and reviews",
  price_value: "Price and value",
  alternatives: "Alternatives",
  urgent_need: "Urgent need",
  comparison: "Comparisons",
  problem_solution: "Problem solving",
};

function normalizeText(value: string | null | undefined) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizePromptBucket(
  value: PromptBucket | string | null | undefined,
): PromptBucket | null {
  const normalized = normalizeText(value);

  return PROMPT_BUCKETS.includes(normalized as PromptBucket)
    ? (normalized as PromptBucket)
    : null;
}

export function getPromptBucketLabel(
  value: PromptBucket | string | null | undefined,
) {
  const promptBucket = normalizePromptBucket(value);

  return promptBucket ? PROMPT_BUCKET_LABELS[promptBucket] : "Search visibility";
}

export function getOrderedPromptBucketLabels() {
  return PROMPT_BUCKETS.map((promptBucket) => ({
    key: promptBucket,
    label: PROMPT_BUCKET_LABELS[promptBucket],
  }));
}

export function getRecommendationStrengthLabel(
  value: number | null | undefined,
) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }

  if (value >= 0.66) {
    return "High";
  }

  if (value >= 0.33) {
    return "Medium";
  }

  return "Low";
}

export function getGrowthOpportunityCopy(input: {
  type?: string | null;
  prompt_bucket?: PromptBucket | string | null;
  competitor_name?: string | null;
  title?: string | null;
  summary?: string | null;
}) {
  const promptBucket = normalizePromptBucket(input.prompt_bucket);
  const competitorName = normalizeText(input.competitor_name);

  if (input.type === "low_citation_strength") {
    return {
      title: "Build trusted third-party mentions",
      summary:
        "Earn more credible third-party references and make it easier for AI answers to cite proof outside your own site.",
    };
  }

  if (input.type === "low_recommendation_quality") {
    return {
      title: "Make your business easier to recommend clearly",
      summary:
        "Sharpen your messaging so AI answers can move from a passing mention to a confident recommendation.",
    };
  }

  if (input.type === "competitor_gap" && competitorName) {
    return {
      title: `Close the gap with ${competitorName}`,
      summary:
        "A competing brand is showing up and winning recommendation moments more often than you in important customer searches.",
    };
  }

  if (promptBucket === "urgent_need") {
    return {
      title: "Improve visibility for urgent searches",
      summary:
        "Create clearer fast-decision content so AI answers can surface you when customers need help right away.",
    };
  }

  if (promptBucket === "trust_reviews") {
    return {
      title: "Strengthen proof for trust and review searches",
      summary:
        "Add stronger review, proof, and credibility signals so AI answers can support why customers should trust you.",
    };
  }

  if (promptBucket === "comparison") {
    return {
      title: "Create clearer comparison content",
      summary:
        "Help AI answers explain how you differ from alternatives with side-by-side positioning and decision criteria.",
    };
  }

  if (promptBucket === "price_value") {
    return {
      title: "Improve pricing/value content",
      summary:
        "Clarify pricing, packaging, and value so AI answers can explain why your offer is worth choosing.",
    };
  }

  if (promptBucket === "local_nearby") {
    return {
      title: "Strengthen local visibility signals",
      summary:
        "Make service areas, locations, and local proof easier for AI answers to recognize and cite.",
    };
  }

  if (promptBucket === "alternatives") {
    return {
      title: "Clarify when customers should switch or compare",
      summary:
        "Publish stronger alternative and switching-positioning content so AI answers know when to include you.",
    };
  }

  if (promptBucket === "problem_solution") {
    return {
      title: "Show clearer problem-solving proof",
      summary:
        "Tie your product or service more directly to the customer problem so AI answers can connect you to the need.",
    };
  }

  if (promptBucket === "best_options") {
    return {
      title: "Make it clearer why you belong in best-of answers",
      summary:
        "Spell out differentiators, proof, and use cases so AI answers can include you among the best options.",
    };
  }

  return {
    title: normalizeText(input.title) || "Strengthen overall AI visibility",
    summary:
      normalizeText(input.summary) ||
      "Focus on the weakest customer search areas first so AI answers can mention and recommend you more confidently.",
  };
}

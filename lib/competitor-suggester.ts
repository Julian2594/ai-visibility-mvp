import type {
  CompetitorRecord,
  CompetitorSuggestion,
  CompetitorSuggestionResponse,
  ProjectRecord,
} from "@/lib/projects";

const COMPETITOR_SUGGESTION_SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          website_url: {
            anyOf: [{ type: "string" }, { type: "null" }],
          },
          reason: { type: "string" },
          confidence: {
            type: "string",
            enum: ["high", "medium", "low"],
          },
        },
        required: ["name", "website_url", "reason", "confidence"],
        additionalProperties: false,
      },
    },
  },
  required: ["suggestions"],
  additionalProperties: false,
} as const;

type ResponsesApiOutput = {
  output_text?: string;
  output?: Array<{
    content?: Array<
      | {
          type?: string;
          text?: string;
        }
      | {
          type?: string;
          value?: string;
        }
    >;
  }>;
  error?: {
    message?: string;
  };
};

function buildSystemPrompt() {
  return [
    "You are a market research assistant for a SaaS app that tracks recommendation visibility.",
    "Use web search to identify direct competitors or strong alternatives for the target project.",
    "Return only 5 to 8 competitors that a buyer or evaluator would realistically compare against.",
    "Avoid the target itself, obvious parent companies unless they are the actual competing offering, and duplicate suggestions.",
    "Keep reasons concise, factual, and plain English.",
    "If you are unsure about the website URL, return null instead of guessing.",
  ].join(" ");
}

function buildUserPrompt(project: ProjectRecord, competitors: CompetitorRecord[]) {
  const existingCompetitors = competitors.length
    ? competitors
        .map((competitor) => competitor.name)
        .sort((left, right) => left.localeCompare(right))
        .join(", ")
    : "None yet";

  const aliases = project.aliases.length ? project.aliases.join(", ") : "None";

  return [
    "Suggest competitors for this target project.",
    `Target type: ${project.target_type}`,
    `Name: ${project.name}`,
    `Website URL: ${project.website_url ?? "Not provided"}`,
    `Category: ${project.category ?? "Not provided"}`,
    `Market: ${project.market ?? "Not provided"}`,
    `Country: ${project.country ?? "Not provided"}`,
    `Description: ${project.description ?? "Not provided"}`,
    `Aliases: ${aliases}`,
    `Existing competitors to avoid: ${existingCompetitors}`,
    "Return competitors in the required schema only.",
  ].join("\n");
}

function extractOutputText(payload: ResponsesApiOutput) {
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text;
  }

  const text = (payload.output ?? [])
    .flatMap((item) => item.content ?? [])
    .map((content) => {
      if ("text" in content && typeof content.text === "string") {
        return content.text;
      }

      if ("value" in content && typeof content.value === "string") {
        return content.value;
      }

      return "";
    })
    .join("")
    .trim();

  return text;
}

function validateSuggestion(
  suggestion: unknown,
): suggestion is CompetitorSuggestion {
  if (!suggestion || typeof suggestion !== "object") {
    return false;
  }

  const candidate = suggestion as Record<string, unknown>;

  return (
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0 &&
    (typeof candidate.website_url === "string" || candidate.website_url === null) &&
    typeof candidate.reason === "string" &&
    candidate.reason.trim().length > 0 &&
    (candidate.confidence === "high" ||
      candidate.confidence === "medium" ||
      candidate.confidence === "low")
  );
}

function normalizeSuggestionResponse(
  response: unknown,
  project: ProjectRecord,
  competitors: CompetitorRecord[],
): CompetitorSuggestionResponse {
  if (!response || typeof response !== "object") {
    throw new Error("OpenAI returned an invalid competitor suggestion payload.");
  }

  const payload = response as Record<string, unknown>;
  const rawSuggestions = payload.suggestions;

  if (!Array.isArray(rawSuggestions)) {
    throw new Error("OpenAI did not return a suggestions array.");
  }

  const existingKeys = new Set(
    [
      project.name.toLowerCase(),
      ...project.aliases.map((alias) => alias.toLowerCase()),
      ...competitors.map((competitor) => competitor.name.toLowerCase()),
    ].filter(Boolean),
  );

  const suggestions = rawSuggestions
    .filter(validateSuggestion)
    .filter((suggestion) => !existingKeys.has(suggestion.name.trim().toLowerCase()))
    .slice(0, 8);

  if (suggestions.length < 5 || suggestions.length > 8) {
    throw new Error("OpenAI did not return the required 5 to 8 suggestions.");
  }

  return { suggestions };
}

export async function suggestCompetitorsForProject(
  project: ProjectRecord,
  competitors: CompetitorRecord[],
) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured on the server.");
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_COMPETITOR_MODEL ?? "gpt-5.4-mini",
      input: [
        { role: "system", content: buildSystemPrompt() },
        { role: "user", content: buildUserPrompt(project, competitors) },
      ],
      tools: [
        {
          type: "web_search",
          search_context_size: "high",
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "competitor_suggestions",
          schema: COMPETITOR_SUGGESTION_SCHEMA,
          strict: true,
        },
      },
    }),
    cache: "no-store",
  });

  const payload = (await response.json()) as ResponsesApiOutput;

  if (!response.ok) {
    throw new Error(
      payload.error?.message ??
        "OpenAI competitor suggestions failed. Please try again.",
    );
  }

  const outputText = extractOutputText(payload);

  if (!outputText) {
    throw new Error("OpenAI returned an empty competitor suggestion response.");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(outputText);
  } catch {
    throw new Error("OpenAI returned malformed JSON for competitor suggestions.");
  }

  return normalizeSuggestionResponse(parsed, project, competitors);
}

import "server-only";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const DEFAULT_OPENAI_MODEL = "gpt-5.4-mini";
const WEB_SEARCH_TOOL = {
  type: "web_search",
  search_context_size: "high",
} as const;

type JsonSchemaObject = {
  type: "object";
  properties: Record<string, unknown>;
  required: readonly string[];
  additionalProperties: boolean;
};

type ResponsesApiContent =
  | {
      type?: string;
      text?: string;
    }
  | {
      type?: string;
      value?: string;
    };

type ResponsesApiPayload = {
  output_text?: string;
  output?: Array<{
    content?: ResponsesApiContent[];
  }>;
  error?: {
    message?: string;
  };
};

type StructuredResponseRequest = {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  schemaName: string;
  schema: JsonSchemaObject;
  tools?: ReadonlyArray<Record<string, unknown>>;
};

function normalizeModelOverride(value: string | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

const sharedDefaultModel =
  normalizeModelOverride(process.env.OPENAI_DEFAULT_MODEL) ?? DEFAULT_OPENAI_MODEL;

export const OPENAI_MODEL_CONFIG = {
  defaultModel: sharedDefaultModel,
  taskModels: {
    competitorSuggestions:
      normalizeModelOverride(process.env.OPENAI_COMPETITOR_MODEL) ??
      sharedDefaultModel,
  },
  analysisModes: {
    web_assisted: {
      model:
        normalizeModelOverride(process.env.OPENAI_ANALYSIS_MODEL) ??
        sharedDefaultModel,
      tools: [WEB_SEARCH_TOOL],
    },
  },
} as const;

export type AnalysisMode = keyof typeof OPENAI_MODEL_CONFIG.analysisModes;

export const DEFAULT_ANALYSIS_MODE: AnalysisMode = "web_assisted";

function getOpenAiApiKey() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured on the server.");
  }

  return apiKey;
}

function extractOutputText(payload: ResponsesApiPayload) {
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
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

export async function requestStructuredResponse<TParsed>({
  model,
  systemPrompt,
  userPrompt,
  schemaName,
  schema,
  tools = [],
}: StructuredResponseRequest) {
  const response = await fetch(OPENAI_RESPONSES_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getOpenAiApiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      tools,
      text: {
        format: {
          type: "json_schema",
          name: schemaName,
          schema,
          strict: true,
        },
      },
    }),
    cache: "no-store",
  });

  const responseText = await response.text();
  let payload: ResponsesApiPayload;

  try {
    payload = JSON.parse(responseText) as ResponsesApiPayload;
  } catch {
    if (!response.ok) {
      throw new Error(responseText || "OpenAI request failed.");
    }

    throw new Error("OpenAI returned an invalid JSON response.");
  }

  if (!response.ok) {
    throw new Error(payload.error?.message ?? "OpenAI request failed.");
  }

  const rawOutputText = extractOutputText(payload);

  if (!rawOutputText) {
    throw new Error("OpenAI returned an empty structured response.");
  }

  try {
    return {
      rawOutputText,
      parsedOutput: JSON.parse(rawOutputText) as TParsed,
    };
  } catch {
    throw new Error("OpenAI returned malformed JSON.");
  }
}

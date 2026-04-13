import { generatePromptsForProject } from "../lib/prompt-engine.ts";

const SAMPLE_PROJECTS = {
  website: {
    target_type: "website",
    category: "email marketing software",
    market: "DTC ecommerce",
    country: "United States",
    description: "Email marketing platform for growing ecommerce brands",
  },
  service: {
    target_type: "service",
    category: "managed IT services",
    market: "small business technology",
    country: "United Kingdom",
    description: "Managed IT support for small businesses with limited in-house ops",
  },
  product: {
    target_type: "product",
    category: "running shoes",
    market: "performance footwear",
    country: "Australia",
    description: "Performance running shoes for daily training and races",
  },
  brand: {
    target_type: "brand",
    category: "skincare brands",
    market: "premium beauty",
    country: "Canada",
    description: "Skincare brand for people with sensitive skin",
  },
};

const requestedTargetType = process.argv[2];
const targetTypes = requestedTargetType
  ? [requestedTargetType]
  : Object.keys(SAMPLE_PROJECTS);

for (const targetType of targetTypes) {
  const project = SAMPLE_PROJECTS[targetType];

  if (!project) {
    console.error(
      `Unknown target type "${targetType}". Use one of: ${Object.keys(SAMPLE_PROJECTS).join(", ")}`,
    );
    process.exitCode = 1;
    continue;
  }

  const prompts = generatePromptsForProject(project);

  console.log(`\n=== ${targetType.toUpperCase()} (${prompts[0]?.rule_version ?? "unknown"}) ===`);

  for (const prompt of prompts) {
    console.log(`${prompt.prompt_key} [${prompt.prompt_bucket}] ${prompt.prompt_text}`);
  }
}

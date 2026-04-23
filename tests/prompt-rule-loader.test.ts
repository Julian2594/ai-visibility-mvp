import assert from "node:assert/strict";
import test from "node:test";

import {
  applyLegacyCoreV1ImportPlan,
  buildLegacyCoreV1PromptHash,
  generatePromptsForProject,
  prepareLegacyCoreV1ImportPlan,
} from "../lib/prompt-rule-loader.ts";

const SAMPLE_PROJECT = {
  target_type: "service" as const,
  sector_key: "local_services",
  category: "aircon servicing",
  market: "households and small offices",
  country: "Singapore",
  primary_location: "Tampines",
  service_areas: ["Tampines", "Pasir Ris", "Bedok"],
  description:
    "Local service business for customers who want fast replies and dependable work",
};

test("legacy core_v1 can be loaded", () => {
  const plan = prepareLegacyCoreV1ImportPlan();
  const prompts = generatePromptsForProject(SAMPLE_PROJECT);

  assert.equal(plan.promptSet.set_key, "core");
  assert.equal(plan.promptSet.set_version, "core_v1");
  assert.equal(plan.promptCount, 70);
  assert.deepEqual(plan.sectorKeys, [
    "b2b_services",
    "dentists",
    "doctors_clinics",
    "local_services",
    "products",
    "restaurants",
    "sports_classes",
  ]);
  assert.equal(prompts.length, 10);
  assert.match(prompts[0].rule_version, /sme-geo-v2/);
});

test("prompt hash is stable", () => {
  const plan = prepareLegacyCoreV1ImportPlan();
  const firstPrompt = plan.promptLibrary[0];
  const firstHash = buildLegacyCoreV1PromptHash({
    prompt_text: firstPrompt.prompt_text,
    sector_key: firstPrompt.sector_key,
    prompt_bucket: firstPrompt.prompt_bucket,
    geo_scope: firstPrompt.geo_scope,
    geo_name: firstPrompt.geo_name,
    persona_key: firstPrompt.persona_key,
    intent_stage: firstPrompt.intent_stage,
    core_prompt_set_version: firstPrompt.core_prompt_set_version,
  });
  const secondPlan = prepareLegacyCoreV1ImportPlan();

  assert.equal(firstHash, firstPrompt.prompt_hash);
  assert.equal(secondPlan.promptLibrary[0]?.prompt_hash, firstPrompt.prompt_hash);
});

test("import is idempotent", () => {
  const plan = prepareLegacyCoreV1ImportPlan();
  const once = applyLegacyCoreV1ImportPlan({}, plan);
  const twice = applyLegacyCoreV1ImportPlan(once, plan);

  assert.deepEqual(twice, once);
  assert.equal(once.promptSets.length, 1);
  assert.equal(once.promptLibrary.length, plan.promptLibrary.length);
  assert.equal(once.promptSetItems.length, plan.promptSetItems.length);
});

test("set membership is deterministic", () => {
  const firstPlan = prepareLegacyCoreV1ImportPlan();
  const secondPlan = prepareLegacyCoreV1ImportPlan();

  assert.deepEqual(
    firstPlan.promptSetItems.map((item) => ({
      prompt_hash: item.prompt_hash,
      sort_order: item.sort_order,
    })),
    secondPlan.promptSetItems.map((item) => ({
      prompt_hash: item.prompt_hash,
      sort_order: item.sort_order,
    })),
  );
  assert.deepEqual(
    firstPlan.promptSetItems.map((item) => item.sort_order),
    Array.from({ length: firstPlan.promptSetItems.length }, (_, index) => index + 1),
  );
});

test("all imported core_v1 items count toward visibility score", () => {
  const plan = prepareLegacyCoreV1ImportPlan();

  assert.equal(
    plan.promptSetItems.every((item) => item.counts_toward_visibility_score),
    true,
  );
  assert.equal(plan.promptSetItems.every((item) => item.role === "core"), true);
});

test("no diagnostic or exploratory prompts are included in core_v1", () => {
  const plan = prepareLegacyCoreV1ImportPlan();

  assert.equal(plan.promptSet.set_type, "core");
  assert.equal(
    plan.promptSetItems.some(
      (item) => item.role === "diagnostic" || item.role === "exploratory",
    ),
    false,
  );
});

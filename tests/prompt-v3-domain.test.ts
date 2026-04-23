import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  parseGeneratedExploratoryPromptCandidate,
  parseKpiEvaluatorOutput,
  validateGeneratedExploratoryPromptCandidate,
  validateKpiEvaluatorOutput,
  validatePromptBucket,
  validatePromptRole,
} from "../lib/prompt-v3-domain.ts";

function readFixture<TValue>(fileName: string): TValue {
  const fixturePath = path.join(
    process.cwd(),
    "tests",
    "fixtures",
    "prompt-v3",
    fileName,
  );

  return JSON.parse(readFileSync(fixturePath, "utf8")) as TValue;
}

test("valid prompt candidate passes", () => {
  const fixture = readFixture<unknown>(
    "valid-generated-exploratory-prompt-candidate.json",
  );

  assert.equal(validateGeneratedExploratoryPromptCandidate(fixture), true);

  const parsed = parseGeneratedExploratoryPromptCandidate(fixture);

  assert.equal(parsed.prompt_role, "exploratory");
  assert.equal(parsed.prompt_set_version, "exploratory_v1");
  assert.equal(parsed.prompt_bucket, "comparison");
});

test("invalid prompt candidate fails", () => {
  const fixture = readFixture<unknown>(
    "invalid-generated-exploratory-prompt-candidate.json",
  );

  assert.equal(validateGeneratedExploratoryPromptCandidate(fixture), false);
  assert.throws(
    () => parseGeneratedExploratoryPromptCandidate(fixture),
    /Generated exploratory prompt candidate/,
  );
});

test("target and competitor leakage fields can be represented for later validation", () => {
  const fixture = readFixture<unknown>(
    "valid-generated-exploratory-prompt-candidate.json",
  );
  const parsed = parseGeneratedExploratoryPromptCandidate(fixture);

  assert.deepEqual(parsed.metadata.leakage_signals.potential_target_terms, [
    "Acme Analytics",
    "Acme",
  ]);
  assert.deepEqual(parsed.metadata.leakage_signals.potential_competitor_terms, [
    "Qualtrics",
    "Medallia",
  ]);
  assert.equal(parsed.metadata.leakage_signals.has_target_name_leakage, false);
  assert.equal(
    parsed.metadata.leakage_signals.has_competitor_name_leakage,
    false,
  );
});

test("valid KPI evaluator output passes", () => {
  const fixture = readFixture<unknown>("valid-kpi-evaluator-output.json");

  assert.equal(validateKpiEvaluatorOutput(fixture), true);

  const parsed = parseKpiEvaluatorOutput(fixture);

  assert.equal(parsed.target_mentioned, true);
  assert.equal(parsed.citation_count, 3);
  assert.equal(parsed.competitor_results.length, 2);
});

test("invalid KPI evaluator output fails", () => {
  const fixture = readFixture<unknown>("invalid-kpi-evaluator-output.json");

  assert.equal(validateKpiEvaluatorOutput(fixture), false);
  assert.throws(() => parseKpiEvaluatorOutput(fixture), /KPI evaluator output/);
});

test("invalid prompt role fails", () => {
  assert.equal(validatePromptRole("supporting"), false);
});

test("invalid prompt bucket fails", () => {
  assert.equal(validatePromptBucket("social_proof"), false);
});

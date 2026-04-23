import assert from "node:assert/strict";
import test from "node:test";

import {
  getPromptOptimizerRequiredAction,
  isAdminEmail,
  parseAdminEmails,
} from "../lib/admin.ts";

test("parseAdminEmails normalizes case and separators", () => {
  assert.deepEqual(
    parseAdminEmails("Admin@One.com, second@example.com\nADMIN@one.com ; third@example.com"),
    ["admin@one.com", "second@example.com", "third@example.com"],
  );
});

test("isAdminEmail matches a normalized allowlist", () => {
  assert.equal(
    isAdminEmail("ADMIN@Example.com", "admin@example.com,other@example.com"),
    true,
  );
  assert.equal(isAdminEmail("user@example.com", "admin@example.com"), false);
  assert.equal(isAdminEmail(null, "admin@example.com"), false);
});

test("optimizer action copy preserves versioned core workflow guardrails", () => {
  assert.match(
    getPromptOptimizerRequiredAction("consider_for_next_core_version"),
    /new versioned core/i,
  );
  assert.match(
    getPromptOptimizerRequiredAction("archive"),
    /archive the prompt/i,
  );
});

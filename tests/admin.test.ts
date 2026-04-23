import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  getPromptOptimizerRequiredAction,
  isAdminEmail,
  parseAdminEmails,
} from "../lib/admin.ts";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readWorkspaceFile(relativePath: string) {
  const fullPath = path.join(workspaceRoot, relativePath);

  assert.equal(existsSync(fullPath), true, `${relativePath} should exist.`);

  return readFileSync(fullPath, "utf8");
}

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

test("admin layout protects all admin routes with requireAdminSession", () => {
  const layoutContents = readWorkspaceFile("app/(admin)/admin/layout.tsx");

  assert.match(layoutContents, /requireAdminSession/);
  assert.match(layoutContents, /const session = await requireAdminSession\(\)/);
  assert.doesNotMatch(layoutContents, /getAdminRouteSession/);
});

test("admin pages exist for the Full V3 prompt engine surfaces", () => {
  const pageExpectations = [
    {
      relativePath: "app/(admin)/admin/page.tsx",
      requiredCopy: "redirect(\"/admin/prompt-library\")",
    },
    {
      relativePath: "app/(admin)/admin/prompt-library/page.tsx",
      requiredCopy: "Prompt Library",
      requiredLoader: "listAdminPromptLibrary",
    },
    {
      relativePath: "app/(admin)/admin/prompt-candidates/page.tsx",
      requiredCopy: "Prompt Candidates",
      requiredLoader: "listAdminPromptCandidates",
    },
    {
      relativePath: "app/(admin)/admin/prompt-performance/page.tsx",
      requiredCopy: "Prompt Performance",
      requiredLoader: "listAdminPromptPerformance",
    },
    {
      relativePath: "app/(admin)/admin/prompt-optimizer/page.tsx",
      requiredCopy: "Prompt Optimizer",
      requiredLoader: "getAdminPromptOptimizerReport",
    },
    {
      relativePath: "app/(admin)/admin/runs/[id]/page.tsx",
      requiredCopy: "Run Debug",
      requiredLoader: "getAdminRunDetail",
      requiredGuard: "notFound()",
    },
  ];

  for (const page of pageExpectations) {
    const contents = readWorkspaceFile(page.relativePath);

    assert.match(contents, new RegExp(page.requiredCopy.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

    if (page.requiredLoader) {
      assert.match(
        contents,
        new RegExp(page.requiredLoader.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      );
    }

    if (page.requiredGuard) {
      assert.match(
        contents,
        new RegExp(page.requiredGuard.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      );
    }
  }
});

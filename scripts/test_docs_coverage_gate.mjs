#!/usr/bin/env node
// Two-sided pin for scripts/check_docs_coverage.mjs.
//   node scripts/test_docs_coverage_gate.mjs
// PASS side: the real repo must currently report zero missing items.
// FAIL side: a manifest.json with a planted, undocumented permission must be caught.

import { checkDocsCoverage } from "./check_docs_coverage.mjs";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failed = false;

function check(name, cond) {
  if (cond) {
    console.log(`PASS: ${name}`);
  } else {
    console.log(`FAIL: ${name}`);
    failed = true;
  }
}

// --- PASS side: the real repo has no drift ---
const realMissing = checkDocsCoverage(ROOT);
check(
  `real repo reports zero missing items (got ${realMissing.length}: ${realMissing.join("; ")})`,
  realMissing.length === 0,
);

// --- FAIL side: plant an undocumented permission in a scratch copy, must be caught ---
const tmp = mkdtempSync(path.join(os.tmpdir(), "bedag-docs-gate-"));
try {
  const manifest = JSON.parse(readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  manifest.permissions = [...manifest.permissions, "totallyPlantedFakePermission"];
  writeFileSync(path.join(tmp, "manifest.json"), JSON.stringify(manifest, null, 2));
  writeFileSync(path.join(tmp, "package.json"), readFileSync(path.join(ROOT, "package.json")));
  writeFileSync(path.join(tmp, "README.md"), readFileSync(path.join(ROOT, "README.md")));

  const plantedMissing = checkDocsCoverage(tmp);
  check(
    "planted undocumented permission is caught",
    plantedMissing.some((m) => m.includes("totallyPlantedFakePermission")),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

process.exit(failed ? 1 : 0);

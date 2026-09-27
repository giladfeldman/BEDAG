#!/usr/bin/env node
// Documentation-drift gate: the public surface in manifest.json must appear in README.md.
//
//   node scripts/check_docs_coverage.mjs
//
// Exit 0 = every permission, command and the extension ID is documented in README.md.
// Exit 1 = drift, with every missing item listed. Wired into bedag-cleanup Section 1.0.
// Pinned two-sided by scripts/test_docs_coverage_gate.mjs.
//
// The surface is DERIVED from manifest.json (permissions, commands, browser_specific_settings.gecko.id)
// so a new permission or command is covered the moment it exists -- there is no hand-kept list here.
// "Documented" means the literal string appears anywhere in README.md.

import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function checkDocsCoverage(root = ROOT) {
  const manifest = JSON.parse(readFileSync(path.join(root, "manifest.json"), "utf8"));
  const readme = readFileSync(path.join(root, "README.md"), "utf8");

  const missing = [];

  // Permissions: each requested permission must be named somewhere in README.md
  // (the Disclaimer section lists them for the user to review before installing).
  for (const perm of manifest.permissions ?? []) {
    if (!readme.includes(perm)) missing.push(`permission "${perm}" not mentioned in README.md`);
  }

  // Commands: each keyboard-shortcut command must be documented (by its description
  // text or its suggested key), so a new shortcut doesn't ship silently undocumented.
  for (const [id, cmd] of Object.entries(manifest.commands ?? {})) {
    const key = cmd.suggested_key?.default;
    const mentioned =
      readme.includes(id) ||
      (key && readme.includes(key)) ||
      readme.toLowerCase().includes(String(cmd.description ?? "").toLowerCase());
    if (!mentioned) missing.push(`command "${id}" (${cmd.description ?? "no description"}) not documented in README.md`);
  }

  // Extension ID: the Firefox add-on ID must be documented (README's Extension ID table).
  const geckoId = manifest.browser_specific_settings?.gecko?.id;
  if (geckoId && !readme.includes(geckoId)) missing.push(`gecko id "${geckoId}" not mentioned in README.md`);

  // Version: manifest.json and package.json must agree (release-parity also checks this;
  // duplicated here cheaply since it is part of the "surface" a reader trusts).
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  if (pkg.version !== manifest.version) {
    missing.push(`package.json version "${pkg.version}" != manifest.json version "${manifest.version}"`);
  }

  return missing;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const missing = checkDocsCoverage();
  if (missing.length === 0) {
    console.log("PASS: every manifest.json permission, command, gecko id and version is documented in README.md");
    process.exit(0);
  }
  console.log(`FAIL: ${missing.length} undocumented item(s):`);
  for (const m of missing) console.log(`  - ${m}`);
  process.exit(1);
}

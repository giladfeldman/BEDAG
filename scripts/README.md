# Scripts

| Script | Purpose |
|--------|---------|
| [package-firefox.ps1](package-firefox.ps1) | Build `dist/bedag-<version>-unsigned.xpi` (+ SHA256) for sharing; see [docs/INSTALL-XPI.md](../docs/INSTALL-XPI.md). |
| [test-url-match.js](test-url-match.js) | Dev check: rule matching / Maps vs Search specificity (`node scripts/test-url-match.js`). |
| [test-list-accounts-parse.js](test-list-accounts-parse.js) | Dev check: ListAccounts response parser (`node scripts/test-list-accounts-parse.js`). |
| [test-regressions.js](test-regressions.js) | Regression checks: host matching, import check, rule identity, storage replies (`node scripts/test-regressions.js`). |
| [sign-firefox.ps1](sign-firefox.ps1) | Have Mozilla sign the add-on (unlisted); see [docs/INSTALL-XPI.md](../docs/INSTALL-XPI.md). |
| [check-release-parity.mjs](check-release-parity.mjs) | Compare versions, tags and GitHub releases. |
| [check_docs_coverage.mjs](check_docs_coverage.mjs) | Fail when README.md misses a permission, command or the extension ID ([its own test](test_docs_coverage_gate.mjs)). |

The three `test-*.js` checks run in the release workflow; none of these files is part of the shipped extension.

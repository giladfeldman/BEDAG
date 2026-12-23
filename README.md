# BEDAG — Better Default Account Google

[![License: AGPL-3.0-only](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](LICENSE)

**BEDAG** is a Firefox extension that opens Google services (Gmail, Maps, Drive, Meet, Calendar, Scholar, Sheets, YouTube, and dozens more) with the Google account **you** choose — via per-service rules, named profiles, and one-click account switching.

Repository: [github.com/giladfeldman/BEDAG](https://github.com/giladfeldman/BEDAG)

> BEDAG is a community fork. It is **not** the official [Default Google Account](https://addons.mozilla.org/en-US/firefox/addon/default-google-account/) add-on on Mozilla Add-ons. You can install both, but **enable only one** at a time (both redirect Google URLs).

## Why BEDAG exists

If you use multiple Google accounts, the wrong inbox or Maps profile opens by default. BEDAG adds `?authuser=N` (or equivalent) **before** the page loads, using rules you control.

BEDAG builds on [default.wtf](https://www.default.wtf/) / [uptechteam/default.wtf](https://github.com/uptechteam/default.wtf) and [diegomarzaa/default.wtf](https://github.com/diegomarzaa/default.wtf), with Firefox-specific fixes (Maps redirects, account detection, profiles, import/export). See [docs/ATTRIBUTION.md](docs/ATTRIBUTION.md) and [NOTICE.md](NOTICE.md).

## Features

| Feature | Description |
|---------|-------------|
| **Per-service rules** | e.g. Gmail → work account, Maps → personal |
| **Profiles** | Separate rule sets (Default, Work, …) with inheritance |
| **Quick switch** | Switch the active tab’s account from the toolbar popup |
| **Account refresh** | Detects signed-in accounts from Google (Refresh in popup) |
| **Import / export** | JSON backup; supports legacy v1.14 `{ rules, defaultAccount }` |
| **55+ services** | Updated URLs (`google.com/maps`, Looker Studio, AI Studio, …) |
| **Shortcuts** | Alt+1–4; accounts 5–9 have no key until you set one (under `about:addons` → Manage → Shortcuts) |

### Keyboard shortcuts

Nine commands are registered (`manifest.json` → `commands`), one per account slot 1–9. Only
1–4 ship a default key binding; 5–9 have no default and must be bound manually.

| Command | Description | Default key |
|---------|-------------|-------------|
| `switch_to_ga_1` | Switch to Google™ Account #1 | Alt+1 |
| `switch_to_ga_2` | Switch to Google™ Account #2 | Alt+2 |
| `switch_to_ga_3` | Switch to Google™ Account #3 | Alt+3 |
| `switch_to_ga_4` | Switch to Google™ Account #4 | Alt+4 |
| `switch_to_ga_5` | Switch to Google™ Account #5 | none (set your own) |
| `switch_to_ga_6` | Switch to Google™ Account #6 | none (set your own) |
| `switch_to_ga_7` | Switch to Google™ Account #7 | none (set your own) |
| `switch_to_ga_8` | Switch to Google™ Account #8 | none (set your own) |
| `switch_to_ga_9` | Switch to Google™ Account #9 | none (set your own) |

Rebind any of these under `about:addons` → gear icon → **Manage Extension Shortcuts**.

## Install (Firefox)

BEDAG is not published on addons.mozilla.org. Pick one:

### Option A — Signed build (installs permanently)

Release Firefox only installs extensions Mozilla has signed. Sign your own build with a free
add-on developer account — the add-on stays unlisted and is never published:

```powershell
npm ci
.\scripts\sign-firefox.ps1
```

Then `about:addons` → gear icon → **Install Add-on From File…** → pick the signed `.xpi` from
`dist/`. It survives restarts. Credentials and full steps:
[docs/INSTALL-XPI.md](docs/INSTALL-XPI.md).

### Option B — Unsigned `.xpi` (reload after every restart)

1. Get **`bedag-<version>-unsigned.xpi`** from [GitHub Releases](https://github.com/giladfeldman/BEDAG/releases).
2. Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select the `.xpi`.
3. Follow steps 4–7 below.

Full steps and troubleshooting: [docs/INSTALL-XPI.md](docs/INSTALL-XPI.md).

### Option C — Clone and load source

1. Clone this repo:
   ```bash
   git clone https://github.com/giladfeldman/BEDAG.git
   cd BEDAG
   ```
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select **`manifest.json`** in the repo root.
4. Pin **BEDAG** on the toolbar.
5. **Disable** the official **Default Google Account** add-on in `about:addons` if present (avoid double redirects).
6. Open [google.com](https://www.google.com) while signed in → open BEDAG popup → **Refresh** under Google accounts.
7. Add rules (**Edit** or **Import JSON**) — see [docs/MIGRATION.md](docs/MIGRATION.md) if moving from the official add-on.

After a Firefox restart, load the temporary add-on again (`about:debugging` or reload the same `.xpi`). Your rules persist in extension storage once saved or imported.

### Build `.xpi` locally

```powershell
.\scripts\package-firefox.ps1
```

Output: `dist/bedag-<version>-unsigned.xpi` (+ `.sha256` checksum). Same temporary-install flow as Option B.

## Quick start

1. **Refresh** accounts (with a Google tab open and signed in).
2. **Settings → Rules** — add rules (service → account).
3. Open a service in a **new tab** (e.g. `https://www.google.com/maps`) — URL should get `?authuser=N` for the rule’s account.
4. **Settings → Import / Export → Export** — keep a JSON backup.

## Migrate from the official add-on

The official extension cannot export settings, and it uses a **different extension ID**, so BEDAG cannot read its storage automatically.

Follow [docs/MIGRATION.md](docs/MIGRATION.md): note your rules, import JSON, or use the one-time storage copy steps.

## Extension ID

| Extension | Firefox ID |
|-----------|------------|
| **BEDAG** (this project) | `bedag@giladfeldman.github` |
| Official AMO add-on | `roman.furman@uptech.team` |

If you previously used a private beta build with another ID, export rules from that build (or note them manually), then import into BEDAG after loading this manifest.

## Project layout

| Path | Purpose |
|------|---------|
| `manifest.json` | Firefox MV2 manifest (load this) |
| `manifest.chrome.json` | Chrome MV3 reference — not used on Firefox |
| `utils.js` | URL matching, services catalogue, storage, account parsing |
| `service-worker.js` | Background redirects, messages, account fetch |
| `app.js` | Popup shell, quick switch, settings |
| `rules.js` / `profiles.js` | Rules and profile editors |
| `popup.html` / `styles.css` | UI |
| `images/` | Icons and service logos |
| `docs/` | Migration, testing, attribution |
| `examples/` | Sample legacy import JSON |
| `scripts/` | Package script and dev tests |

## Development

- Manual checklist: [docs/TESTING.md](docs/TESTING.md)
- Release history: [CHANGELOG.md](CHANGELOG.md)
- Contributor notes: [CONTRIBUTING.md](CONTRIBUTING.md)

Reload after code changes: `about:debugging` → **Reload** (prefer **Reload** over **Remove** so storage is kept).

## How to cite

If you reference BEDAG in writing, see [CITATION.cff](CITATION.cff) for the citable metadata.

## Third-party notices

Parts of this extension come from upstream projects released under the BSD 3-Clause licence; their copyright notices and licence text are kept in [NOTICE.md](NOTICE.md) and must be retained.

## Permissions

BEDAG requests these permissions (`manifest.json` → `permissions`), each used for one purpose only:

| Permission | Why BEDAG needs it |
|------------|---------------------|
| `storage` | Save your rules, profiles and account list in Firefox's extension storage |
| `tabs` | Read the URL of the tab a rule should redirect, and open the popup's context |
| `webNavigation` | Fallback for page loads `webRequest` did not see: the page is loaded again with the right account |
| `webRequest` | Inspect the outgoing request to Google to decide whether a rule applies |
| `webRequestBlocking` | Rewrite/redirect the request in place (adds `?authuser=N`) instead of loading then reloading |
| `management` | Warn you if the official Default Google Account add-on is also enabled (avoid double redirects) |
| `<all_urls>` | Access to every site: rules can target the 55+ supported Google services in any country, and custom rules any address |

BEDAG sends none of this data anywhere. It keeps it in Firefox's sync-type extension storage: if you
use Firefox Sync with add-on data switched on, Mozilla copies your rules and account e-mails to your
Firefox account and your other devices, as it does for any add-on. BEDAG has no server and no telemetry. When you
click a signed-out account, its e-mail is passed to Google's own sign-in page (see `data_collection_permissions`
in `manifest.json`, declared `"none"`).

## Disclaimer

BEDAG is provided as-is. Not affiliated with Google, Mozilla, or Uptech/default.wtf maintainers. Use at your own risk; review the permissions above before installing.

<!-- license-citation:start -->
## License and citation

Copyright (C) 2021-2026 Gilad Feldman.

This software is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). You may use, study, modify and share it, including for commercial purposes, provided that the complete source code of any modified version is published under the same licence - including when the modified version is offered as a hosted online service.

**Commercial licences** without these conditions are available from the author: Gilad Feldman (https://orcid.org/0000-0003-2812-6599).

Versions released before 2026-11-06 were licensed under BSD and remain available under those terms.

**How to cite.** If you use this software in research, please cite it. GitHub's *Cite this repository* button (from [CITATION.cff](CITATION.cff)) gives APA and BibTeX. In APA style:

> Feldman, G. (2026). *BEDAG: Better Default Account Google* (Version 1.0.7) [Computer software]. https://github.com/giladfeldman/BEDAG

<!-- license-citation:end -->

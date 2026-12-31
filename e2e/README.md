# e2e — outside-in scenarios for this surface

End-user scenarios that drive the running app from the outside, on localhost, with
synthetic data. Run them with the shared skill `outside-in-e2e-testing`.

## Start, seed, sign in (fill these in; never guess them)

Filled by the environment bootstrap story (priitkustala/ai-news#40) with the real commands and ports (LOCKED specification, section Local test environment, SHA-256 d32043642ac985b907e6ccb80e8d1fc4868ae3c526c2453ccace6517a3dac890). Commands run in this repository's dev container from the repository root. The backend's stack is started first, in ai-news-backend (its `AGENTS.md`, row Start the stack). The full table is in `../AGENTS.md`, Build, Test, Run.

| Step | Command | Address |
|---|---|---|
| Start the app locally | `npm run build`, then `npm start`; or `node scripts/run-scenarios.mjs <playwright arguments>`, which serves `dist/` for one scenario run and stops it | client `http://localhost:3000`; local Supabase interface `http://ai-news-api:8000` (Data API `/rest/v1`, Supabase Auth `/auth/v1`); command relay `http://ai-news-commands:8090` |
| Seed synthetic data | `node scripts/backend-command.mjs seed <fixture-set> <run-marker>` | |
| Development-only sign-in | `node scripts/app-sign-in.mjs owner <storage-state-file>` (the client's own sign-in form, which opens at `/#sign-in`: a visitor's screen shows no tabs, the Feed and Bookmarks tabs are shown only with a session, priitkustala/ai-news-frontend#69; saves a Playwright storage state); a token only: `node scripts/backend-command.mjs sign-in owner` | |

The rows above are the repository folder form. A story's own instance (priitkustala/ai-news#65),
the separate clone `<folder>` = `ai-news-frontend-<key>` paired with one backend `<backend>` (a
backend instance `ai-news-backend-<key>` on its network `<backend>-local`, or the repository folder
`ai-news-backend` on `ai-news-local`), uses the same commands in its own box at `/workspaces/<folder>`;
only the start, the `.env.local` and the key's way in change (create, `.env.local`, the key and removal: `../AGENTS.md`, Build,
Test, Run, A story's own instance). The paired backend's stack is started first, with its keys.

| Step | Command | Address |
|---|---|---|
| Start the app locally (instance) | host: `AI_NEWS_NETWORK=<backend>-local sandbox` from `<folder>` (`AI_NEWS_NETWORK=ai-news-local` or unset when paired with the repository folder), after its `.env.local` is written; then box: `npm run build`, then `npm start`, or `node scripts/run-scenarios.mjs <playwright arguments>` | client `http://localhost:3000` in that box; the paired backend's `http://ai-news-api:8000` and `http://ai-news-commands:8090`, reachable only on its own network |
| Seed synthetic data (instance) | box of `<folder>`: `node scripts/backend-command.mjs seed <fixture-set> <run-marker>` (seeds the paired backend's database) | |
| Development-only sign-in (instance) | box of `<folder>`: `node scripts/app-sign-in.mjs owner <storage-state-file>` (the sign-in form at `/#sign-in`, as above); a token only: `node scripts/backend-command.mjs sign-in owner` | |
| State and stop of the instance's box | host, from `<folder>`: `AI_NEWS_NETWORK=<backend>-local docker compose -p ai-news-frontend-<key>_devcontainer -f .devcontainer/docker-compose.yml -f .devcontainer/docker-compose.override.yml ps` (state; `AI_NEWS_NETWORK=ai-news-local` when paired with the repository folder), the same with `stop` in place of `ps` (stop; the paired backend keeps running); `../AGENTS.md`, rows State of the instance's box and Stop of the instance's box | |

## Variables the scenarios read

They live in the git-ignored `.env.local` at the repository root; `e2e/playwright.config.ts`
loads that file, and a value already set in the environment wins (priitkustala/ai-news#40).
The publishable key is the exception: `PUBLISHABLE_KEY` and `E2E_PUBLISHABLE_KEY` stand in no
file. The orchestrator's secrets feed, run with `AI_NEWS_PAIR_BACKEND=<backend>`, puts them in
the box agent's environment from the paired backend's memory (priitkustala/ai-news#93), so a
second shell in the box, such as a `docker exec`, does not have them. `SUPABASE_URL` and
`PUBLISHABLE_KEY` are the two values the client build reads. An older `.env.local` that still
holds the key keeps working until priitkustala/ai-news#94. In a story's own instance
(priitkustala/ai-news#65) the three paths below read `/workspaces/<folder>/` instead of
`/workspaces/ai-news-frontend/`; the other values are the same.

| Name | Value |
|---|---|
| `E2E_BASE_URL` | `http://localhost:3000` (the built client, served by `npm start` at the repository root) |
| `E2E_BUILT_CLIENT_DIR` | `/workspaces/ai-news-frontend/dist` (the folder `npm run build` writes and `npm start` serves) |
| `E2E_APP_SIGNIN_COMMAND` | `node /workspaces/ai-news-frontend/scripts/app-sign-in.mjs {persona} {file}` (signs the seeded persona in through the client's own sign-in screen and saves the browser state as a Playwright storage-state file) |
| `E2E_BACKEND_COMMAND` | `node /workspaces/ai-news-frontend/scripts/backend-command.mjs` (relays `seed`, `ingest` and `sign-in` to the backend's development-only command relay `http://ai-news-commands:8090`; any other subcommand is refused there) |
| `E2E_DATA_URL` | `http://ai-news-api:8000/rest/v1` (the local Supabase interface's Data API, through the gateway) |
| `E2E_PUBLISHABLE_KEY` | the local publishable key, the same value as `PUBLISHABLE_KEY`, in the environment only (never the hosted project's, never committed) |
| `E2E_FIXTURE_FEED_URL` | `http://ai-news-feeds:8081/feeds/techcrunch-ai.xml` (the backend's fixture feed server; no scenario of this repository reads it, and it is on the backend's internal network only) |
| `E2E_OD08` | `undecided` (OD-08 is open; no scenario of this repository reads it) |
| `E2E_RUN_TIME_ZONE` | `UTC` (a test variable; OD-09 stays open) |
| `E2E_FRESHNESS_START` | the clock input of the freshness row 53-SMOKE-c (priitkustala/ai-news#198): an ISO 8601 UTC moment such as `2026-11-17T02:37:39Z` that stands for the run's start moment; unset, the real clock; no workflow sets it; a malformed value fails the row with an error naming it |
| `E2E_FRESHNESS_SLOT_UTC` | the shift input of the freshness row 53-SMOKE-c (priitkustala/ai-news#198): the daily schedule's UTC time `HH:MM`, set to `'20:47'` only by `.github/workflows/freshness.yml`; set, the row checks the UTC date of the start moment minus that time; unset, the date of the start moment in `E2E_RUN_TIME_ZONE`; a malformed value fails the row with an error naming it |
| `E2E_SMOKE_EMAIL` | the smoke user's e-mail (section Smoke); local value: the `second-user` entry of `scripts/personas.json`, set in the environment of the run only, never in a file |
| `E2E_SMOKE_PASSWORD` | the smoke user's password (section Smoke); local value: the `second-user` entry of `scripts/personas.json`, set in the environment of the run only, never in a file |
| `E2E_SMOKE_MAX_RUN_AGE_DAYS` | the freshness window of the smoke row 53-SMOKE-c in days; default `1` |

## Run

```
npm ci                               # once; installs the pinned test runner from package-lock.json
npx playwright install webkit        # once per machine; ask before installing
npx playwright test --grep "@story-<n>"      # scoped
npx playwright test                           # full suite
```

## Smoke

The smoke subset (priitkustala/ai-news#53) is the seven scenarios tagged `@tier-smoke`. They run
against the hosted app after every deploy of the client or of the ingestion job, from the reusable
workflow `.github/workflows/smoke.yml`, which the deploy workflows call; a caller's job that needs
it fails when a smoke row fails, and that marks the deploy failed.

- What runs: `npx playwright test --grep @tier-smoke --trace off`. The rows: the client page loads
  at iPhone size with its manifest (40f), the manifest has display standalone (AC-23a), the service
  worker registers (AC-23b), without a session nothing personal is read and a bookmark write is
  refused (53-SMOKE-b), the newest completed or partial ingestion run is within the window (53-SMOKE-c), the
  smoke user signs in and the feed shows an item (53-SMOKE-d), and a bookmark write with the smoke
  session is refused (53-SMOKE-e).
- The smoke user is a signed-in user who is not the owner: it reads the news, reads no bookmark or
  push subscription, and every write of it is refused. Locally its stand-in is the seeded persona
  `second-user`.
- The freshness row 53-SMOKE-c reads the last-updated columns of `ingestion_runs` as a visitor, with
  the publishable key and no session: ai-news-backend#47 grants those columns to visitors only. On
  the hosted project it works only while guest reading is open there. It reads the newest run that
  ended completed or partial (priitkustala/ai-news#221): a partial run, some sources failed and the
  rest stored, counts as a refresh, as in the app's last-updated line.
- Nothing is written: the rows only read, a refused bookmark insert is their only write attempt, and
  no row seeds, runs a job command or uses the development sign-in.
- The workflow's inputs: `app_url` (required, the hosted client's address) and `max_run_age_days`
  (default `1`). It runs on `workflow_call` and, with the same inputs, on `workflow_dispatch`.
- Its secrets: `SMOKE_DATA_URL`, `SMOKE_PUBLISHABLE_KEY`, `SMOKE_EMAIL` and `SMOKE_PASSWORD`. The
  owner sets them; no value stands in any file.
- No trace and no artifact: the repository is public and its workflow logs are readable by anyone,
  and a trace would record the typed password and the session token.
- No manual step: the workflow runs after the deploy without a person.
- The daily freshness run (priitkustala/ai-news-frontend#84): `.github/workflows/freshness.yml` runs
  53-SMOKE-c alone every day at 20:47 UTC with the window `0`: a day with no completed or partial
  ingestion run (no run, or only a failed one) fails it.
  Each run checks the UTC day it was scheduled for, the date of its start moment minus 20:47
  (priitkustala/ai-news#198), so a late start, even after UTC midnight, still checks that day; a hand-started
  run checks the day a scheduled run started at that moment would check.

A local smoke run sets `E2E_SMOKE_EMAIL` and `E2E_SMOKE_PASSWORD` from the `second-user` entry of
`scripts/personas.json` in the same shell command that runs Playwright, never printed:

```
E2E_SMOKE_EMAIL="$(node -p "require('../scripts/personas.json')['second-user'].email")" \
E2E_SMOKE_PASSWORD="$(node -p "require('../scripts/personas.json')['second-user'].password")" \
npx playwright test --grep @tier-smoke
```

## Release gate run

At the release gate (regression contract, Release gate) both full suites run on the laptop against
the local stack with seeded data, with traces and the html report:

| Suite | Where | Command | Report |
|---|---|---|---|
| frontend | this repository's box, `e2e/` | `npx playwright test --trace on --reporter=line,html`, with `E2E_SMOKE_EMAIL` and `E2E_SMOKE_PASSWORD` set in the same command as in section Smoke (the smoke rows are part of the full suite) | `e2e/playwright-report/` (open with `npx playwright show-report`), traces in `e2e/test-results/` |
| backend | ai-news-backend's box, `e2e/` | `npx playwright test --trace on --reporter=line,html` | `e2e/playwright-report/` of ai-news-backend, traces in its `e2e/test-results/` |

The owner opens the traces and decides. An agent's run is evidence, not the decision.

## Conventions

- One scenario per runnable observation row of the sprint 02 coverage matrix, in
  `tests/<journey>/<key>-<ac>-<suffix>-<short-name>.spec.ts` (rule and examples in
  `tests/README-testids.md`, section File names).
- Tags on every scenario: `@journey-<name>`, exactly one surface tag (`@surface-app`,
  `@surface-job` or `@surface-data`; `@surface-api` is kept for the scaffold's
  predicate), and `@story-<n>` or `@bug-<n>`. `@surface-app` runs in the `iphone`
  project; `@surface-job` and `@surface-data` run in the `api` project, without a browser.
- The variables the helpers in `support/` read (`E2E_BACKEND_COMMAND`, `E2E_DATA_URL`,
  `E2E_PUBLISHABLE_KEY`, `E2E_RUN_TIME_ZONE` and the others) are listed in
  `tests/README-testids.md`; #40 writes their values here.
- Elements are found by `data-testid` only. Waits are assertions, never fixed sleeps.
- No `.only`, `.skip` or `.fixme`. A scenario is never weakened, skipped or deleted to
  get a pass.
- CHAIN-01 (`tests/chained-journey/`, tag `@journey-chained`, owning item
  priitkustala/ai-news#80) is the one chained journey scenario: it stands outside the
  coverage matrix and runs in the full suite like every row.

## Journeys and their tags

| Journey | Tag | Covers |
|---|---|---|
| access | `@journey-access` | Every read and write of the exposed schema needs the owner's sign-in; no secret leaves its store. Rows here: AC-20e. |
| bookmark | `@journey-bookmark` | The owner bookmarks and unbookmarks items and hears the status change. Rows here: AC-15a, AC-15b, AC-15e, AC-24a, AC-24b, AC-24c. |
| bootstrap | `@journey-bootstrap` | The local environment starts with seeded synthetic data (the #40 bootstrap checks). Rows here: 40f. |
| debrief-day | `@journey-debrief-day` | The day of a Daily debrief end to end: the draft of the next date in the editor's day list, the owner's approval, and what a signed-out or signed-in reader sees on the Briefing tab before and after the publish hour (`publish_time` of the settings row, in its `time_zone`), on the seed debrief-day of ai-news-backend (priitkustala/ai-news#304); of the added scope (Decisions row 2125), a draft nobody approved shown to readers after the draft hour (`draft_time`) of its date, on the seed debrief-noon, and the owner's correction of a published edition on the editor page; of the owner corrections (Decisions rows 2281 and 2284), the three parts of every story under their headings, the text marks bold, italic, bullet list and link with every other text shown as typed, the ticker with no label and the tab name Daily Debrief; of the configuration rework (Decisions rows 2321, 2322 and 2345), a later publish hour in the settings row seen by reader and editor, and the four settings of the build binding equal to the settings row. Every seed sets the run clock (the local time in `time_zone` one hour after the publish hour), so the scenarios run at any hour; each page runs with the four values of the row it read after its seed (`support/edition-settings.ts`). Rows here: 304-DD-01, 304-DD-13, 304-DD-14, 304-DD-15, 304-DD-16, 304-DD-18, 304-DD-21, 304-AS-1, 304-AS-3, 304-OC-1-a, 304-OC-1-b, 304-OC-2-a, 304-OC-2-b, 304-OC-2-c, 304-OC-2-d, 304-OC-2-e, 304-OC-3, 304-OC-4, 304-CFG-1, 304-CFG-3. |
| edit-debrief | `@journey-edit-debrief` | The owner, signed in, opens the editor page at `/#editor` (linked from no screen), reads the day list and corrects, reorders and approves each date's Daily debrief edition, or takes it back to draft (priitkustala/ai-news#303). Rows here: 303-DD-04, 303-DD-05, 303-DD-06, 303-DD-07, 303-DD-08, 303-DD-09, 303-DD-10, 303-DD-11, 303-DD-12, 303-DD-17, 303-DD-19, 303-DD-20, 303-FB-1, 303-FB-2, 303-FB-3, 303-FB-4. |
| filter-category | `@journey-filter-category` | The owner reads the category list with counts and narrows the feed to one category. Rows here: AC-11a, AC-11b, AC-19. |
| filter-source | `@journey-filter-source` | A reader switches sources off in the Sources list of the Feed tab (priitkustala/ai-news#299, #300), and the Daily Debrief tab leaves the stories of those sources out (priitkustala/ai-news#305): the first story shown stands in the lead place at `LEAD_TITLE_SIZE` and the others at `STORY_TITLE_SIZE` of `src/parameters.ts`, and an edition with no story left shows its date, its ticker and the note `SOURCES_OFF_NOTE` of the count of sources off; the editor page and Bookmarks stay unfiltered. The #305 rows seed debrief-day and name the three sources of today's edition from the Sources list (settlement D-1). Rows here: 299-SF-01, 299-SF-02, 299-SF-03, 299-SF-06, 299-SF-07, 299-SF-08, 299-SF-B1, 300-BTN-1, 300-BTN-2, 300-SF-04, 300-SF-05, 305-DD-22, 305-DD-23, 305-DD-24, 305-DD-25. |
| install | `@journey-install` | The client is installed and launched as a Home Screen web app. Rows here: AC-23a, AC-23b, 71-AC-1, 71-AC-2. |
| offline | `@journey-offline` | The owner reads cached items and bookmarks with no network. Rows here: AC-16a, AC-16b, AC-16c. |
| open-article | `@journey-open-article` | The owner opens one item in the article view and reaches the original. Rows here: AC-12, AC-10d, AC-10e, AC-10f, AC-10g. |
| push | `@journey-push` | The owner subscribes to the daily push notification or refuses it (conditional on OD-08). Rows here: AC-14a, AC-14b. |
| read-briefing | `@journey-read-briefing` | A reader opens the Daily Debrief tab and reads the newest published Radarnik edition and its states (not out yet, error, offline). Rows here: 214-AC-1-a, 214-AC-1-b, 214-AC-2, 214-AC-3, 214-AC-4-a, 214-AC-4-b, 214-AC-5, 214-AC-6, 214-AC-7. |
| read-feed | `@journey-read-feed` | The owner opens and reads the headline feed and its states (last-updated, Stale, Error). Rows here: AC-03a, AC-03b, AC-09, AC-09b, AC-09c, AC-10a, AC-10b, AC-10c, AC-17, AC-18a, AC-18b, AC-21b, AC-26a, AC-26b, AC-26d, AC-26e, AC-26f, AC-27b, AC-28a, AC-28b, 77-AC-1. |

## Named manual checks (owner, on the real iPhone, release gate)

What only the real iPhone can show is checked by the owner by hand at the release gate, on the Firebase Hosting address of OD-22; these are never reported as agent passes (LOCKED specification, section Local test environment, Named manual steps). Rows marked with a coverage row are the manual rows of the sprint 02 coverage matrix (kind manual, project none); the others are the rest of the release list.

| Check | What the owner does and sees | Criterion | Coverage row |
|---|---|---|---|
| M1 | Records the iOS version of the iPhone | AC-23 (B-23) | AC-23 M1 (S-18) |
| M2 | Safari, Share, Add to Home Screen, Open as Web App on, Add | AC-23 (B-23) | AC-23 M2 (S-18) |
| M3 | Launching from the icon opens it as a web app, not a Safari tab | AC-23 (B-23) | AC-23 M3 (S-18) |
| M4 | The feed with images and categories | B-09, B-10, B-11 (AC-09, AC-10, AC-11) | release list only |
| M5 | Bookmarks after quit and relaunch | B-15 (AC-15) | release list only |
| M6 | Airplane Mode after reading online, relaunch from the icon: the Offline banner, cached headlines, summaries as shown and bookmarks readable, as AC-16 | AC-16 (B-16) | AC-16 M6 (S-19) |
| M7a | Push, if OD-08 chooses it: from the Home Screen icon, after subscribing, one test notification arrives and a rerun on the same date sends none | AC-14 (B-14), CONDITIONAL on OD-08 | AC-14 M7a (S-15) |
| M8 | With VoiceOver on, the feed, a category, an article and the bookmark control are announced and the bookmark change is spoken | AC-24 (B-24) | AC-24 M8 (S-16) |
| M9 | Bookmarks and offline items after several days unused | B-15, B-16; R-02 | release list only |

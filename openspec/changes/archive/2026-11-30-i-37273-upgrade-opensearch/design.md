# Design

## Context

See [proposal.md](proposal.md) for motivation. The branch already contains the OpenSearch migration and the production 3.9.0 documentation. `src/lib/opensearch.js` constructs one shared client; URL mapping uses `msearch`, internal readers use `search`, and Storyblok uses document, bulk and index-lifecycle APIs. Existing calls use typeless request bodies, snake_case parameters and `response.body`. `/api/catalog` instead proxies HTTP through `request()` and is not a client call site.

The manifest currently declares `^2.4.0` and the lockfile resolves 2.4.0. The build uses TypeScript 3.7, `prestart` invokes the build, and CI uses Node 14. The separate #37272 reader corrections are not in this branch. This repository has no submodules; no Magento, storefront UI or shared environment repository needs modification.

## Goals / Non-Goals

**Goals:** Make the smallest dependency/configuration change that preserves runtime behavior and can be built and checked on Node 14.21.3.

**Non-Goals:** Application code, request-shape or endpoint changes; #37272 fixes or branch integration; new lint rules, compatibility adapters or test infrastructure; TypeScript, Jest, ts-jest, Node or engine upgrades; production operations. No dedicated GraphQL check is added because the storefront does not use GraphQL; its code remains untouched.

## Decisions

### 1. Consume 3.10.0 directly with a patch-only range

Use `~3.10.0` in `package.json` and Yarn Classic 1.22.x on Node 14.21.3 to resolve 3.10.0. Keep lockfile edits limited to replacing the client entry, adding `json11` and removing the now-unused `hpagent` entry. Preserve unrelated resolutions and verify installation with `yarn install --frozen-lockfile`.

This reuses the maintained client as designed (cost rung 2), without custom code. `^3.10.0` is rejected because it allows later minors whose Node 14 compatibility would need separate verification. An intermediate 2.14.0 upgrade adds a release without satisfying the 3.x outcome. Versions 3.7.0 and 3.8.0 must never be selected; those versions were malicious packages, not legitimate upstream releases (GHSA-27f5-xjrr-q9ff).

### 2. Configure the existing compiler instead of upgrading it

Add only `"skipLibCheck": true` to `tsconfig.json`; preserve every other option and formatting apart from the required separating comma. TypeScript 3.7 otherwise reports `TS2456` in the client's circular declaration types. There are no application-owned `.d.ts` files under `src/`, so application source checking remains enabled while third-party declaration checking is skipped.

This is a configuration change (cost rung 1). Upgrading TypeScript would expand into the Jest 24/ts-jest 24 toolchain and is excluded. Building on top of an existing `dist/` is not acceptance: incremental up-to-date detection can miss a dependency declaration change.

### 3. Keep the existing client boundary and document its parameter contract

Modify only the existing "Single typeless client and alias resolver" requirement in the `search-engine-access` delta, retaining all existing clauses and scenarios. Name the 3.10.x line and require snake_case query parameters such as `filter_path` and `ignore_unavailable`. Client 3.x forwards camelCase query parameters unchanged and the engine rejects them; current callers already use the correct names.

No wrapper, conversion, retry, runtime guard or lint rule is needed. The producer of future calls must use the supported client contract. Existing HTTP proxy behavior is unchanged. If any check requires an application-code change, stop and report it rather than extending this upgrade.

### 4. Keep the current-state documentation accurate

Two sentences describe the client the API uses today and would be wrong after this change: the last sentence of `README.md` line 23 ("The API keeps JavaScript client 2.4.0 against it.") and the clause "the API retains JavaScript client 2.4.0" in `doc/1. Data schema and migrations.md` line 16. Change each to name JavaScript client 3.10.x, as #37169 kept the same paragraphs current for the engine. Leave the earlier #37156 development/test matrix on `README.md` line 23, which lists client 2.4.0, unchanged: it records what #37156 tested, not the current state. No other documentation is edited.

### 5. Validate compatibility without expanding the change

- On Node 14.21.3, remove generated `dist/` and run `yarn build`, `yarn test` (eslint, without autofix) and `yarn test:unit`. Report each result explicitly; CI does not run unit tests. Do not use `yarn lint` for local validation because it applies `--fix`.
- Before staging, use the local OpenSearch 3.9.0 environment and current branch code to rebuild the stories index with `yarn storyblok:sync:stories`, resolve one known URL through `/api/url/map`, and return one known rewrite through `/api/ext/url-rewrite/redirect?requestPath=...`. The stories-only target performs a full stories rebuild without the unrelated datasource writes or unsupported promotion datasource. Use local test data, not production configuration.
- Repeat those local checks if #37272 later reaches this branch through a separately authorized integration, so acceptance covers the code that will ship. Do not merge it as part of this change or rerun the unavailable historical trial smoke script.
- Before replacing dependencies, measure client 2.4.0 startup on Node 14.21.3 in five fresh `node --expose-gc` processes. In each process, collect garbage, start a monotonic timer immediately before `require('@opensearch-project/opensearch')`, construct and retain one `Client` with the same `node`, optional `auth` and `requestTimeout` options as the local application, then stop the timer immediately after construction. Collect garbage again and read `process.memoryUsage().heapUsed` while retaining the client. Make no engine request and do not start the application, pm2, nodemon or ts-node; this isolates client loading/construction from unrelated application startup costs. Use the median duration and median post-construction heap across the five processes. Record the method, runtime and resolved client version without logging connection options or secrets; keep any measurement script outside tracked source and reuse it unchanged.
- After installing 3.10.0, repeat that exact measurement in the same environment with identical Node version, options and process conditions. Report both medians and their differences (milliseconds and heap in MB, using 1 MB = 1,000,000 bytes). An increase above approximately 150 ms or 10 MB requires review before handover; these are escalation thresholds, not a reason to add tuning or fallback code. This defines a client-only comparison, not a whole-application startup benchmark or a claim of reproducing the historical trial's unavailable method.
- Staging remains a separate release gate: catalog/category/search, product/category/CMS URL resolution, stock and tax display, full stories sync and publish/unpublish webhooks must behave as before. Do not claim those checks from mocked unit tests or the three local checks.

## Risks / Trade-offs

- Node 14 is no longer an upstream CI target even though 3.10.0 declares Node >=14 → retain the patch-only range and verify on the exact production runtime; a future minor bump is a separate decision.
- Third-party declaration errors become unchecked → accept this limited compiler trade-off instead of upgrading the toolchain; continue building application sources and running existing tests.
- Unit tests mock the client and do not establish engine compatibility → keep the real local stories, URL-map and rewrite checks and the separate staging gate.
- Existing reader defects and unsupported Storyblok promo datasources remain → preserve their behavior and scope; report failures without folding fixes into this dependency upgrade.
- The client may increase startup costs → measure both versions under matching conditions and escalate the stated increase rather than introducing speculative optimizations.

## Migration Plan

Capture the 2.4.0 startup baseline before replacing dependencies, update the manifest/lock, compiler option and the two current-state documentation sentences, then validate the clean build, existing tests, startup comparison and local integration paths. No engine, index-schema, data-format or consumer migration is required. Leave the OpenSpec change unarchived until merge; synchronize it into the canonical capability at archive time. Later staging and production deployment require their normal authorization. A separately authorized rollback restores the previous client/lock, compiler configuration and documentation sentences together; it needs no data conversion or engine downgrade.

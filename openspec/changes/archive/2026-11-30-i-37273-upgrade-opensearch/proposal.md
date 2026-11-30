# Proposal

## Why

The API still uses OpenSearch JS client 2.4.0 although its engine already runs OpenSearch 3.9.0. Upgrade the client separately from the engine and unrelated reader fixes to keep compatibility problems attributable while retaining the current Node 14 toolchain.

## What Changes

- Declare `@opensearch-project/opensearch` as `~3.10.0` and lock 3.10.0 with only its dependency-graph changes.
- Enable `skipLibCheck` so TypeScript 3.7 can compile against the client's declarations without a toolchain upgrade.
- Update the shared-client contract to require the 3.10.x line and snake_case query parameters.
- Update the two current-state documentation sentences that say the API keeps JavaScript client 2.4.0 so they name the 3.10.x client.
- Preserve application code, request/response shapes and existing search, URL, stock, tax, Budsies and Storyblok behavior.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `search-engine-access`: Update the shared-client version contract and document the snake_case query-parameter requirement for 3.x.

## Impact

Only `package.json`, the relevant `yarn.lock` entries, one `tsconfig.json` option, one sentence each in `README.md` and `doc/1. Data schema and migrations.md`, and this OpenSpec change are intended to change. The existing shared client in `src/lib/opensearch.js` and all callers remain unchanged; no consumer repository, submodule, server image, API contract or UI change is required. Validation uses Node 14.21.3 and the local OpenSearch 3.9.0 stack; staging acceptance remains a separate release step.

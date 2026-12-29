# Tasks

## 1. Capture the existing client baseline

- [x] 1.1 Before replacing dependencies, verify Node 14.21.3 and installed client 2.4.0, then measure client require/construction time and post-GC heap using the five-fresh-process method in design.md Decision 5; record both medians and the method, and retain the measurement script outside tracked source for an identical 3.10.0 comparison without logging secrets.

## 2. Upgrade the dependency and compiler configuration

- [x] 2.1 On Node 14.21.3 with Yarn 1.22.x, change the client declaration to `~3.10.0` and update only its lockfile graph; verify `yarn.lock` resolves 3.10.0 and the diff is limited to the client, added `json11` and removed `hpagent` entries, then run `yarn install --frozen-lockfile` successfully.
- [x] 2.2 Add `"skipLibCheck": true` to `tsconfig.json`; verify the diff contains only this option and its necessary separating comma, with all other compiler settings unchanged.
- [x] 2.3 Per design.md Decision 4, change the last sentence of `README.md` line 23 and the "the API retains JavaScript client 2.4.0" clause of `doc/1. Data schema and migrations.md` line 16 to name JavaScript client 3.10.x; leave the #37156 development/test matrix earlier on `README.md` line 23 listing client 2.4.0 unchanged, and edit nothing else in either file.

## 3. Check the bounded implementation

- [x] 3.1 Remove generated `dist/` and run `yarn build` on Node 14.21.3; verify a fresh compiled output and copied GraphQL/schema assets are produced without declaration errors, rather than accepting an incremental no-op build.
- [x] 3.2 Run `yarn test` and `yarn test:unit` on Node 14.21.3 and report both results explicitly; do not use autofix or change application code to resolve a failure.
- [x] 3.3 Verify installed client 3.10.0 and repeat the baseline measurement with the unchanged script and identical conditions from task 1.1; report both versions' median startup times and post-GC heaps plus their differences, and escalate any increase above approximately 150 ms or 10 MB before handover.
- [x] 3.4 On the local OpenSearch 3.9.0 environment running the current branch and upgraded client, run `yarn storyblok:sync:stories` and verify the full stories-index rebuild succeeds and the rebuilt index contains the expected published test stories; report the result without running the datasource sync.
- [x] 3.5 In that local environment, send one `/api/url/map` request for a known test URL and verify it resolves to the expected entity; report the result without adding a dedicated GraphQL check.
- [x] 3.6 In that local environment, request `/api/ext/url-rewrite/redirect?requestPath=...` for a known test rewrite and verify the expected rewrite is returned; report the result. Repeat tasks 3.4–3.6 if #37272 later reaches this branch through separately authorized integration; do not merge it as part of this change.
- [x] 3.7 Inspect the final diff and verify only `package.json`, `yarn.lock`, `tsconfig.json`, `README.md`, `doc/1. Data schema and migrations.md` and this OpenSpec change are affected, each documentation file differs only in the sentence from task 2.3, no call sites or request shapes changed, and the canonical capability remains untouched until archive; run `openspec validate i-37273-upgrade-opensearch --strict` successfully. If any required check needs an application-code change, stop and report it instead of widening scope.

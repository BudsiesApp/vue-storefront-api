# Tasks

## 1. Refresh pages on withdrawal

- [x] 1.1 Use fresh delivery clients for related reads with the existing client settings. Check that a relation resolved in one client stays unresolved when a later delivery response omits it.
- [x] 1.2 Route `unpublished` and `deleted` through the existing related page refresh. Add focused `handleHook` tests for both actions with two published pages. Verify the block is removed, both pages are reindexed with surrounding content intact and no full sync runs.
- [x] 1.3 Refresh the stories index before cache invalidation. Verify withdrawal invalidates the shared Storyblok tag after the refresh.

## 2. Restore the same block on republication

- [x] 2.1 Pass the published story's UUID to the related lookup and match either a resolved ID or an unresolved reference UUID. Check that the lookup finds both forms using serialized page content.
- [x] 2.2 Extend the webhook tests through republication using the pages left by unpublication. Verify each page contains the revised message once, the old message is absent and the affected page tags are invalidated. Run the extension's unit tests and lint the changed files.

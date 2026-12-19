# Tasks

## 1. Refresh pages on withdrawal

- [ ] 1.1 Create a delivery client per individual webhook using the existing client settings. Check that a relation resolved in one webhook stays unresolved when the next delivery response omits it.
- [ ] 1.2 Route `unpublished` and `deleted` through the existing related page refresh. Add focused `handleHook` tests for both actions with two published pages. Verify the block is removed, both pages are reindexed with surrounding content intact and no full sync runs.
- [ ] 1.3 Refresh the stories index after related writes and before the combined cache invalidation. In the withdrawal tests, verify that both page tags and the original story tag are invalidated after the refresh.

## 2. Restore the same block on republication

- [ ] 2.1 Pass the published story's UUID to the related lookup and match either a resolved ID or an unresolved reference UUID. Check that the lookup finds both forms using serialized page content.
- [ ] 2.2 Extend the webhook tests through republication using the pages left by unpublication. Verify each page contains the revised message once, the old message is absent and both cache tags are invalidated again. Run the extension's unit tests and lint the changed files.

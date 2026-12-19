# Design

## Context

`handleHook` in `vsf-storyblok-extension/sync.js` updates the changed story, refreshes related stories and invalidates cache tags for both sets of slugs. The related step currently skips `unpublished` and `deleted`. Its OpenSearch lookup finds a resolved block's numeric `id` in serialized page content. When Storyblok omits an unpublished relation, `storyblok-js-client` leaves the block's UUID string in `block_reference.reference`. That string has no numeric ID.

## Goals / Non-Goals

Keep the published page in Storyblok authoritative for layout, other blocks and the position of each reference. Preserve direct story updates, folder and branch handling, and full synchronization. A replacement block has a different identity; reconnecting deleted references is outside this change.

## Decisions

1. **Reuse the related story refresh for all three actions.** After processing the changed story, look up related pages in the stories index. Deleting the block's own document leaves the copies inside those pages searchable. Fetch their published versions in the existing slug batches with the webhook's cache version (`cv`), link and relation settings. Use `indexStory` to replace each copy. This avoids traversing and editing nested page content or fetching a deleted block. The storefront renders children only for a reference with content.

2. **Resolve relations within one webhook.** Version 4.5.8 of `storyblok-js-client` retains previously resolved stories by UUID on the client instance, even with response caching disabled. An omitted relation can therefore resolve to the old offer. Extract the existing delivery client construction from `storyblok.js` and use a fresh instance for the individual webhook's delivery reads, shared across its batches. Leave the management client and full sync path alone. This uses the public constructor and avoids mutating shared client internals.

3. **Find both forms of the reference on publish.** Pass the UUID from the published story already fetched by the direct step to the related lookup. Extend the existing `content` phrase query to match either `"id": <id>` or `"reference": "<uuid>"` on publish. A single query returns each page once. Keep the ID lookup for withdrawals. This preserves existing resolved references and restores unresolved ones without new index fields, a backfill or a second source of relationships.

4. **Make writes searchable before invalidation.** Refresh the stories index once before invalidating caches, including on a replay that finds no remaining pages. Publication invalidates the combined `storyblok_<full_slug>` tags. Withdrawal invalidates the existing `storyblok` tag shared by all Storyblok pages: a replay cannot otherwise recover the slugs already changed before a failed delivery batch or cache invalidation. Non-2xx cache responses fail the webhook so a retry can recover.

5. **Prevent stale concurrent writes.** Related page lookups retain OpenSearch sequence numbers and primary terms. Each replacement is conditional on the version found; on conflict, read the current version and fetch the published page again using a fresh delivery client before retrying. This prevents a slower webhook from replacing a newer page with an older delivery response.

## Risks / Trade-offs

- Freshness starts with the next request to the storefront server for each affected page after webhook processing. Internal navigation in an open tab can reuse a page from the storefront's Vuex store without contacting the server. That tab can still show a withdrawn offer or omit a restored one. Refreshing this client-side state is outside the API change.
- A widely shared block adds delivery requests and one index refresh on withdrawal. Withdrawal also invalidates cached Storyblok pages beyond the affected pages, so they will be rebuilt on demand. Reusing the existing batches of ten bounds each request. The related lookup retains its existing 1,000-hit limit; a block referenced beyond that limit would require pagination.
- The refresh relies on Storyblok returning current published pages for the requested slugs. Keep the existing cache version and webhook error handling. A full synchronization remains a separate operation.

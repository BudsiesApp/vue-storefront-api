# Proposal

## Why

VSF API stores a copy of each resolved Storyblok block inside every page that references it. Unpublishing or deleting the block removes its own document but leaves the offer visible on those pages, including cached storefront responses.

## What Changes

- Refresh every affected published page when a shared block is unpublished or deleted. Keep the page and its surrounding content available.
- Find those pages again when the same block is republished and show its revised content once per reference.
- Invalidate the affected storefront cache entries when the updated page copies are searchable. The next request to the storefront server for each page then reflects the block change. Editors only need to change the block.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `search-engine-access`: Extend the Storyblok webhook requirements to cover indexed page copies and their storefront cache entries across withdrawal and republication.

## Impact

The change is confined to `src/api/extensions/vsf-storyblok-extension` in VSF API. It uses the existing Storyblok delivery API, OpenSearch stories index and storefront cache tags. It leaves content held in open tabs unchanged. No storefront changes, new dependencies, index migration or full synchronization are required.

# Design

## Context

`src/api/extensions/budsies/index.js` builds a new `URLSearchParams` from four named fields per request. A fifth field sent by the storefront is currently discarded.

## Goals / Non-Goals

Let the Petsies constructor request combined shipping while keeping ordinary requests identical. Keep SKU selection in the storefront and catalog lookup and rating in Magento.

## Decisions

Append `upgradeSku` to the handler's existing field list. The existing conditional append encodes supplied values and omits absent fields. Reuse `multiStoreConfig`, the single REST GET and both `apiStatus` paths. Forwarding the whole query would also send unrelated storefront parameters.

## Risks / Trade-offs

An older proxy silently drops the optional SKU. Release the Magento contract first, then this handler, then the storefront. Verify through the proxy using the same store and destination with and without the upgrade.

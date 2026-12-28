# Proposal

## Why

The shipping estimate route drops query parameters outside its four-field list. Without forwarding the Weighted Plush SKU, the Petsies gift card calculator receives shipping for the lighter plush alone.

## What Changes

- Forward the optional `upgradeSku` alongside the existing four estimate parameters to the selected Magento store.
- Preserve existing calls, results and error handling.

## Capabilities

### New Capabilities

- `cartless-shipping-and-tax-rates`: Pass storefront estimate requests and responses through to Magento, including an optional physical upgrade.

### Modified Capabilities

None.

## Impact

Only the existing Budsies extension GET handler needs to change. Magento owns shipping and tax estimates; the Petsies storefront owns upgrade selection.

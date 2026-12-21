# Proposal

## Why

Magento can list a recipient's gifts and redeem one gift for a voucher-paid order. Budsies Character Creator needs both operations through the same API as passwordless sign-in and order history.

## What Changes

- Expose customer gift listing and redemption in the Budsies extension. Forward one request to Magento and preserve the result or rejection.

## Capabilities

### New Capabilities

- `gift-entitlement-api`: customer-authenticated gift routes, response contracts and access to the resulting order.

### Modified Capabilities

None.

## Impact

Changes the Budsies Express extension and its tests for `budsies-character-creator` change `i-37488-connect-creator-to-magento-api`. Magento owns authorization, validation, payment and duplicate prevention. Reuse the existing catalog, account and order APIs; the API receives file references, never image uploads.

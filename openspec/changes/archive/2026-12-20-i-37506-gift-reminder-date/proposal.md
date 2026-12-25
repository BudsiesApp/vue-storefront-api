# Proposal

## Why

The Budsies gift form still reaches a Magento 1 promotions endpoint through the storefront API. The adapter can return HTTP 200 with a false result even though Magento has no reminder for the selected date.

## What Changes

- Send the guest's email and calendar date to the Budsies Magento 2 reminder service through the existing storefront route.
- Return an explicit success result only when scheduling succeeds. Report failures through the existing error response format.
- Preserve other stores' routing.

## Capabilities

### New Capabilities

- `budsies-gift-reminder-api`: The storefront request and response contract for scheduling a Budsies gift reminder.

### Modified Capabilities

None.

## Impact

The Budsies extension handles `POST /api/ext/budsies/plushie-reminders`. It depends on Magento's corrected handling of repeat submissions and supplies the success signal consumed by the storefront UI. No new dependency or client request field is needed.

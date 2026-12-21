# Spec Delta

## Purpose

Expose Magento's customer gift list and redemption to Budsies clients without duplicating checkout rules.

## ADDED Requirements

### Requirement: Customer context for gift requests
The Budsies extension SHALL read the customer token for gift listing and redemption the way its other customer routes do, through the configured token transport.

### Requirement: List customer gifts
`GET /api/ext/budsies/customers/me/gift-entitlements` SHALL call Magento `GET /V1/customers/me/gift-entitlements` as the requesting customer and return the unfiltered result in the API's `code` and `result` envelope.

#### Scenario: Several gifts
- **WHEN** Magento returns invited and redeemed gifts
- **THEN** HTTP 200 returns the full list in `result` with child and order links intact

#### Scenario: Authentication failure
- **WHEN** Magento rejects a list or redemption request with 401
- **THEN** the API returns HTTP 401, code 401 and Magento's error in `result` rather than an empty list or a generic success

### Requirement: Forward redemption once
`POST /api/ext/budsies/customers/me/gift-entitlements/:entitlementId/redeem` SHALL forward the same ID, customer context and JSON body once to Magento `POST /V1/customers/me/gift-entitlements/:entitlementId/redeem`. Both gift routes SHALL preserve Magento's HTTP status and error message in the standard API envelope.

#### Scenario: Complete gift
- **WHEN** a customer submits two toys with nested customization values and one `shippingAddress`
- **THEN** Magento receives both toys and the address unchanged in one call and HTTP 200 returns its order summary in `result`

#### Scenario: Unsupported destination
- **WHEN** Magento rejects the address with HTTP 400
- **THEN** the API returns HTTP 400 with code 400 and the destination message as `result.errorMessage` without replaying redemption

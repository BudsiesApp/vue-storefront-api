# cartless-shipping-and-tax-rates Specification

## Purpose

Pass the storefront's shipping and tax estimate to the selected Magento store without requiring a cart.

## Requirements

### Requirement: Forward the optional per-unit upgrade

`GET /api/ext/budsies/shipping-and-tax-rates` SHALL forward `sku`, `countryId`, `minQty`, `maxQty` and, when supplied, `upgradeSku` to the selected store's `GET /V1/budsies/shipping-and-tax-rates`. The API SHALL preserve the existing result and error envelope without calculating prices, validating catalog eligibility or caching estimates.

#### Scenario: Weighted Plush selected
- **WHEN** the Petsies storefront requests `sku=simpleForeversDog_medium&countryId=US&minQty=1&maxQty=5&upgradeSku=weighted_plushies`
- **THEN** one Magento request includes all five parameters and the response conveys all quantity methods, country rates and regional rates unchanged

#### Scenario: Ordinary request after a weighted request
- **WHEN** a caller omits `upgradeSku` for the same product and country
- **THEN** only the original four estimate parameters are sent, with no inherited upgrade, empty placeholder or unrelated query parameters

#### Scenario: Upgrade rejected by Magento
- **WHEN** Magento returns a validation error for `upgradeSku`
- **THEN** the caller receives the existing error response with the Magento error code, without retrying as a base-only estimate

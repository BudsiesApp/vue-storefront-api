# Tasks

## 1. Forward combined estimates

- [x] 1.1 Include `upgradeSku` in the existing shipping and tax route's forwarded query fields. Keep the four-parameter request when omitted. Lint the changed handler.
- [x] 1.2 Compare the local Petsies proxy with Magento for the same Forevers SKU, US and quantities 1–5, first with `upgradeSku=weighted_plushies`, then without. Check method prices and tax fields match each corresponding response. Verify an unknown upgrade passes through as an error without a base-only retry.

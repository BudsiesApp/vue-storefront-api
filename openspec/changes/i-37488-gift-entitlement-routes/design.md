# Design

## Context

The Budsies extension already handles passwordless sign-in and single-order lookup. Magento's `GiftVoucher/etc/webapi.xml` exposes two customer-scoped resources. The Creator needs those resources and the existing order lookup.

## Goals / Non-Goals

**Goals:** Forward customer-scoped requests and make authentication, country rejection and successful redemption distinguishable to the client, the way the extension's other customer routes do.

**Non-Goals:** New storage, uploads, catalog changes, payment logic, order retries, a global authentication change or changes to Magento.

## Decisions

- Add two handlers beside `/customers/me/orders/:id` in `src/api/extensions/budsies/index.js`. Reuse `Magento2Client`, `multiStoreConfig` and `addMethods` rather than a separate HTTP client. Pass `/customers/me/gift-entitlements` to `restClient.get` and `/customers/me/gift-entitlements/<id>/redeem` to `restClient.post` with `req.body` and the customer token. Keep the ID a single numeric path segment. The client supplies `/V1`; Magento supplies the signed-in customer ID. Do not cache customer results or replay a POST.
- Read the customer token with `getToken(req)`, as the extension's other customer routes do (the `token` query parameter while `users.tokenInHeader` is false). The existing single-order GET is unchanged. Let Magento's customer-scoped routes decide authentication and forward their 401 responses.
- Wrap successful data with `apiStatus(res, result, 200)` and failures with `apiStatus(res, err, err.code)`, as the other routes do. The installed REST client rejects with `{code, errorMessage, …}`, so a rejection arrives as HTTP `code` with that object as `result`; clients read `result.errorMessage`.

## Risks / Trade-offs

- The destination error is text only → preserve Magento's message; interpretation belongs to the consuming app.
- Magento can finish after an upstream timeout → the client checks the list; Magento's transaction and lock own duplicate prevention.

## Migration Plan

The routes depend on Magento's gift API. Make them available before the connected Creator. Existing storefront clients need no migration; revert the consuming change first if withdrawing these routes. There is no new persistent API state.

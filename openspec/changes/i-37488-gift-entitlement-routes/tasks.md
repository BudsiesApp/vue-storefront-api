# Tasks

## 1. Customer gift routes

- [x] 1.1 Add list and redeem handlers in `src/api/extensions/budsies/index.js` using the existing multi-store Magento client, `getToken` and `apiStatus`. Verify in `src/api/extensions/budsies/test/unit/gift-entitlements.spec.js` that each request uses the customer token and correct path, preserves the list, nested toys, address and order summary, and performs only one upstream call.
- [x] 1.2 Cover Magento 401 and country rejection in `src/api/extensions/budsies/test/unit/gift-entitlements.spec.js`. Verify HTTP status and `code` agree and `result.errorMessage` preserves Magento's message.

## 2. Checks

- [x] 2.1 Run `yarn test:unit --runInBand gift-entitlements`, lint the changed JS and TS files without auto-fix and run `yarn build` using `package.json`; verify the route tests and compilation pass.

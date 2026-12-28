# Design

## Context

`src/api/extensions/budsies/index.js` uses the Magento 1 client and `getResponse()` for `/plushie-reminders`. That helper expects a `{code, result}` wrapper. Magento 2's `PlushieRemindersCreatorInterface::create` returns `void`, serialized as `[]` by Magento's `ServiceOutputProcessor`.

## Goals / Non-Goals

Keep the storefront URL and payload stable. Translate the Magento 2 response once in this route. Leave other stores and the shared response helpers alone.

## Decisions

1. **Use the configured store.** The API runs per store. Use its existing `DEFAULT_STORE_ID` (`1` for Budsies) to select the new handling, keeping the existing handler for other stores. `config/local.json.template` already builds `magento2.api.url` with `/rest/${DEFAULT_STORE_CODE}`. Use that store-scoped configuration with `Magento2Client` as in neighboring routes. No store selection from the submitted form is needed.
2. **Post the two form fields.** Pass `customerEmail` and `remindDate` directly to `restClient.post('/plushie_reminders', …)`. The client supplies `/V1`. The route accepts guests and Magento supplies customer identity. Drop the Magento 1 token query and response unwrapping from the Budsies path. Parsing a JavaScript date here could shift the calendar day.
3. **Translate successful completion.** The Magento 2 client resolves the parsed response body on a successful HTTP request and rejects transport and HTTP errors. Map its empty array acknowledgement to `apiStatus(res, true, 200)`. An unexpected response such as `false` is an upstream error (502). Propagate failure through `apiStatus` with an error code, using 500 for an unclassified failure. Its default code is 200, so passing an undefined error code could confirm a failed request in older clients.

## Risks / Trade-offs

Only Magento can establish that the exact date is pending. The wire format cannot distinguish the old silent skip from a successful save. Ordered rollout avoids adding a new public response type or a separate read of a guest's reminder.

## Migration Plan

Release the Magento scheduling fix before this adapter. The UI can consume the new boolean result without a request change. If reverting Magento, roll back this adapter first.

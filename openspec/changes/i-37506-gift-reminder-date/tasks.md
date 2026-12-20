# Tasks

## 1. Route Budsies requests to Magento 2

- [ ] 1.1 Update the `/plushie-reminders` handler in `src/api/extensions/budsies/index.js` for the configured Budsies store. Add a focused route test under `src/api/extensions/budsies/test/unit` proving the guest request posts the original email and date to `/plushie_reminders` in that store and another store retains its existing handling.

## 2. Report the scheduling result

- [ ] 2.1 Translate Magento's successful empty array response to code 200 and boolean `true`. Check the HTTP status and JSON envelope in the route test.
- [ ] 2.2 Return a non-success status and matching error code on unexpected responses and rejected requests. Run the focused Jest suite covering an upstream `false`, Magento rejection and connection failure, and lint the changed files.

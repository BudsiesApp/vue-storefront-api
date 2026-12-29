# budsies-gift-reminder-api Specification

## Purpose

The storefront API connects the Budsies gift form to Magento's scheduling service and reports whether the requested reminder was scheduled.

## Requirements

### Requirement: Forward the guest's selected calendar date

For Budsies, `POST /api/ext/budsies/plushie-reminders` SHALL submit the guest's `customerEmail` and `remindDate` unchanged to the Budsies store's Magento 2 `POST /V1/plushie_reminders` without requiring a customer login. Other stores SHALL retain their existing handling.

#### Scenario: Guest submits a date without a time zone
- **WHEN** the Budsies form posts an email and `remindDate` of `2031-06-15` without a customer token
- **THEN** Magento 2 receives the same email and `2031-06-15` in the Budsies store context

#### Scenario: Another store submits a request
- **WHEN** the same storefront route receives a request on another store's API
- **THEN** the request follows that store's existing path and does not schedule a Budsies reminder

### Requirement: Report scheduling success explicitly

The Budsies route SHALL return HTTP 200 with `{"code":200,"result":true}` only for successful scheduling. If Magento fails or does not confirm scheduling, the route SHALL return a non-success HTTP status and matching error code.

#### Scenario: Magento confirms the pending date
- **WHEN** Magento successfully schedules the submitted reminder or accepts an already pending identical date
- **THEN** the storefront API returns code 200 and boolean `true`

#### Scenario: Magento cannot schedule the requested date
- **WHEN** Magento rejects the request or the connection fails
- **THEN** the storefront API reports an error without a successful result

#### Scenario: Unexpected success response
- **WHEN** an upstream HTTP 200 contains `false` instead of Magento's scheduling acknowledgement
- **THEN** the storefront API reports an error without confirming the reminder

# Spec Delta

## ADDED Requirements

### Requirement: Withdraw a shared Storyblok block from published pages
On an individual block's `unpublished` or `deleted` webhook, VSF API SHALL remove the withdrawn content from every referencing published page's indexed copy and invalidate each page's storefront cache. After processing, the next request to the storefront server for each page MUST return the page with its surrounding content intact and the withdrawn content absent. This SHALL require no page republication, full synchronization or manual cache clearing.

#### Scenario: Unpublish an offer shared by two pages
- **GIVEN** the storefront server has cached two published pages showing the same offer between other sections
- **WHEN** VSF API finishes processing the offer block's `unpublished` webhook
- **THEN** neither indexed page contains the offer text and both pages' cache entries have been invalidated
- **AND** the next request to the storefront server for each page returns the surrounding sections in order without the offer

#### Scenario: Delete a published offer directly
- **GIVEN** two published pages contain a shared offer and their storefront responses are cached
- **WHEN** VSF API finishes processing the offer block's `deleted` webhook
- **THEN** both pages remain indexed without the offer text and both pages' cache entries have been invalidated
- **AND** the next request to the storefront server for each page returns its other content without the offer

### Requirement: Restore a republished Storyblok block on referencing pages
When the same unpublished block is published again, VSF API SHALL refresh all referencing published pages and invalidate their storefront caches from the block's `published` webhook alone. After processing, the next request to the storefront server for each page MUST return the revised content once per existing reference.

#### Scenario: Republish with revised text after withdrawal
- **GIVEN** two pages each referenced the block once and the storefront server has cached both pages without the offer since its unpublication
- **WHEN** an editor republishes only that block with revised text and VSF API finishes processing the webhook
- **THEN** each indexed page contains the revised text once and omits the original text
- **AND** the next request to the storefront server for each page returns the revised text once with the surrounding content intact and the original text absent

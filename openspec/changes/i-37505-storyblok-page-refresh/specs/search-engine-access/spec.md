# Spec Delta

## ADDED Requirements

### Requirement: Withdraw a shared Storyblok block from published pages
When VSF API processes an individual block's `unpublished` or `deleted` webhook, it SHALL remove the withdrawn content from every referencing published page's indexed copy and invalidate each affected page's storefront cache. Each page MUST remain available with its surrounding content intact. The webhook alone SHALL suffice without page republication, full synchronization or manual cache clearing.

#### Scenario: Unpublish an offer shared by two pages
- **GIVEN** two published pages show the same offer between other sections and shoppers have already visited both pages
- **WHEN** VSF API finishes processing the offer block's `unpublished` webhook
- **THEN** neither indexed page contains the offer text and both pages' cache entries have been invalidated
- **AND** the next visit to each page shows the surrounding sections in order without the offer

#### Scenario: Delete a published offer directly
- **GIVEN** two published pages contain a shared offer and their storefront responses are cached
- **WHEN** VSF API finishes processing the offer block's `deleted` webhook
- **THEN** both pages remain indexed without the offer text and both pages' cache entries have been invalidated
- **AND** the next visit to each page shows its other content without the offer

### Requirement: Restore a republished Storyblok block on referencing pages
When the same unpublished block is published again, VSF API SHALL refresh all referencing published pages and invalidate their storefront caches from the block's `published` webhook alone. Each existing reference MUST show the revised content once.

#### Scenario: Republish with revised text after withdrawal
- **GIVEN** two pages each referenced the block once and have been visited again since its unpublication
- **WHEN** an editor republishes only that block with revised text and VSF API finishes processing the webhook
- **THEN** each indexed page and its next storefront response contain the revised text once, retain the surrounding content and omit the original text

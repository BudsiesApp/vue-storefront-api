# Spec Delta

## MODIFIED Requirements

### Requirement: Single typeless client and alias resolver
The application MUST use only `@opensearch-project/opensearch` on the 3.10.x client line, one shared singleton and no version/backend switch or unwrapped Elasticsearch response fallback. Client calls MUST pass query parameters in snake_case, such as `filter_path` and `ignore_unavailable`, rather than camelCase equivalents; the 3.x client forwards camelCase query parameters unchanged and OpenSearch rejects them. All catalog readers MUST resolve `<base>_<entity>` through one helper, omit mapping `type`, and consume `{body}` results. Storyblok's independent stories index SHALL be used directly. The shared runtime helper SHALL contain no catalog index lifecycle or mapping installation functions.

#### Scenario: Store alias survives rollover
- **WHEN** any internal reader searches store base `vue_storefront_catalog_3` and entity `attribute` before or after an indexer rollover
- **THEN** it searches alias `vue_storefront_catalog_3_attribute` without discovering or parsing physical names

#### Scenario: Client configuration and DB context
- **WHEN** runtime initializes its database context
- **THEN** `getOpenSearchClient` returns the shared client configured with node, existing optional authentication and timeout, `getRedisClient` remains available, and no `getElasticClient` compatibility accessor or `apiVersion` is retained

#### Scenario: Patch-only client selection
- **WHEN** the API dependencies are installed from the maintained manifest and lockfile
- **THEN** the manifest declares `~3.10.0` and the lockfile resolves client 3.10.0, without permitting a later 3.x minor through the declared range

#### Scenario: Query parameters use the engine spelling
- **WHEN** a client call includes an OpenSearch query parameter with multiple words
- **THEN** it supplies the engine's snake_case name, such as `filter_path` or `ignore_unavailable`, without relying on camelCase conversion

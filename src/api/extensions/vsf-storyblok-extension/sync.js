import { adjustIndexName } from '../../../lib/opensearch'
import { storyblokClient, createDeliveryClient } from './storyblok'
import { storyblokManagementClient } from './storyblok'
import { log, createIndex, createBulkOperations, transformStory, cacheInvalidate, getStoriesMatchedToId, getStoriesWithIdReference, resolveParentData } from './helpers'

async function indexStories ({ db, config, stories = [] }) {
  const bulkOps = createBulkOperations(config.storyblok.storiesIndex, stories)
  const response = await db.bulk({ body: bulkOps })
  if (response.body.errors) {
    const failures = response.body.items.filter(item => Object.values(item).some(action => action.error))
    throw new Error(`Story indexing failed: ${JSON.stringify(failures)}`)
  }
  return response
}

function getCacheTagsByStoriesSlugs (slugs) {
  return slugs.map((slug) => `storyblok_${slug}`)
}

async function indexStory ({ db, config, story, version }) {
  const transformedStory = transformStory(config.storyblok.storiesIndex, story)

  await db.index({ ...transformedStory, ...version })

  log(`Story ${story.full_slug} was indexed`)
}

async function deleteStory ({ db, config, story }) {
  const transformedStory = transformStory(config.storyblok.storiesIndex, story, false)

  await db.delete(transformedStory)

  log(`Story ${story.full_slug} was deleted`)
}

async function syncStories ({ db, config, page = 1, perPage = 100, languages = [] }) {
  let { data: { stories }, total } = await storyblokClient.get('cdn/stories', {
    page,
    per_page: perPage,
    resolve_links: 'url',
    resolve_relations: ['block_reference.reference', 'page.parent']
  })

  for (let language of languages) {
    const response = await storyblokClient.get('cdn/stories', {
      page,
      per_page: perPage,
      resolve_links: 'url',
      resolve_relations: ['block_reference.reference', 'page.parent'],
      starts_with: language + '/*'
    })

    stories.push(...response.data.stories)
  }

  const newStories = stories.map(story => {
    if (!story.content.parent) {
      return {
        ...story,
        full_slug: story.full_slug.replace(/^\/|\/$/g, '')
      }
    }

    story.content.parent = resolveParentData(story.content.parent);

    return {
      ...story,
      full_slug: story.full_slug.replace(/^\/|\/$/g, '')
    }
  })

  await indexStories({ db, config, stories: newStories })

  const lastPage = Math.ceil((total / perPage))

  if (page < lastPage) {
    page += 1
    return syncStories({ db, config, page, perPage, languages })
  }
}

const fullSync = async (db, config) => {
  log('Syncing published stories!')
  await db.indices.delete({ index: config.storyblok.storiesIndex }, { ignore: [404] })
  await db.indices.create(createIndex(config))
  const languages = config.storeViews.multistore ? config.storeViews.mapStoreUrlsFor : [];
  await syncStories({ db, config, perPage: config.storyblok.perPage, languages })
}

const handleHook = async (db, config, params) => {
  const cv = Date.now() // bust cache
  const { story_id: id, action } = params

  if (action === 'branch_deployed') {
    await fullSync(db, config)
    await cacheInvalidate(config.storyblok, 'storyblok')
    return
  }

  log(`Handle hook for ${action} story ${id}`)

  let managementUuid
  try {
    const response = await storyblokManagementClient.get(`spaces/${config.storyblok.spaceId}/stories/${id}`)
    managementUuid = response.data.story && response.data.story.uuid

    if (response.data.story && response.data.story.is_folder) {
      await fullSync(db, config)
      await cacheInvalidate(config.storyblok, 'storyblok')
      return
    }
  } catch (e) { }

  const deliveryClient = createDeliveryClient(config)
  const { slugs: updatedStoriesSlugs, uuid } = await handleActionForStory(db, config, id, action, cv, deliveryClient)
  const updatedRelatedStoriesSlugs = await handleActionForRelatedStories(db, config, id, action, uuid || managementUuid)

  await db.indices.refresh({ index: config.storyblok.storiesIndex })

  await cacheInvalidate(
    config.storyblok,
    action === 'unpublished' || action === 'deleted' ? 'storyblok' : getCacheTagsByStoriesSlugs(
      [
        ...updatedStoriesSlugs,
        ...updatedRelatedStoriesSlugs
      ]
    )
  )
}

const handleActionForRelatedStories = async (db, config, id, action, uuid) => {
  const size = 10
  const updatedStoriesSlugs = []

  switch (action) {
    case 'deleted':
    case 'unpublished':
    case 'published': {
      let storiesToIndex = await getStoriesWithIdReference(db, config.storyblok.storiesIndex, id, uuid, action !== 'published')

      while (storiesToIndex.length > 0) {
        const batchStories = storiesToIndex.splice(0, size)
        const batchSlugs = batchStories.map(({ story }) => story.full_slug)

        const response = await createDeliveryClient(config).get('cdn/stories', {
          cv: Date.now(),
          per_page: size,
          resolve_links: 'url',
          resolve_relations: ['block_reference.reference', 'page.parent'],
          by_slugs: batchSlugs.join()
        })

        for (const storyToReindex of response.data.stories) {
          log(`Try to reindex story ${storyToReindex.full_slug} with ${id} ID reference`)
          updatedStoriesSlugs.push(storyToReindex.full_slug)
          const previous = batchStories.find(({ story }) => story.full_slug === storyToReindex.full_slug)
          await indexRelatedStory(db, config, storyToReindex, previous)
        }
      }

      break
    }
    default: {
      log(`WARNING!!! Unknown action ${action} ${id}`)

      break
    }
  }

  return updatedStoriesSlugs
}

const indexRelatedStory = async (db, config, story, previous) => {
  while (true) {
    if (previous.id !== `${story.id}_${story.full_slug.replace(/^\/|\/$/g, '')}`) {
      throw new Error(`Story identity changed for ${story.full_slug}`)
    }
    try {
      await indexStory({
        db,
        config,
        story,
        version: { if_seq_no: previous.seqNo, if_primary_term: previous.primaryTerm }
      })
      return
    } catch (error) {
      if (error.statusCode !== 409) throw error
      const current = await db.get({ index: config.storyblok.storiesIndex, id: previous.id })
      previous = { id: previous.id, seqNo: current.body._seq_no, primaryTerm: current.body._primary_term }
      const response = await createDeliveryClient(config).get('cdn/stories', {
        cv: Date.now(),
        per_page: 1,
        resolve_links: 'url',
        resolve_relations: ['block_reference.reference', 'page.parent'],
        by_slugs: story.full_slug
      })
      if (!response.data.stories.length) throw new Error(`Published story ${story.full_slug} not found after index conflict`)
      story = response.data.stories[0]
    }
  }
}

const handleActionForStory = async (db, config, id, action, cv, deliveryClient) => {
  const updatedStoriesSlugs = []
  let uuid

  switch (action) {
    case 'published': {
      let storiesToPublish = []

      const response = await deliveryClient.get(`cdn/stories/${id}`, {
        cv,
        resolve_links: 'url',
        resolve_relations: ['block_reference.reference', 'page.parent']
      })

      storiesToPublish.push(response.data.story)
      uuid = response.data.story.uuid

      const languages = config.storeViews.multistore ? config.storeViews.mapStoreUrlsFor : [];

      for (let language of languages) {
        const response = await deliveryClient.get(`cdn/stories/${id}`, {
          cv,
          resolve_links: 'url',
          resolve_relations: ['block_reference.reference', 'page.parent'],
          language: language
        })

        storiesToPublish.push(response.data.story)
      }

      let storiesToDelete = await getStoriesMatchedToId(db, config.storyblok.storiesIndex, id)

      for (const storyToDelete of storiesToDelete) {
        log(`Try to delete old copy of story ${storyToDelete.full_slug}`)
        updatedStoriesSlugs.push(storyToDelete.full_slug)

        await deleteStory({ db, config, story: storyToDelete })
      }

      for (const storyToPublish of storiesToPublish) {
        log(`Try to reindex story ${storyToPublish.full_slug}`)
        updatedStoriesSlugs.push(storyToPublish.full_slug)

        await indexStory({ db, config, story: storyToPublish })
      }

      break
    }
    case 'unpublished':
    case 'deleted': {
      const stories = await getStoriesMatchedToId(db, config.storyblok.storiesIndex, id)

      for (const storyToDelete of stories) {
        uuid = storyToDelete.uuid || uuid
        log(`Try to delete story ${storyToDelete.full_slug}`)
        updatedStoriesSlugs.push(storyToDelete.full_slug)

        await deleteStory({ db, config, story: storyToDelete });
      }

      break
    }
    default: {
      log(`WARNING!!! Unknown action ${action} ${id}`)

      break
    }
  }

  return { slugs: updatedStoriesSlugs, uuid }
}

const seedDatabase = async (db, config) => {
  try {
    await db.ping()
    await fullSync(db, config)
    log('Stories synced!')
  } catch (error) {
    log('Stories not synced!')
    throw error
  }
}

const seedStoryblokDatasources = async (db, config) => {
  try {
    if (!config.storyblok.sync.enabled) {
      log('Syncing of Storyblok Datasources is disabled!')
      return
    }

    log('Syncing Storyblok Datasources!')

    await db.ping()

    const productTypesToExclude = [
      'plushToyAddon',
      'plushToyRushAddon',
      'customPlushToy',
      'bundlePrimaryProduct',
      'pillowSideDesign'
    ];
    const { body: { hits: { hits: products } } } = await db.search({
      index: adjustIndexName(config.storyblok.sync.index, 'product'),
      body: {
        'size': 1000,
        'sort': [
          { 'name.keyword': 'asc' }
        ],
        'query': {
          'constant_score': {
            'filter': {
              'bool': {
                'should': [
                  {
                    'bool': {
                      'must_not': {
                        'match': {
                          'type_id': 'plushToyAccessory'
                        }
                      }
                    }
                  },
                  {
                    'match': {
                      'attribute_set_id': 4
                    }
                  }
                ],
                'must_not': [
                  ...productTypesToExclude.map((type) => ({
                    'match': {
                      'type_id': type
                    }
                  })),
                  {
                    // Most simple products is used for items of bundle products
                    // But there is also simple products which can be visible in catalog
                    // So need to exclude only simple products which is "Not Visible Individually" - `visibility: 1`
                    'bool': {
                      'must': [
                        {
                          'match': {
                            'type_id': 'simple'
                          }
                        },
                        {
                          'term': {
                            'visibility': 1
                          }
                        }
                      ]
                    }
                  }
                ]
              }
            }
          }
        }
      }
    });

    const { body: { hits: { hits: categories } } } = await db.search({
      index: adjustIndexName(config.storyblok.sync.index, 'category'),
      body: {
        'size': 1000,
        'sort': [
          { 'name.keyword': 'asc' }
        ],
        'query': {
          'constant_score': {
            'filter': {
              'bool': {
                'must': [
                  { 'term': { 'is_active': true } }
                ]
              }
            }
          }
        }
      }
    });

    const { body: { hits: { hits: promoCampaigns } } } = await db.search({
      index: adjustIndexName(config.storyblok.sync.index, 'promo_campaign'),
      body: {
        'size': 1000,
        'sort': [
          { 'name.keyword': 'asc' }
        ],
        'query': { 'match_all': {} }
      }
    });

    log('Products count: ' + products.length)
    log('Categories count: ' + categories.length)
    log('Promo campaigns count: ' + promoCampaigns.length)

    const datasourcesResponse = await storyblokManagementClient.get(`spaces/${config.storyblok.spaceId}/datasources`)

    let categoriesDatasourceId
    let productsDatasourceId
    let promoCampaignsDatasourceId

    for (const datasource of datasourcesResponse.data.datasources) {
      if (datasource.slug === config.storyblok.sync.categoriesDatasourceSlug) {
        categoriesDatasourceId = datasource.id
      }
      if (datasource.slug === config.storyblok.sync.productsDatasourceSlug) {
        productsDatasourceId = datasource.id
      }
      if (datasource.slug === config.storyblok.sync.promoCampaignsDatasourceSlug) {
        promoCampaignsDatasourceId = datasource.id
      }
    }

    if (!categoriesDatasourceId || !productsDatasourceId || !promoCampaignsDatasourceId) {
      throw new Error('Fail to retrieve datasources IDs')
    }

    await Promise.all([
      storyblokManagementClient.delete(`spaces/${config.storyblok.spaceId}/datasources/${categoriesDatasourceId}`),
      storyblokManagementClient.delete(`spaces/${config.storyblok.spaceId}/datasources/${productsDatasourceId}`),
      storyblokManagementClient.delete(`spaces/${config.storyblok.spaceId}/datasources/${promoCampaignsDatasourceId}`)
    ])

    let newCategoriesDatasourceResponse = await storyblokManagementClient.post(`spaces/${config.storyblok.spaceId}/datasources`, {
      datasource: {
        name: 'Categories',
        slug: config.storyblok.sync.categoriesDatasourceSlug
      }
    })

    let newProductsDatasourceResponse = await storyblokManagementClient.post(`spaces/${config.storyblok.spaceId}/datasources`, {
      datasource: {
        name: 'Products',
        slug: config.storyblok.sync.productsDatasourceSlug
      }
    })

    let newPromoCampaignsDatasourceResponse = await storyblokManagementClient.post(`spaces/${config.storyblok.spaceId}/datasources`, {
      datasource: {
        name: 'Promo Campaigns',
        slug: config.storyblok.sync.promoCampaignsDatasourceSlug
      }
    })

    let requests = [];

    for (const category of categories) {
      requests.push(
        storyblokManagementClient.post(`spaces/${config.storyblok.spaceId}/datasource_entries`, {
          datasource_entry: {
            name: category._source.name,
            value: category._source.id,
            datasource_id: newCategoriesDatasourceResponse.data.datasource.id
          }
        })
      )
    }

    for (const product of products) {
      requests.push(storyblokManagementClient.post(`spaces/${config.storyblok.spaceId}/datasource_entries`, {
        datasource_entry: {
          name: product._source.sku,
          value: product._source.id,
          datasource_id: newProductsDatasourceResponse.data.datasource.id
        }
      })
      )
    }

    for (const promoCampaign of promoCampaigns) {
      requests.push(storyblokManagementClient.post(`spaces/${config.storyblok.spaceId}/datasource_entries`, {
        datasource_entry: {
          name: promoCampaign._source.name,
          value: promoCampaign._source.id,
          datasource_id: newPromoCampaignsDatasourceResponse.data.datasource.id
        }
      })
      )
    }

    await Promise.all(requests);

    log('Storyblok Datasources synced!')
  } catch (error) {
    log('Storyblok Datasources not synced!')
    throw error
  }
}

export { syncStories, fullSync, handleHook, seedDatabase, seedStoryblokDatasources }

import crypto from 'crypto'
import request from 'request'
import { promisify } from 'util'

const rp = promisify(request)

export function getHits (result) {
  return result.body.hits
}

export function getHitsAsStory (hits) {
  if (hits.hits.length === 0) {
    throw new Error('Missing story')
  }
  const story = hits.hits[0]._source
  if (typeof story.content === 'string') {
    story.content = JSON.parse(story.content)
  }
  return story
}

function getHitsAsStories (hits) {
  if (hits.hits.length === 0) {
    log('Missing stories')
    return []
  }
  const stories = hits.hits.map((hit) => hit._source)

  for (const story of stories) {
    if (typeof story.content === 'string') {
      story.content = JSON.parse(story.content)
    }
  }

  return stories
}

export const transformStory = (index, story, forIndexing = true) => {
  if (story.content.parent && forIndexing) {
    story.content.parent = resolveParentData(story.content.parent)
  }

  story.content = JSON.stringify(story.content)
  story.full_slug = story.full_slug.replace(/^\/|\/$/g, '')
  const result = {
    index: index,
    id: story.id + '_' + story.full_slug
  }

  if (forIndexing) {
    result.body = story
  }

  return result
}

function mapStoryToBulkAction ({ index, story: { id, full_slug } }) {
  return {
    index: {
      _id: id + '_' + full_slug,
      _index: index
    }
  }
}

export function createBulkOperations (index, stories = []) {
  return stories.reduce((accumulator, story) => {
    accumulator.push(mapStoryToBulkAction({ index, story }))
    accumulator.push({
      ...story,
      content: JSON.stringify(story.content)
    })
    return accumulator
  }, [])
}

export function createIndex (config) {
  return {
    index: config.storyblok.storiesIndex,
    body: {
      settings: {
        number_of_shards: 1,
        number_of_replicas: 0,
        'index.mapping.total_fields.limit': config.storyblok.fieldLimit || 1000
      }
    }
  }
}

export function queryByPath (index, path) {
  return {
    index: index,
    body: {
      query: {
        constant_score: {
          filter: {
            term: {
              'full_slug.keyword': path
            }
          }
        }
      }
    }
  }
}

export const log = (string) => {
  console.log('📖 : ' + string) // eslint-disable-line no-console
}

export const cacheInvalidate = async (config, tag) => {
  if (config.invalidate) {
    const uri = config.invalidate.replace('{{tag}}', tag)
    log(`Invalidating cache... (${uri})`)
    const response = await rp({
      uri
    })
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new Error(`Cache invalidation failed with HTTP ${response.statusCode}`)
    }
    log('Invalidated cache ✅')
  }
}

export const getStory = async (db, index, path) => {
  try {
    const response = await db.search(queryByPath(index, path))
    const hits = getHits(response)
    const story = getHitsAsStory(hits)
    return story
  } catch (error) {
    return {
      story: false
    }
  }
}

export const checkStoryExist = async (db, index, path) => {
  try {
    const query = {
      index: index,
      _source: ['id'],
      body: {
        query: {
          constant_score: {
            filter: {
              term: {
                'full_slug.keyword': path
              }
            }
          }
        }
      }
    }

    const response = await db.search(query)
    const hits = getHits(response)
    const story = getHitsAsStory(hits)

    return !!story;
  } catch (error) {
    return false;
  }
}

export const getStoriesMatchedToId = async (db, index, id) => {
  const response = await db.search({
    index: index,
    body: {
      query: {
        bool: {
          must: {
            match: {
              'id': id
            }
          }
        }
      }
    }
  })
  const hits = getHits(response)
  return getHitsAsStories(hits)
}

export const getStoriesWithIdReference = async (db, index, id, uuid, includeUnresolved = false) => {
  const references = [{ match_phrase: { content: `"id": ${id}` } }]
  if (uuid) references.push({ match_phrase: { content: `"reference": "${uuid}"` } })
  if (includeUnresolved && !uuid) references.push({ match_phrase: { content: 'reference' } })
  const search = {
    index: index,
    size: 1000,
    seq_no_primary_term: true,
    body: {
      query: {
        constant_score: {
          filter: {
            bool: {
              should: references,
              minimum_should_match: 1
            }
          }
        }
      }
    }
  }
  const scan = includeUnresolved && !uuid
  if (scan) search.scroll = '1m'
  let response = await db.search(search)
  let hits = getHits(response).hits
  const allHits = [...hits]
  let scrollId = response.body._scroll_id
  try {
    if (scan) {
      while (hits.length === 1000) {
        response = await db.scroll({ scroll_id: scrollId, scroll: '1m' })
        scrollId = response.body._scroll_id
        hits = getHits(response).hits
        allHits.push(...hits)
      }
    }
  } finally {
    if (scrollId) await db.clearScroll({ scroll_id: scrollId })
  }
  return allHits.map(hit => ({
    story: hit._source,
    id: hit._id,
    seqNo: hit._seq_no,
    primaryTerm: hit._primary_term
  }))
}

export const validateEditor = (config, params) => {
  const { spaceId, timestamp, token } = params

  const validationString = `${spaceId}:${config.storyblok.previewToken}:${timestamp}`
  const validationToken = crypto.createHash('sha1').update(validationString).digest('hex')
  if (token === validationToken && timestamp > Math.floor(Date.now() / 1000) - 3600) {
    return {
      previewToken: config.storyblok.previewToken,
      error: false
    }
  }
  throw new Error('Unauthorized editor')
}

function getStoryParent (story) {
  return (
    story.content &&
    story.content.parent &&
    story.content.parent.full_slug
      ? story.content.parent
      : undefined
  );
}

export function resolveParentData (storyParent) {
  if (!storyParent.full_slug) {
    return;
  }

  const resolvedParents = new Set();
  const parents = [];

  let parent = storyParent;

  while (parent) {
    parents.push(parent);

    const nextParent = getStoryParent(parent);

    if (!nextParent || resolvedParents.has(nextParent.full_slug)) {
      parent = undefined;
      break;
    }

    resolvedParents.add(nextParent.full_slug);

    parent = nextParent;
  }

  let previousParentData;
  let parentData;

  while (parents.length > 0) {
    const parent = parents.pop();

    parentData = {
      slug: parent.full_slug,
      name: parent.name,
      id: parent.id,
      parent: previousParentData
    };

    previousParentData = parentData;
  }

  return parentData;
}

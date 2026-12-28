export {}

const mockDelivery = jest.fn()
const mockInvalidate = jest.fn()
jest.mock('../../storyblok', () => ({
  createDeliveryClient: jest.fn(() => ({ get: mockDelivery })),
  storyblokManagementClient: { get: jest.fn().mockResolvedValue({ data: { story: {} } }) }
}))
jest.mock('../../helpers', () => ({
  ...jest.requireActual('../../helpers'),
  cacheInvalidate: mockInvalidate,
  log: jest.fn()
}))

const { handleHook } = require('../../sync')
const config = { storyblok: { storiesIndex: 'stories', spaceId: 1 }, storeViews: { multistore: false } }
const uuid = '32cb9300-4b9e-4d55-ae72-110ad43fd123'
const offer = (text: string) => ({ id: 42, uuid, full_slug: 'offer', content: { text } })
const page = (id: number, reference: any) => ({
  id,
  full_slug: `page-${id}`,
  content: { body: [{ text: 'before' }, { component: 'block_reference', reference }, { text: 'after' }] }
})
const clone = (value: any) => JSON.parse(JSON.stringify(value))

function database () {
  const docs = new Map<string, any>()
  for (const story of [offer('old offer'), page(1, offer('old offer')), page(2, offer('old offer'))]) {
    docs.set(story.full_slug, { ...story, content: JSON.stringify(story.content) })
  }
  const events: string[] = []
  const versions = new Map([...docs.keys()].map(slug => [slug, 0]))
  const db = {
    search: jest.fn(async ({ body }) => {
      let found: any[]
      if (body.query.bool) {
        const id = body.query.bool.must.match.id
        found = [...docs.values()].filter(story => story.id === id)
      } else {
        const phrases = body.query.constant_score.filter.bool.should.map(item => item.match_phrase.content)
        found = [...docs.values()].filter(story => phrases.some(phrase => story.content.includes(phrase.replace(/: /g, ':'))))
      }
      return { body: { hits: { hits: found.map(story => ({ _source: clone(story), _id: `${story.id}_${story.full_slug}`, _seq_no: versions.get(story.full_slug) || 0, _primary_term: 1 })) } } }
    }),
    index: jest.fn(async ({ body, if_seq_no }) => {
      const version = versions.get(body.full_slug) || 0
      if (if_seq_no !== undefined && if_seq_no !== version) throw Object.assign(new Error('conflict'), { statusCode: 409 })
      docs.set(body.full_slug, clone(body))
      versions.set(body.full_slug, (version || 0) + 1)
      events.push('index')
    }),
    get: jest.fn(async ({ id }) => {
      const slug = id.slice(id.indexOf('_') + 1)
      return { body: { _seq_no: versions.get(slug), _primary_term: 1 } }
    }),
    delete: jest.fn(async ({ id }) => {
      for (const [slug, story] of docs) if (`${story.id}_${slug}` === id) docs.delete(slug)
    }),
    indices: {
      refresh: jest.fn(async () => { events.push('refresh') }),
      delete: jest.fn(),
      create: jest.fn()
    }
  }
  db['helpers'] = { scrollSearch: async function * (query) { yield await db.search(query) } }
  return { db, docs, events }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockInvalidate.mockResolvedValue(undefined)
})

describe('shared block webhooks', () => {
  it.each(['unpublished', 'deleted'])('refreshes two pages on %s and restores an unpublished block', async (action) => {
    const { db, docs, events } = database()
    mockInvalidate.mockImplementation(async () => { events.push('invalidate') })
    mockDelivery.mockImplementation(async (path) => {
      if (path === 'cdn/stories/42') return { data: { story: offer('revised offer') } }
      return { data: { stories: [page(1, uuid), page(2, uuid)] } }
    })

    await handleHook(db, config, { story_id: 42, action })
    expect(docs.has('offer')).toBe(false)
    for (const slug of ['page-1', 'page-2']) {
      const content = JSON.parse(docs.get(slug).content)
      expect(content.body).toEqual([{ text: 'before' }, { component: 'block_reference', reference: uuid }, { text: 'after' }])
    }
    expect(events).toEqual(['index', 'index', 'refresh', 'invalidate'])
    expect(mockInvalidate).toHaveBeenLastCalledWith(config.storyblok, 'storyblok')
    expect(db.indices.delete).not.toHaveBeenCalled()
    expect(db.indices.create).not.toHaveBeenCalled()

    if (action === 'unpublished') {
      mockDelivery.mockImplementation(async (path) => path === 'cdn/stories/42'
        ? { data: { story: offer('revised offer') } }
        : { data: { stories: [page(1, offer('revised offer')), page(2, offer('revised offer'))] } })
      events.length = 0
      await handleHook(db, config, { story_id: 42, action: 'published' })
      for (const slug of ['page-1', 'page-2']) {
        const content = docs.get(slug).content
        expect(content.match(/revised offer/g)).toHaveLength(1)
        expect(content).not.toContain('old offer')
        expect(JSON.parse(content).body.map(item => item.text || item.reference.content.text)).toEqual(['before', 'revised offer', 'after'])
      }
      expect(events).toEqual(['index', 'index', 'index', 'refresh', 'invalidate'])
      expect(mockInvalidate).toHaveBeenLastCalledWith(config.storyblok, ['storyblok_offer', 'storyblok_page-1', 'storyblok_page-2'])
    }
  })

  it.each(['unpublished', 'deleted'])('invalidates all Storyblok pages on %s replay after invalidation fails', async (action) => {
    const { db, docs, events } = database()
    mockDelivery.mockResolvedValue({ data: { stories: [page(1, uuid), page(2, uuid)] } })
    mockInvalidate.mockRejectedValueOnce(new Error('cache failed')).mockResolvedValue(undefined)

    await expect(handleHook(db, config, { story_id: 42, action })).rejects.toThrow('cache failed')
    expect(docs.has('offer')).toBe(false)
    expect(docs.get('page-1').content).not.toContain('old offer')
    events.length = 0
    await handleHook(db, config, { story_id: 42, action })
    expect(events).toEqual(['index', 'index', 'refresh'])
    expect(mockInvalidate).toHaveBeenLastCalledWith(config.storyblok, 'storyblok')
  })

  it('rejects an unsuccessful cache response for an individual webhook', async () => {
    const { db } = database()
    mockDelivery.mockResolvedValue({ data: { stories: [page(1, uuid), page(2, uuid)] } })
    mockInvalidate.mockResolvedValueOnce(500)
    await expect(handleHook(db, config, { story_id: 42, action: 'deleted' }))
      .rejects.toThrow('Cache invalidation failed with HTTP 500')
  })

  it('invalidates pages written before a later delivery batch failed', async () => {
    const { db, docs } = database()
    for (let id = 3; id <= 11; id++) {
      const story = page(id, offer('old offer'))
      docs.set(story.full_slug, { ...story, content: JSON.stringify(story.content) })
    }
    let failed = false
    mockDelivery.mockImplementation(async (path, params) => {
      const ids = params.by_slugs.split(',').map(slug => Number(slug.slice(5)))
      if (ids.includes(11) && !failed) {
        failed = true
        throw new Error('delivery failed')
      }
      return { data: { stories: ids.map(id => page(id, uuid)) } }
    })
    await expect(handleHook(db, config, { story_id: 42, action: 'deleted' })).rejects.toThrow('delivery failed')
    expect(docs.get('page-1').content).not.toContain('old offer')
    expect(docs.get('page-11').content).toContain('old offer')
    await handleHook(db, config, { story_id: 42, action: 'deleted' })
    expect(docs.get('page-11').content).not.toContain('old offer')
    expect(mockInvalidate).toHaveBeenLastCalledWith(config.storyblok, 'storyblok')
  })

  it('refetches a page when a later webhook writes it before an earlier webhook', async () => {
    const { db, docs } = database()
    const secondUuid = '22cb9300-4b9e-4d55-ae72-110ad43fd123'
    const second = { id: 43, uuid: secondUuid, full_slug: 'second-offer', content: { text: 'second offer' } }
    const shared = (first: any, other: any) => ({
      id: 1,
      full_slug: 'page-1',
      content: { body: [
        { component: 'block_reference', reference: first }, { component: 'block_reference', reference: other }
      ] }
    })
    docs.set('page-1', { ...shared(offer('old offer'), second), content: JSON.stringify(shared(offer('old offer'), second).content) })
    docs.delete('page-2')
    let resumeFirst
    let firstFetched
    const firstStarted = new Promise(resolve => { firstFetched = resolve })
    const firstPaused = new Promise(resolve => { resumeFirst = resolve })
    let reads = 0
    mockDelivery.mockImplementation(async () => {
      reads++
      if (reads === 1) {
        firstFetched()
        await firstPaused
        return { data: { stories: [shared(uuid, second)] } }
      }
      return { data: { stories: [shared(uuid, secondUuid)] } }
    })

    const first = handleHook(db, config, { story_id: 42, action: 'unpublished' })
    await firstStarted
    await handleHook(db, config, { story_id: 43, action: 'unpublished' })
    resumeFirst()
    await first
    expect(JSON.parse(docs.get('page-1').content).body.map(item => item.reference)).toEqual([uuid, secondUuid])
  })

  it.each(['unpublished', 'deleted'])('prevents a delayed publication from undoing %s when the block is not searchable', async (action) => {
    const { db, docs } = database()
    docs.delete('offer')
    docs.delete('page-2')
    const unresolved = page(1, uuid)
    docs.set('page-1', { ...unresolved, content: JSON.stringify(unresolved.content) })
    const search = db.search.getMockImplementation()
    let withdrawing = false
    db.search.mockImplementation(async (query) => {
      if (withdrawing && query.body.query.bool) return { body: { hits: { hits: [] } } }
      return search(query)
    })
    let resumePublication
    let publicationFetched
    const publicationStarted = new Promise(resolve => { publicationFetched = resolve })
    const publicationPaused = new Promise(resolve => { resumePublication = resolve })
    let reads = 0
    mockDelivery.mockImplementation(async (path) => {
      if (path === 'cdn/stories/42') return { data: { story: offer('revised offer') } }
      reads++
      if (reads === 1) {
        publicationFetched()
        await publicationPaused
        return { data: { stories: [page(1, offer('revised offer'))] } }
      }
      return { data: { stories: [page(1, uuid)] } }
    })

    const publication = handleHook(db, config, { story_id: 42, action: 'published' })
    await publicationStarted
    withdrawing = true
    await handleHook(db, config, { story_id: 42, action })
    resumePublication()
    await publication
    expect(JSON.parse(docs.get('page-1').content).body[1].reference).toBe(uuid)
  })

  it('rejects a replacement page at the same slug instead of retrying another document', async () => {
    const { db } = database()
    const replacement = { ...page(1, uuid), id: 99 }
    mockDelivery.mockResolvedValue({ data: { stories: [replacement] } })
    await expect(handleHook(db, config, { story_id: 42, action: 'deleted' }))
      .rejects.toThrow('Story identity changed for page-1')
    expect(db.index).not.toHaveBeenCalled()
    expect(mockInvalidate).not.toHaveBeenCalled()
  })

  it('rejects a replacement page discovered after a version conflict', async () => {
    const { db } = database()
    const replacement = { ...page(1, uuid), id: 99 }
    mockDelivery.mockResolvedValueOnce({ data: { stories: [page(1, uuid)] } })
      .mockResolvedValueOnce({ data: { stories: [replacement] } })
    db.index.mockRejectedValueOnce(Object.assign(new Error('conflict'), { statusCode: 409 }))

    await expect(handleHook(db, config, { story_id: 42, action: 'deleted' }))
      .rejects.toThrow('Story identity changed for page-1')
    expect(db.index).toHaveBeenCalledTimes(1)
    expect(mockInvalidate).not.toHaveBeenCalled()
  })
})

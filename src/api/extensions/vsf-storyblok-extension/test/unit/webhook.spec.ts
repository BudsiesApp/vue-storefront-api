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
const { createDeliveryClient } = require('../../storyblok')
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
      return { body: { hits: { hits: found.map(story => ({ _source: clone(story) })) } } }
    }),
    index: jest.fn(async ({ body }) => { docs.set(body.full_slug, clone(body)); events.push('index') }),
    delete: jest.fn(async ({ id }) => {
      for (const [slug, story] of docs) if (`${story.id}_${slug}` === id) docs.delete(slug)
    }),
    indices: {
      refresh: jest.fn(async () => { events.push('refresh') }),
      delete: jest.fn(),
      create: jest.fn()
    }
  }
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
    expect(mockInvalidate).toHaveBeenLastCalledWith(config.storyblok, ['storyblok_offer', 'storyblok_page-1', 'storyblok_page-2'])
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
      expect(createDeliveryClient).toHaveBeenCalledTimes(2)
    }
  })
})

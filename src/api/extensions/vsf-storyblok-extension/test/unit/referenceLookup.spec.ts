export {}

const { getStoriesWithIdReference } = require('../../helpers')

it('scans all reference pages when a withdrawn block UUID is unavailable', async () => {
  const hit = (id: number) => ({ _id: `${id}_page`, _source: { id }, _seq_no: id, _primary_term: 1 })
  const db = {
    search: jest.fn().mockResolvedValue({ body: { _scroll_id: 'first', hits: { hits: Array.from({ length: 1000 }, (_, id) => hit(id)) } } }),
    scroll: jest.fn().mockResolvedValue({ body: { _scroll_id: 'last', hits: { hits: [hit(1000)] } } }),
    clearScroll: jest.fn().mockResolvedValue({})
  }
  const stories = await getStoriesWithIdReference(db, 'stories', 42, undefined, true)
  expect(stories).toHaveLength(1001)
  expect(stories[1000]).toMatchObject({ id: '1000_page', seqNo: 1000 })
  expect(db.scroll).toHaveBeenCalledWith({ scroll_id: 'first', scroll: '1m' })
  expect(db.clearScroll).toHaveBeenCalledWith({ scroll_id: 'last' })
})

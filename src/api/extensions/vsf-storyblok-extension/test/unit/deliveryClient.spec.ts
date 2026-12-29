export {}

const { createDeliveryClient } = require('../../storyblok')
const uuid = '32cb9300-4b9e-4d55-ae72-110ad43fd123'
const config = { storyblok: { previewToken: 'test-token' } }
const response = (relations: any[]) => ({
  stories: [{ content: { body: [{ _uid: 'reference', component: 'block_reference', reference: uuid }] } }],
  rels: relations
})

it('does not reuse relations resolved by a previous webhook delivery client', async () => {
  const first = createDeliveryClient(config)
  const next = createDeliveryClient(config)
  first.client.defaults.adapter = async () => ({ status: 200, headers: {}, data: response([{ uuid, content: { text: 'old offer' } }]) })
  next.client.defaults.adapter = async () => ({ status: 200, headers: {}, data: response([]) })

  const params = () => ({ resolve_relations: ['block_reference.reference'], cv: 1 })
  const resolved = await first.get('cdn/stories', params())
  const omitted = await next.get('cdn/stories', params())

  expect(resolved.data.stories[0].content.body[0].reference.content.text).toBe('old offer')
  expect(omitted.data.stories[0].content.body[0].reference).toBe(uuid)
})

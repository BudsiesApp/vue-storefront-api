export {}

const http = require('http')
const { cacheInvalidate } = require('../../helpers')

it('rejects an unsuccessful cache invalidation response', async () => {
  const server = http.createServer((req, res) => { res.writeHead(500); res.end() })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    await expect(cacheInvalidate({ invalidate: `http://127.0.0.1:${server.address().port}/{{tag}}` }, 'storyblok'))
      .rejects.toThrow('Cache invalidation failed with HTTP 500')
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

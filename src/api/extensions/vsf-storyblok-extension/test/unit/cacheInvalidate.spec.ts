export {}

const http = require('http')
const { cacheInvalidate } = require('../../helpers')

it('returns an unsuccessful cache response without rejecting for existing callers', async () => {
  const server = http.createServer((req, res) => { res.writeHead(500); res.end() })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    await expect(cacheInvalidate({ invalidate: `http://127.0.0.1:${server.address().port}/{{tag}}` }, 'storyblok'))
      .resolves.toBe(500)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

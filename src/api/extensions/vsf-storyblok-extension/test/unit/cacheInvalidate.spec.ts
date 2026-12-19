export {}

const http = require('http')
const { cacheInvalidate } = require('../../helpers')

it.each([200, 500])('reports cache success only for a successful HTTP %s response', async (status) => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => undefined)
  const server = http.createServer((req, res) => { res.writeHead(status); res.end() })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    await expect(cacheInvalidate({ invalidate: `http://127.0.0.1:${server.address().port}/{{tag}}` }, 'storyblok'))
      .resolves.toBe(status)
    expect(log.mock.calls.some(([message]) => message.includes('Invalidated cache ✅'))).toBe(status === 200)
  } finally {
    await new Promise(resolve => server.close(resolve))
    log.mockRestore()
  }
})

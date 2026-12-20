const http = require('http')
const express = require('express')

const mockPost = jest.fn()
const mockMagento1 = jest.fn()
const mockMagento2 = jest.fn()

jest.mock('magento1-vsbridge-client', () => ({ Magento1Client: mockMagento1 }))
jest.mock('magento2-rest-client', () => ({ Magento2Client: mockMagento2 }))
jest.mock('../../../../../helpers/bridgeRequestsCache', () => jest.fn(() => ({})))
jest.mock('../../../../../lib/opensearch', () => ({ getClient: jest.fn() }))
jest.mock('../../../../../platform/magento1/util', () => ({ multiStoreConfig: (config) => config }))

const createRouter = require('../../index')
const body = { customerEmail: 'guest@example.com', remindDate: '2031-06-15' }
const config = { magento1: { api: { url: 'magento1' } }, magento2: { api: { url: 'magento2/rest/budsies' } } }
const originalStoreId = process.env.DEFAULT_STORE_ID

function client () {
  return {
    addMethods (name, createMethods) {
      this[name] = createMethods({ post: mockPost })
    }
  }
}

async function submit () {
  const app = express()
  app.use(express.json())
  app.use(createRouter({ config, db: {} }))
  const server = app.listen(0)
  try {
    return await new Promise((resolve, reject) => {
      const request = http.request({ port: server.address().port, path: '/plushie-reminders', method: 'POST', headers: { 'content-type': 'application/json' } }, response => {
        let data = ''
        response.on('data', chunk => { data += chunk })
        response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(data) }))
      })
      request.on('error', reject)
      request.end(JSON.stringify(body))
    })
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
}

beforeEach(() => {
  jest.resetAllMocks()
  mockMagento1.mockImplementation(client)
  mockMagento2.mockImplementation(client)
  process.env.DEFAULT_STORE_ID = '1'
})

afterAll(() => {
  if (originalStoreId === undefined) delete process.env.DEFAULT_STORE_ID
  else process.env.DEFAULT_STORE_ID = originalStoreId
})

test('forwards a guest calendar date to the Budsies store and confirms the acknowledgement', async () => {
  mockPost.mockResolvedValue([])
  expect(await submit()).toEqual({ status: 200, body: { code: 200, result: true } })
  expect(mockMagento2).toHaveBeenCalledWith(config.magento2.api)
  expect(mockPost).toHaveBeenCalledWith('/plushie_reminders', body)
  expect(mockMagento1).not.toHaveBeenCalled()
})

test('retains the Magento 1 route for another store', async () => {
  process.env.DEFAULT_STORE_ID = '2'
  mockPost.mockResolvedValue({ code: 200, result: true })
  expect(await submit()).toEqual({ status: 200, body: { code: 200, result: true } })
  expect(mockMagento1).toHaveBeenCalledWith(config.magento1.api)
  expect(mockPost).toHaveBeenCalledWith(expect.stringMatching(/^promotions\/plushieReminders\/\?token=/), body)
  expect(mockMagento2).not.toHaveBeenCalled()
})

test('rejects an unexpected false acknowledgement', async () => {
  mockPost.mockResolvedValue(false)
  expect(await submit()).toEqual({ status: 502, body: { code: 502, result: 'Unexpected reminder response' } })
})

test('reports Magento rejection', async () => {
  mockPost.mockRejectedValue({ code: 400, errorMessage: 'Invalid reminder' })
  expect(await submit()).toEqual({ status: 400, body: { code: 400, result: { code: 400, errorMessage: 'Invalid reminder' } } })
})

test('reports a connection failure without a successful code', async () => {
  mockPost.mockRejectedValue({ code: 'ECONNREFUSED' })
  expect(await submit()).toEqual({ status: 500, body: { code: 500, result: { code: 'ECONNREFUSED' } } })
})

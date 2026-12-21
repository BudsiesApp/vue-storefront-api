const mockRestClient = {
  get: jest.fn(),
  post: jest.fn()
};

jest.mock('config', () => ({ users: { tokenInHeader: false } }));
jest.mock('magento2-rest-client', () => ({
  Magento2Client: () => ({
    addMethods (name, factory) {
      this[name] = factory(mockRestClient);
    }
  })
}));
jest.mock('magento1-vsbridge-client', () => ({ Magento1Client: jest.fn() }));
jest.mock('../../../../../helpers/bridgeRequestsCache', () => () => ({}));
jest.mock('../../../../../platform/magento1/util', () => ({ multiStoreConfig: (api) => api }));
jest.mock('../../../../../lib/opensearch', () => ({ getClient: () => ({}), adjustIndexName: (index) => index }));
jest.mock('../../../../../platform/factory', () => jest.fn());
jest.mock('../../../../user', () => ({ updateUserAddresses: jest.fn() }));

const createBudsiesApi = require('../../index');

const findHandler = (api, method, path) => {
  const layer = api.stack.find((item) => item.route && item.route.path === path && item.route.methods[method]);

  return layer.route.stack[0].handle;
};

const call = async (handler, req) => {
  const res = {
    statusCode: null,
    body: null,
    status (code) {
      this.statusCode = code;
      return this;
    },
    json (body) {
      this.body = body;
      return this;
    }
  };

  handler({ headers: {}, query: {}, params: {}, body: {}, ...req }, res);
  await new Promise((resolve) => setImmediate(resolve));

  return res;
};

describe('gift entitlement routes', () => {
  let api;

  beforeEach(() => {
    mockRestClient.get.mockReset();
    mockRestClient.post.mockReset();
    api = createBudsiesApi({ config: { magento2: { api: {} }, opensearch: {} }, db: {} });
  });

  describe('list', () => {
    const path = '/customers/me/gift-entitlements';

    it('returns the unfiltered list for the customer token from the query', async () => {
      const gifts = [{ id: 2, status: 'invited', children: [{ id: 7 }] }, { id: 1, status: 'redeemed', final_order_id: 5 }];
      mockRestClient.get.mockResolvedValue(gifts);

      const res = await call(findHandler(api, 'get', path), { query: { token: 'customer-token' } });

      expect(mockRestClient.get).toHaveBeenCalledTimes(1);
      expect(mockRestClient.get).toHaveBeenCalledWith(path, 'customer-token');
      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ code: 200, result: gifts });
    });

    it('returns Magento 401 with its message instead of an empty list', async () => {
      mockRestClient.get.mockRejectedValue({ code: 401, errorMessage: 'The consumer isn\'t authorized to access %resources.' });

      const res = await call(findHandler(api, 'get', path), { query: { token: 'expired' } });

      expect(res.statusCode).toBe(401);
      expect(res.body).toEqual({ code: 401, result: { code: 401, errorMessage: 'The consumer isn\'t authorized to access %resources.' } });
    });
  });

  describe('redeem', () => {
    const path = '/customers/me/gift-entitlements/:entitlementId(\\d+)/redeem';
    const body = {
      toys: [
        { child_id: 1, customization_state: [{ customization_id: 'a', value: [{ id: 'f1', url: 'https://files/1' }], quantity: 1 }] },
        { child_id: 2, customization_state: [{ customization_id: 'b', value: 'Name: Leo', quantity: 1 }] }
      ],
      shippingAddress: { firstname: 'Test', country_id: 'US', street: ['100 Main St'] }
    };

    it('forwards toys and address once and returns the order summary', async () => {
      const order = { order_id: 9, increment_id: '1000000009', status: 'pending' };
      mockRestClient.post.mockResolvedValue(order);

      const res = await call(findHandler(api, 'post', path), {
        params: { entitlementId: '12' },
        query: { token: 'customer-token' },
        body
      });

      expect(mockRestClient.post).toHaveBeenCalledTimes(1);
      expect(mockRestClient.post).toHaveBeenCalledWith('/customers/me/gift-entitlements/12/redeem', body, 'customer-token');
      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ code: 200, result: order });
    });

    it('returns the destination rejection as a 400 message without replaying the request', async () => {
      mockRestClient.post.mockRejectedValue({ code: 400, errorMessage: 'The address is outside the destination of the gift.' });

      const res = await call(findHandler(api, 'post', path), {
        params: { entitlementId: '12' },
        query: { token: 'customer-token' },
        body
      });

      expect(mockRestClient.post).toHaveBeenCalledTimes(1);
      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ code: 400, result: { code: 400, errorMessage: 'The address is outside the destination of the gift.' } });
    });

    it('accepts only a numeric entitlement ID in the route', () => {
      const layer = api.stack.find((item) => item.route && item.route.path === path);

      expect(layer.regexp.test('/customers/me/gift-entitlements/12/redeem')).toBe(true);
      expect(layer.regexp.test('/customers/me/gift-entitlements/12%2F..%2Fx/redeem')).toBe(false);
    });
  });
});

import test from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../component/component.json' with { type: 'json' }
import shop from '../component/connectors/shopify.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const operations = Object.fromEntries(shop.operations.map(op => [op.id, op]))
const examples = (id, expect = 'accept') => fixtures.filter(row => row.operation === id && row.expect === expect)

test('One reviewed store binding with seven read-only host operations', () => {
  assert.deepEqual([manifest.id, manifest.version, manifest.minAidesVersion], ['shopify', '1.0.0', '0.8.6'])
  assert.deepEqual(manifest.connectors, [{ id: 'shopify', name: 'Shopify store', entry: 'connectors/shopify.json' }])
  assert.deepEqual(shop.connections, [{ id: 'shopify', origin: 'https://shopify.invalid' }])
  assert.deepEqual(shop.resources, [{ id: 'shop', type: 'resource' }])
  for (const key of ['datasets', 'automations', 'events']) assert.ok(!Object.hasOwn(shop, key))
  const fields = {
    products: [], variants: ['product'], inventory: [], locations: [], levels: ['item'],
    low: ['location', 'threshold'], orders: ['days']
  }
  assert.deepEqual(shop.operations.map(op => op.id).sort(), Object.keys(fields).sort())
  for (const op of shop.operations) {
    assert.deepEqual(op.execution, { adapter: 'host', version: 1, capability: 'service', action: 'read', profile: { id: 'shopify' } })
    assert.deepEqual(op.effects, ['read', 'outbound'])
    assert.deepEqual(op.resources, ['shop'])
    assert.equal(op.connection, 'shopify')
    assert.deepEqual(op.availability, op.id === 'low' ? ['view', 'widget'] : ['view'])
    assert.deepEqual(Object.keys(op.input.properties).sort(), ['resource', 'page', ...fields[op.id]].sort())
    assert.deepEqual(op.input.properties.page, { type: 'integer', minimum: 1, maximum: 10 })
    assert.ok(op.input.required.includes('resource'))
    assert.equal(op.input.properties.resource.format, 'resource')
    assert.equal(op.output.properties.items.maxItems, 25)
    assert.deepEqual(op.output.properties.source.enum, ['Shopify'])
    for (const shape of [op.input, op.output, op.output.properties.items.items]) {
      assert.equal(shape.additionalProperties, false)
    }
  }
})

test('Orders stay inside the rolling window and exclude customer data and broader callers', () => {
  const { input, output } = operations.orders
  assert.deepEqual(input.properties.days, { type: 'integer', minimum: 1, maximum: 60 })
  const row = output.properties.items.items
  assert.deepEqual(Object.keys(row.properties).sort(),
    ['amount', 'createdAt', 'currency', 'fulfillment', 'id', 'number', 'payment', 'updatedAt', 'url'])
  assert.deepEqual(row.required.toSorted(), Object.keys(row.properties).filter(k => k !== 'payment').sort())
  assert.deepEqual(row.properties.amount, { type: 'string', format: 'decimal' })
  const results = examples('orders').filter(x => x.output?.items.length).map(x => x.output)
  assert.ok(results.some(x => x.items.some(item => item.amount === '1000000000000000.05' && item.currency === 'CAD')))
  assert.ok(results.some(x => x.status === 'partial' && x.items.some(item => !('payment' in item))))
  for (const { from, to, items } of results) {
    assert.ok(Date.parse(to) - Date.parse(from) <= 60 * 86400000)
    for (const { createdAt } of items) assert.ok(createdAt >= from && createdAt < to)
  }
  const denied = examples('orders', 'deny')
  for (const field of ['customer', 'name', 'address', 'email', 'phone', 'note', 'token', 'lineItems']) {
    assert.ok(denied.some(x => x.output?.items.some(item => field in item)))
  }
})

test('Inventory links use distinct IDs, keep negative values and never turn missing stock into zero', () => {
  assert.deepEqual(operations.low.input.properties.threshold, { type: 'integer', minimum: -999999, maximum: 999999 })
  const low = examples('low').find(row => row.caller === 'widget' && row.output?.status === 'partial')
  const { items, unknown, checked, untracked, threshold } = low.output
  assert.deepEqual([unknown, checked, untracked, threshold], [2, 4, 1, 5])
  assert.equal(new Set(items.map(row => row.sku)).size, 1)
  assert.equal(new Set(items.map(row => row.id)).size, 2)
  assert.deepEqual(items.map(row => row.available), [-1, 0])
  assert.ok(items.every(row => row.tracked && row.location === low.input.location && row.available < threshold))
  assert.ok(!('onHand' in items[1]))
  const [east, west] = examples('levels').find(row => row.output?.status === 'partial').output.items
  assert.equal(east.item, west.item)
  assert.notEqual(east.location, west.location)
  assert.deepEqual([east.available, east.onHand, west.onHand], [-1, 2, 6])
  assert.ok(!('available' in west))
})

test('Every operation exercises allowed callers, denied callers and bounded recovery states', () => {
  for (const op of shop.operations) {
    const accepted = examples(op.id)
    const denied = examples(op.id, 'deny')
    assert.deepEqual(new Set(accepted.map(x => x.caller)), new Set(op.availability))
    for (const caller of ['widget', 'agent', 'script', 'automation'].filter(c => !op.availability.includes(c))) {
      assert.ok(denied.some(x => x.caller === caller))
    }
    for (const field of ['after', 'query']) assert.ok(denied.some(x => field in x.input))
    for (const status of ['ok', 'empty', 'offline', 'rateLimited']) {
      const result = accepted.find(x => x.output?.status === status).output
      if (status !== 'ok') assert.deepEqual(result.items, [])
      if (status === 'rateLimited') assert.ok(result.retryAfter > 0)
    }
  }
})

test('Every read and reply can carry a one-character shop or a full DNS label', () => {
  const shape = { type: 'string', format: 'resource', minLength: 15, maxLength: 77 }
  for (const op of shop.operations) {
    assert.deepEqual(op.input.properties.resource, shape)
    assert.deepEqual(op.output.properties.resource, shape)
  }
  for (const op of ['products', 'low', 'orders']) {
    for (const size of [0, 1, 63, 64]) {
      const match = size > 0 && size < 64 ? 'accept' : 'deny'
      const domain = 'a'.repeat(size) + '.myshopify.com'
      assert.ok(examples(op, match).some(row => row.input.resource === domain), op + ' ' + domain)
    }
  }
})

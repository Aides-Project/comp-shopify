import test from 'node:test'
import assert from 'node:assert/strict'
import view from '../component/views/shopify.json' with { type: 'json' }
import shop from '../component/connectors/shopify.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const names = ['products', 'variants', 'inventory', 'locations', 'levels', 'low', 'orders']
const results = view.layout.filter(node => node.type === 'result')
const result = id => results.find(node => node.action === id)
const operation = id => shop.operations.find(op => op.id === id)

test('Only the native panel may submit a read, including after widget navigation', () => {
  assert.equal(view.presentationVersion, 4)
  assert.deepEqual(view.state, {
    resource: '', product: '', item: '', location: '', threshold: '5', days: '60', page: '1'
  })
  assert.deepEqual(Object.keys(view).sort(), [
    'accessibility', 'actions', 'emptyState', 'errorState', 'layout', 'presentationVersion', 'state', 'title'
  ])
  for (const node of view.layout) {
    assert.ok(['result', 'text'].includes(node.type))
    const expected = node.type === 'result'
      ? ['type', 'action', 'title', 'itemsKey', 'fields', 'columns'] : ['type', 'text']
    assert.deepEqual(Object.keys(node).sort(), expected.sort())
  }
  assert.deepEqual(view.actions.map(a => a.id).sort(), names.toSorted())
  assert.deepEqual(results.map(node => node.action).sort(), names.toSorted())
  for (const action of view.actions) {
    const op = operation(action.id)
    assert.equal(action.operation, op.id)
    assert.deepEqual(op.resources, ['shop'])
    assert.equal(op.connection, 'shopify')
    assert.deepEqual(op.execution, {
      adapter: 'host', version: 1, capability: 'service', action: 'read', profile: { id: 'shopify' }
    })
    assert.deepEqual(op.availability, op.id === 'low' ? ['view', 'widget'] : ['view'])
    const fields = Object.keys(op.input.properties)
    assert.deepEqual(Object.keys(action.input).sort(), fields.toSorted())
    for (const key of fields) {
      assert.ok(Object.hasOwn(view.state, key))
      assert.equal(action.input[key], '$state.' + key)
    }
    assert.deepEqual([action.input.resource, action.input.page], ['$state.resource', '$state.page'])
    assert.equal('days' in action.input, op.id === 'orders')
    assert.equal('threshold' in action.input, op.id === 'low')
  }
})

test('Each result selects its own declared rows and only reviewed original links', () => {
  const links = ['products', 'variants', 'locations', 'levels', 'orders']
  for (const id of names) {
    const node = result(id)
    const row = operation(id).output.properties.items.items
    assert.equal(node.itemsKey, 'items')
    assert.deepEqual(Object.keys(node.columns), node.fields)
    for (const field of node.fields) {
      assert.ok(Object.hasOwn(row.properties, field), id + '.' + field)
      if (['updated', 'createdAt', 'updatedAt'].includes(field)) {
        assert.equal(node.columns[field].format, 'dateTime')
        assert.equal(node.columns[field].timeZone, 'UTC')
      }
    }
    assert.equal(node.fields.includes('url'), links.includes(id))
    assert.ok(!JSON.stringify(node).includes('://'))
  }
  assert.deepEqual(result('orders').fields.toSorted(), [
    'amount', 'createdAt', 'currency', 'fulfillment', 'id', 'number', 'payment', 'updatedAt', 'url'
  ])
  // A fixed currency or decimal scale would alter the shop's precise total.
  assert.equal(result('orders').columns.amount.format, 'text')
})

// Project the fields actually named by the page. Swift verifies link permits
// separately and removes the raw URL before the result is shown.
function rows(id, status = 'ok') {
  const node = result(id)
  const { output } = fixtures.find(f => f.operation === id && f.caller === 'view' &&
    f.expect === 'accept' && f.output?.status === status)
  return output[node.itemsKey].map(row => Object.fromEntries(
    node.fields.filter(key => key !== 'url' && Object.hasOwn(row, key)).map(key => [key, row[key]])
  ))
}

test('The stock trail retains opaque IDs and separates same-SKU variants and locations', () => {
  const [product] = rows('products')
  const [variant] = rows('variants')
  const [item] = rows('inventory')
  const [location] = rows('locations')
  const [east, west] = rows('levels', 'partial')
  const low = rows('low', 'partial')
  assert.equal(product.id, '12')
  assert.equal(variant.product, product.id)
  assert.equal(variant.item, '21')
  assert.equal(item.item, variant.item)
  assert.equal(east.item, item.item)
  assert.equal(west.item, item.item)
  assert.equal(east.location, '11')
  assert.equal(location.location, east.location)
  assert.notEqual(west.location, east.location)
  assert.deepEqual([east.available, east.onHand, west.onHand], [-1, 2, 6])
  assert.equal(west.state, 'unknown')
  assert.ok(!Object.hasOwn(west, 'available'))
  assert.deepEqual(low.map(row => row.id), [variant.id, '13'])
  assert.deepEqual(low.map(row => row.sku), ['SKU', 'SKU'])
  assert.deepEqual(low.map(row => row.available), [-1, 0])
  assert.ok(low.every(row => row.location === location.location && row.available < Number(view.state.threshold)))
  assert.ok(!Object.hasOwn(low[1], 'onHand'))
  for (const id of ['levels', 'low']) {
    for (const key of ['available', 'onHand']) {
      const col = result(id).columns[key]
      assert.deepEqual([col.format, col.scale], ['decimal', 0])
    }
  }
})

test('Recent orders preserve exact totals and absent payment, with no customer fields or alternate callers', () => {
  const [order] = rows('orders', 'partial')
  assert.deepEqual([order.amount, order.currency], ['1000000000000000.05', 'CAD'])
  assert.ok(!Object.hasOwn(order, 'payment'))
  assert.equal(rows('orders')[0].payment, 'PARTIALLY_REFUNDED')
  const denied = fixtures.filter(f => f.operation === 'orders' && f.expect === 'deny')
  for (const caller of ['widget', 'agent', 'automation', 'script']) {
    assert.ok(denied.some(f => f.caller === caller))
  }
  for (const key of ['customer', 'name', 'email', 'phone', 'address', 'token', 'lineItems']) {
    assert.ok(denied.some(f => f.output?.items.some(item => key in item)))
    assert.ok(!result('orders').fields.includes(key))
  }
  for (const id of names) {
    for (const status of ['empty', 'offline', 'rateLimited']) {
      assert.deepEqual(rows(id, status), [])
    }
  }
})

test('Guidance, recovery and every visible label have stable localization references', () => {
  const labels = [view.title, view.accessibility, view.emptyState, view.errorState]
  for (const action of view.actions) labels.push(action.name)
  for (const node of view.layout) {
    labels.push(node.type === 'text' ? node.text : node.title)
    for (const col of Object.values(node.columns ?? {})) labels.push(col.label)
  }
  for (const label of labels) assert.match(label, /^@l10n:(view\.shopify\.name|page\.[\w.]+)$/)
  for (const key of ['start', 'stock', 'orders', 'panel']) {
    assert.ok(labels.includes('@l10n:page.help.' + key))
  }
  assert.notEqual(result('levels').columns.available.label, result('levels').columns.onHand.label)
})

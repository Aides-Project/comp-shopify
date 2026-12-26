import test from 'node:test'
import assert from 'node:assert/strict'
import view from '../component/views/shopify.json' with { type: 'json' }
import shop from '../component/connector/shopify.json' with { type: 'json' }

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

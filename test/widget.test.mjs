import test from 'node:test'
import assert from 'node:assert/strict'
import widget from '../component/widgets/shopify.json' with { type: 'json' }
import shop from '../component/connectors/shopify.json' with { type: 'json' }
import cases from './fixtures/contracts.json' with { type: 'json' }

const source = widget.dataSources[0]
const op = shop.operations.find(item => item.id === source.operation)
const config = widget.configuration

test('Only the native Shopify card displays stock and its only read is low', () => {
  assert.equal(widget.presentationVersion, 4)
  assert.equal(widget.target, 'shopify')
  assert.deepEqual(Object.keys(widget).sort(), [
    'accessibility', 'configuration', 'dataSources', 'emptyState', 'errorState', 'layout',
    'presentationVersion', 'target', 'title'
  ])
  assert.equal(widget.dataSources.length, 1)
  assert.deepEqual([source.id, source.operation, op.connection], ['low', 'low', 'shopify'])
  assert.deepEqual(shop.operations.filter(o => o.availability.includes('widget')).map(o => o.id), ['low'])
  assert.deepEqual(op.resources, ['shop'])
  assert.deepEqual(op.execution, {
    adapter: 'host', version: 1, capability: 'service', action: 'read', profile: { id: 'shopify' }
  })
  // Without the native foreground checks, expose guidance only. A generic
  // layout must never render a URL, quantity, account, or stored preference.
  assert.deepEqual(widget.layout, [
    { type: 'text', text: '@l10n:tile.coverage' },
    { type: 'text', text: '@l10n:tile.upgrade' }
  ])
  assert.equal(widget.title, '@l10n:widget.shopify.name')
  for (const label of [widget.accessibility, widget.emptyState, widget.errorState, source.name]) {
    assert.match(label, /^@l10n:tile\.[a-zA-Z]+$/)
  }
})

test('The local filter has one explicit shop and location, and a bounded integer default', () => {
  assert.equal(config.type, 'object')
  assert.equal(config.additionalProperties, false)
  assert.deepEqual(config.required.toSorted(), ['location', 'resource', 'threshold'])
  assert.deepEqual(Object.keys(config.properties).sort(), config.required.toSorted())
  for (const [key, field] of Object.entries(config.properties)) {
    const { title, description, ...shape } = field
    assert.match(title, /^@l10n:tile\.[a-zA-Z]+$/)
    assert.equal(description, title + 'Hint')
    assert.deepEqual(shape, key === 'threshold'
      ? { type: 'integer', minimum: -999999, maximum: 999999, default: 5 }
      : op.input.properties[key])
  }
  assert.equal(config.properties.resource.format, 'resource')
  assert.equal(config.properties.location.type, 'string')
})

test('First-page input preserves exact IDs and signed cutoffs, ignoring unrelated form state', () => {
  const sample = cases.find(row => row.caller === 'widget' && row.operation === op.id &&
    row.expect === 'accept' && row.output?.status === 'partial')
  const { resource, location } = sample.input
  const initial = config.properties.threshold.default
  assert.deepEqual(source.input, {
    resource: '$state.resource', location: '$state.location', threshold: '$state.threshold'
  })
  const input = state => Object.fromEntries(Object.entries(source.input).map(([key, ref]) =>
    [key, state[ref.slice('$state.'.length)]]))
  for (const id of [location, '9007199254740993']) {
    for (const threshold of [-999999, -1, 0, initial, 999999]) {
      const filter = { resource, location: id, threshold }
      const unrelated = { page: 3, after: 'cursor', days: 60, query: 'orders', items: sample.output.items }
      assert.deepEqual(input({ ...filter, ...unrelated }), filter)
    }
  }
  const requested = input({ ...sample.input, threshold: initial })
  const { output } = sample
  assert.deepEqual(requested, { resource: output.resource, location: output.location, threshold: output.threshold })
  assert.deepEqual([output.page, output.next], [1, 2])
  assert.ok(output.items.every(row => row.tracked && row.location === requested.location &&
    Number.isInteger(row.available) && row.available < requested.threshold))
})

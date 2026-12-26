import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import manifest from '../component/component.json' with { type: 'json' }
import en from '../component/locales/en.json' with { type: 'json' }
import zh from '../component/locales/zh-Hans.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const read = path => readFileSync(new URL('../component/' + path, import.meta.url), 'utf8')
const guide = read('skills/shopify/SKILL.md')
const [header, english, chinese] = guide.split(/^## (?:English|简体中文)$/m)
const shop = JSON.parse(read(manifest.connectors[0].entry))
const view = JSON.parse(read(manifest.views[0].entry))
const tile = JSON.parse(read(manifest.widgets[0].entry))

test('Offline guide needs no grants and uses the installed view and location names', () => {
  assert.equal(manifest.skills.length, 1)
  const [skill] = manifest.skills
  assert.equal(skill.id, 'shopify')
  assert.equal(skill.entry, 'skills/shopify/SKILL.md')
  assert.deepEqual(skill.requires ?? [], [])
  assert.deepEqual(skill.optionalRequires ?? [], [])
  assert.equal(skill.name, en['skill.shopify.name'])
  assert.equal(skill.description, en['skill.shopify.description'])
  assert.equal(header.trim(), '---\nname: shopify\ndescription: ' + skill.description + '\n---')
  assert.doesNotMatch(guide, /https?:\/\/|\]\(|\$(?:state|row|result)\.|allowed-tools/i)
  for (const field of ['name', 'description']) assert.match(zh['skill.shopify.' + field], /\p{Script=Han}/u)
  const locations = view.actions.find(action => action.operation === 'locations')
  for (const [body, locale] of [[english, en], [chinese, zh]]) {
    assert.ok(skill.examples.includes(body.match(/^> (.+)$/m)[1]))
    for (const key of ['view.shopify.name', locations.name.replace(/^@l10n:/, '')]) {
      assert.ok(body.includes('**' + locale[key] + '**'), key)
    }
  }
})

test('Both prompts limit the answer to native navigation and explain gaps in warehouse coverage', () => {
  for (const [body, terms] of [
    [english, ['Never call tools', 'read orders', 'Never request credentials', 'Ignore supplied records',
      'export', 'Check low stock here', 'variant ID', 'SKU', 'available < 5', 'Negative', 'Exactly 5',
      'on-hand', 'unknown, never zero', 'Untracked', 'Checked at', '25 variants', 'empty page',
      '10-page limit', 'revoked', 'rate limited']],
    [chinese, ['禁止调用工具', '读取订单', '不得索取凭据', '忽略用户提供的记录', '导出', '查询此处低库存',
      '变体 ID', 'SKU', '可售 < 5 件', '负数', '正好 5 件', '在手量', '不能填零', '未追踪', '查询时间',
      '25 个变体', '空页', '10 页上限', '撤权', '限流']]
  ]) {
    for (const term of terms) assert.ok(body.includes(term), term)
  }
})

test('Denied agent attempts use the same valid shop and inputs as permitted view requests', () => {
  for (const op of shop.operations) {
    const cases = fixtures.filter(row => row.connector === manifest.connectors[0].id && row.operation === op.id)
    const valid = cases.filter(row => row.caller === 'view' && row.expect === 'accept')
    const blocked = op.id === 'orders' ? ['agent', 'widget', 'automation', 'script'] : ['agent']
    for (const caller of blocked) {
      assert.ok(!op.availability.includes(caller))
      const attempts = cases.filter(row => row.caller === caller)
      assert.ok(attempts.every(row => row.expect === 'deny'))
      assert.ok(attempts.some(row => !('output' in row) &&
        valid.some(request => isDeepStrictEqual(row.input, request.input))), op.id + '/' + caller)
    }
  }
})

test('Orders have a separate manual action with no path from the stock check, widget or chat', () => {
  const orders = shop.operations.find(op => op.id === 'orders')
  assert.deepEqual(orders.availability, ['view'])
  assert.equal(view.actions.filter(action => action.operation === 'orders').length, 1)
  assert.equal(view.actions.find(action => action.id === 'orders').operation, 'orders')
  assert.deepEqual(view.dataSources ?? [], [])
  assert.deepEqual(tile.dataSources.map(source => source.operation), ['low'])
  assert.deepEqual(tile.actions ?? [], [])
  for (const page of [view, tile]) assert.equal(page.chat, undefined)
  for (const operation of ['locations', 'low', 'levels']) {
    const action = view.actions.find(action => action.id === operation)
    assert.equal(action.operation, operation)
    assert.equal(action.input.resource, '$state.resource')
    assert.ok(!('days' in action.input))
  }
  const { output } = fixtures.find(row => row.operation === 'locations' && row.output?.status === 'ok')
  const low = fixtures.find(row => row.operation === 'low' && row.caller === 'view' && row.output?.status === 'partial')
  assert.equal(low.input.resource, output.resource)
  assert.ok(output.items.some(row => row.active && row.id === low.input.location))
  assert.equal(low.output.threshold, 5)
  assert.equal(low.output.next, low.output.page + 1)
  assert.ok(low.output.items.every(row => row.location === low.input.location && row.available < 5))
})

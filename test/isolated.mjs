// Only a synthetic workspace and a paired loopback debug host. No service calls or real accounts.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const { AIDES_COMPONENT_CLI: cli, AIDES_DEBUG_SERVER: server } = process.env
const zip = process.argv[2]
assert(zip && isAbsolute(cli) && isAbsolute(server))
const { manageRequest, checkInstallation, planWidgetPlacement, checkWidgetPlacement } =
  await import(new URL('./lib/isolated.mts', pathToFileURL(cli)))
const run = (...args) => JSON.parse(execFileSync(process.execPath, [cli, ...args]))
assert.equal(run('verify', zip, zip + '.sha256').ok, true)
const { manifest, hostRequirements } = run('inspect', zip)
assert.equal(manifest.id, 'shopify')
assert.deepEqual(hostRequirements, { service: 1, ecosystemServices: 2, serviceGroups: 1, widgetPresentation: 1 })

const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = listener.address().port
listener.close()
await once(listener, 'close')
const home = realpathSync(mkdtempSync(join(tmpdir(), 'shopify-check-')))
const data = join(home, 'workspace')
const env = {
  PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home, TMPDIR: home,
  AIDES_DATA_DIR: data, AIDES_TEST_COMPONENT_ROOT: data, AIDES_MODEL_CACHE_DIR: join(home, 'models'),
  AIDES_HOST: '127.0.0.1', AIDES_PORT: String(port)
}
const child = spawn(server, ['serve'], { cwd: home, env, stdio: 'ignore' })
const stopped = once(child, 'exit').catch(() => {})
const interrupt = () => child.kill('SIGTERM')
process.once('SIGINT', interrupt)
process.once('SIGTERM', interrupt)
let token
async function call(route, body, denied = false) {
  const reply = await fetch('http://127.0.0.1:' + port + '/api/v1/' + route, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const context = [route, body?.action, reply.status].join(' ')
  if (denied) {
    assert.ok([400, 403, 409, 422].includes(reply.status), context)
    return reply.status
  }
  assert.ok(reply.ok, context)
  return reply.json()
}

try {
  for (let i = 0; ; i++) {
    assert(i < 100 && child.pid && child.exitCode === null && child.signalCode === null)
    if (await call('health').then(v => v.status === 'ok', () => false)) break
    await delay(100)
  }
  const code = execFileSync(server, ['invite'], { env, cwd: home, encoding: 'utf8' }).trim()
  token = (await call('pair', { name: 'Shopify offline test', code })).token
  assert(token)
  const area = randomUUID().toUpperCase()
  await call('areas', { name: 'Synthetic inventory', icon: 'book', id: area })
  const api = (action, fields, denied) =>
    call('components/manage', manageRequest(action, fields, hostRequirements), denied)
  const catalog = () => api('catalog', { area, localeCapability: 3 })
  const change = async (action, fields, denied) => api(action, { revision: (await catalog()).revision, ...fields }, denied)
  const initial = await catalog()
  const { workspaceID } = initial
  assert.equal(initial.installations.length, 0)
  const install = manageRequest('install', { revision: initial.revision, zip: readFileSync(zip).toString('base64') }, hostRequirements)
  const legacy = structuredClone(install)
  delete legacy.hostCapabilities.serviceGroups
  const incompatible = await call('components/manage', legacy, true)
  assert.equal((await catalog()).installations.length, 0)
  const { installation, generation } = await call('components/manage', install)
  checkInstallation(await catalog(), hostRequirements, installation, generation)
  const membership = { area, installation, generation, workspaceID }
  await change('join', membership)
  const entry = 'shopify'
  const [installed] = (await catalog()).installations
  const local = file => JSON.parse(readFileSync(new URL('../component/' + file + '.json', import.meta.url)))
  const { size, widgetPresentation } = local('widgets/shopify')
  assert.deepEqual(installed.widgetTemplates, { shopify: { size, widgetPresentation } })
  assert.deepEqual(installed.languages, ['en', 'zh-Hans'])
  for (const lang of installed.languages) {
    const messages = local('locales/' + lang)
    for (const key of ['connector.shopify.resourceHint', 'connector.shopify.name',
      'skill.shopify.name', 'widget.shopify.name', 'view.shopify.name']) {
      assert.equal(installed.locales[lang][key], messages[key])
    }
    for (const row of widgetPresentation.sample.rows) {
      for (const ref of [row.title, row.value]) {
        const key = ref.slice('@l10n:'.length)
        assert.equal(installed.locales[lang][key], messages[key])
      }
    }
    assert.equal(installed.locales[lang]['page.action.orders'], undefined)
  }
  const consent = installed.connectors.shopify.purposeUses
  const operations = ['products', 'variants', 'inventory', 'locations', 'levels', 'low', 'orders']
  assert.deepEqual(Object.keys(consent).sort(), operations.toSorted())
  for (const op of operations) assert.deepEqual(consent[op], ['display'])
  const auth = await api('oauthProfiles', { workspaceID, installation, entry })
  assert.ok(['missingReview', 'untrustedComponent', 'unregistered'].includes(auth.availability))
  assert.equal(auth.manualScopes?.length ?? 0, 0)
  assert.ok(!auth.profiles.some(profile => profile.declaration === entry || profile.origin === 'https://shopify.invalid'))
  const resource = 'a.myshopify.com'
  const binding = { area, installation, enabled: true, kind: 'connector', entry,
    operations, resources: [resource], dataPurposes: ['display'] }
  const unbound = await change('bind', { binding: { ...binding, connection: randomUUID().toUpperCase() } }, true)
  assert.equal(unbound, 403)
  assert.deepEqual((await catalog()).bindings, [])
  await change('bind', { binding })
  const [connector] = (await catalog()).bindings
  assert.equal(connector.kind, 'connector')
  assert.ok(!connector.connection)
  assert.deepEqual(connector.operations.toSorted(), operations.toSorted())
  const shared = { area, installation, entry, enabled: true, connector: connector.id }
  const configuration = { resource, location: '9007199254740993', threshold: -2 }
  const widget = { ...shared, kind: 'widget', configuration }
  const invalid = []
  for (const patch of [{ threshold: 1000000 }, { threshold: '5' }, { location: '' }, { days: 1 }]) {
    invalid.push(await change('bind', { binding: { ...widget, configuration: { ...configuration, ...patch } } }, true))
  }
  assert.deepEqual((await catalog()).bindings.map(row => row.kind), ['connector'])
  await change('bind', { binding: { ...shared, kind: 'view' } })
  await change('bind', { binding: widget })
  let active = await catalog()
  const bound = active.bindings.find(row => row.kind === 'widget')
  const placement = planWidgetPlacement(active, bound, randomUUID().toUpperCase())
  if (placement) {
    const scope = { area, binding: bound.id, version: bound.version, presentationVersion: 4 }
    assert.equal(await api('page', scope, true), 403)
    const receipt = await api('widgetLayout', placement)
    active = await catalog()
    checkWidgetPlacement(active, placement, receipt)
  }
  const [pkg] = active.installations
  assert.notEqual(pkg.localeStamp, installed.localeStamp)
  for (const lang of installed.languages) {
    const messages = local('locales/' + lang)
    for (const key of ['page.action.orders', 'page.help.stock', 'tile.check', 'tile.thresholdHint']) {
      assert.equal(pkg.locales[lang][key], messages[key])
    }
  }
  const denials = []
  for (const kind of ['widget', 'view']) {
    const surface = active.bindings.find(row => row.kind === kind)
    if (kind === 'widget') assert.deepEqual(surface.configuration, configuration)
    const scope = { area, binding: surface.id, version: surface.version, presentationVersion: 4 }
    const expected = local(kind + 's/shopify')
    if (kind === 'widget') delete expected.widgetPresentation
    assert.deepEqual((await api('page', scope)).page, expected)
    for (const operation of ['orders', 'low', 'products']) {
      const input = operation === 'low' ? configuration : operation === 'orders' ? { resource, days: 60 } : { resource }
      const status = await api('invoke', { ...scope, operation, source: operation, input,
        readOnly: kind === 'widget', timeZone: 'UTC', requestID: randomUUID(), locale: 'zh-Hans' }, true)
      assert.equal(status, 403)
      denials.push(kind + '/' + operation)
    }
    await change('remove', { binding: surface.id })
    assert.equal(await api('page', scope, true), 403)
  }
  const [closed] = (await catalog()).installations
  assert.notEqual(closed.localeStamp, pkg.localeStamp)
  for (const lang of installed.languages) {
    assert.equal(closed.locales[lang]['page.action.orders'], undefined)
    assert.equal(closed.locales[lang]['tile.check'], undefined)
  }
  await change('remove', { binding: connector.id })
  await change('bind', { binding: { area, installation, kind: 'skill', entry, enabled: true } })
  assert.deepEqual((await catalog()).bindings.map(row => row.kind), ['skill'])
  console.log({ languages: installed.languages, placedWidget: Boolean(placement), invalid, denials, standaloneGuide: true })
  await change('leave', membership)
  await change('uninstall', { installation })
  const final = await catalog()
  assert.deepEqual(final.bindings, [])
  assert.deepEqual(final.installations, [])
  console.log({ entry, incompatible, availability: auth.availability, displayOnly: operations.length,
    unbound, remainingBindings: 0, remainingInstallations: 0 })
} finally {
  if (child.exitCode === null && child.signalCode === null && child.pid) {
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
    await stopped
    clearTimeout(timer)
  }
  rmSync(home, { recursive: true, force: true })
}

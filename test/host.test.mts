import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply as applyHost, createHostSceneRegistry, inject as hostInject } from '../index.js'
import { apply as applyChat, inject as chatInject } from '../lib/chat.js'
import { apply as applyFile, inject as fileInject } from '../lib/file.js'
import { apply as applyMarkdown, inject as markdownInject } from '../lib/markdown.js'
import { parseScenesPayload, SCENE_CHAT, SCENE_FILE, SCENE_MARKDOWN, SCENES_PATH } from '../lib/protocol.js'

test('declares expected Host inject dependencies for root and scene subpath rows', () => {
  assert.deepEqual(hostInject, ['connection'])
  assert.deepEqual(chatInject, ['dshMermaidRenderHost'])
  assert.deepEqual(fileInject, ['dshMermaidRenderHost'])
  assert.deepEqual(markdownInject, ['dshMermaidRenderHost'])
})

test('parseScenesPayload accepts deduplicated strings and rejects malformed inputs', () => {
  assert.deepEqual(parseScenesPayload({ scenes: ['chat', 'chat', ' preview '] }), ['chat', 'preview'])
  assert.deepEqual(parseScenesPayload({ scenes: [''] }), [])
  assert.equal(parseScenesPayload(null), null)
  assert.equal(parseScenesPayload([]), null)
  assert.equal(parseScenesPayload({}), null)
  assert.equal(parseScenesPayload({ scenes: 'chat' }), null)
  assert.equal(parseScenesPayload({ scenes: ['chat', 123] }), null)
})

test('Host registry ref-counts concurrent activations and serves live scene list over authenticated route', async () => {
  const registry = createHostSceneRegistry()
  const off1 = registry.activate('chat')
  const off2 = registry.activate('chat')
  const offBlank = registry.activate('   ')
  assert.deepEqual(registry.list(), ['chat'])

  // First disposal keeps scene active while a second overlapping fiber holds it (HMR safety).
  off1()
  off1()
  assert.deepEqual(registry.list(), ['chat'])

  off2()
  offBlank()
  assert.deepEqual(registry.list(), [])

  // Wire root Host + subpath chat row with minimal fake Cordis contexts.
  const provided = new Map<string, unknown>()
  const routes = new Map<string, {
    path: string
    methods: string[]
    fetch: (request: Request) => Promise<Response>
  }>()
  const hostDisposers: Array<() => unknown> = []

  const hostCtx = {
    provide(name: string, value: unknown) {
      provided.set(name, value)
      return () => { provided.delete(name) }
    },
    effect(fn: () => () => unknown) {
      const dispose = fn()
      hostDisposers.push(dispose)
      return dispose
    },
    connection: {
      fetch: {
        register(route: { path: string; methods: string[]; fetch: (request: Request) => Promise<Response> }) {
          routes.set(route.path, route)
          return async () => { routes.delete(route.path) }
        },
      },
    },
  }

  applyHost(hostCtx as never)
  assert.ok(provided.has('dshMermaidRenderHost'))
  const route = routes.get(SCENES_PATH)
  assert.ok(route)
  assert.deepEqual(route.methods, ['GET'])

  const readScenes = async () => {
    const res = await route.fetch(new Request(`http://localhost${SCENES_PATH}`))
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    return (await res.json()) as { scenes: string[] }
  }

  assert.deepEqual(await readScenes(), { scenes: [] })

  // Mount subpath chat and file rows independently.
  const chatDisposers: Array<() => void> = []
  applyChat({
    dshMermaidRenderHost: provided.get('dshMermaidRenderHost'),
    effect(fn: () => () => void) {
      const dispose = fn()
      chatDisposers.push(dispose)
      return dispose
    },
  } as never)

  assert.deepEqual(await readScenes(), { scenes: [SCENE_CHAT] })

  const fileDisposers: Array<() => void> = []
  applyFile({
    dshMermaidRenderHost: provided.get('dshMermaidRenderHost'),
    effect(fn: () => () => void) {
      const dispose = fn()
      fileDisposers.push(dispose)
      return dispose
    },
  } as never)

  assert.deepEqual(await readScenes(), { scenes: [SCENE_CHAT, SCENE_FILE] })

  const mdDisposers: Array<() => void> = []
  applyMarkdown({
    dshMermaidRenderHost: provided.get('dshMermaidRenderHost'),
    effect(fn: () => () => void) {
      const dispose = fn()
      mdDisposers.push(dispose)
      return dispose
    },
  } as never)

  assert.deepEqual(await readScenes(), { scenes: [SCENE_CHAT, SCENE_FILE, SCENE_MARKDOWN] })

  // Toggling chat row off removes 'chat' immediately while file and markdown rows stay live.
  for (const dispose of chatDisposers) dispose()
  assert.deepEqual(await readScenes(), { scenes: [SCENE_FILE, SCENE_MARKDOWN] })

  // Toggling file and markdown rows off clears all active scenes while root route remains live.
  for (const dispose of fileDisposers) dispose()
  assert.deepEqual(await readScenes(), { scenes: [SCENE_MARKDOWN] })
  for (const dispose of mdDisposers) dispose()
  assert.deepEqual(await readScenes(), { scenes: [] })

  // Unloading root Host unregisters the route.
  for (const dispose of hostDisposers) await dispose()
  assert.equal(routes.size, 0)
})

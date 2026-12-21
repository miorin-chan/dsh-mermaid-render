import assert from 'node:assert/strict'
import { test } from 'node:test'

/** Capture both root client registration and the package-local Pele chunk registration. */
const registrations: Array<{
  id: string
  chunk?: string
  factory: (req: ((name: string) => unknown) & { async?: (specifier: string) => Promise<unknown> }) => Record<string, unknown>
}> = []

;(globalThis as { window?: unknown }).window = {
  __ModuleLoader__: {
    load(entry: (typeof registrations)[number]) {
      registrations.push(entry)
    },
  },
}

await import('../client.js')
await import('../client.pele.js')

const rootEntry = registrations.find((entry) => entry.chunk === undefined)
const peleEntry = registrations.find((entry) => entry.chunk === 'client.pele.js')

assert.ok(rootEntry, 'client.js registers root entry')
assert.equal(rootEntry.id, '@miorin/dsh-mermaid-render')
assert.ok(peleEntry, 'client.pele.js registers package-local chunk')
assert.equal(peleEntry.id, '@miorin/dsh-mermaid-render')

/** Minimal React & DSH primitive stubs for deterministic headless testing. */
const react = {
  createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({
    type,
    props: props ?? {},
    children: children.flat(),
  }),
  useCallback: <T,>(fn: T) => fn,
  useEffect: () => {},
  useMemo: <T,>(fn: () => T) => fn(),
  useRef: <T,>(current: T) => ({ current }),
  useState: <T,>(initial: T | (() => T)) => [typeof initial === 'function' ? (initial as () => T)() : initial, () => {}],
  useSyncExternalStore: (subscribe: (fn: () => void) => () => void, getSnapshot: () => unknown) => {
    const off = subscribe(() => {})
    off()
    return getSnapshot()
  },
}
const jsx = (type: unknown, props: Record<string, unknown>) => react.createElement(type, props)
const jsxRuntime = { jsx, jsxs: jsx, Fragment: 'fragment' }
const IconStub = (props: Record<string, unknown>) => react.createElement('svg', props)
const primitives = {
  IconCheckOutlineRegular: IconStub,
  IconCopyOutlineRegular: IconStub,
  IconDownloadOutlineRegular: IconStub,
  IconEyeOutlineRegular: IconStub,
  IconFullscreenOutlineRegular: IconStub,
  IconPlusOutlineRegular: IconStub,
  IconRefreshOutlineRegular: IconStub,
  IconWarningOutlineRegular: IconStub,
  Menu: (props: Record<string, unknown>) => react.createElement('div', props, props.anchor),
  Modal: (props: Record<string, unknown>) => react.createElement('div', props, props.children),
  Tooltip: ({ children }: { children: unknown }) => children,
  useClipboardCopy: () => ({ copied: false, onCopy: () => {} }),
  writeClipboard: async () => {},
}

let chunkLoadCount = 0
const peleExports = peleEntry.factory((name) => {
  throw new Error(`unexpected pele chunk require(${name})`)
})

const clientRequire = Object.assign(
  (name: string) => {
    if (name === 'react') return react
    if (name === 'react/jsx-runtime') return jsxRuntime
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return primitives
    throw new Error(`unexpected require(${name})`)
  },
  {
    async: async (specifier: string) => {
      assert.equal(specifier, './client.pele.js')
      chunkLoadCount += 1
      return peleExports
    },
  },
)

const plugin = rootEntry.factory(clientRequire) as {
  inject: string[]
  apply: (ctx: unknown) => void
  __test: {
    createMermaidRenderService: (opts: {
      loadChunk?: () => Promise<typeof peleExports>
      createCard: (svc: unknown) => () => null
    }) => {
      ready: boolean
      ensureReady: () => Promise<void>
      detectType: (code: string) => Promise<string | null>
      supports: (code: string) => Promise<boolean>
      render: (code: string, opts?: Record<string, unknown>) => Promise<{
        svg: string; width: number; height: number; type: string; mermaidType: string
      }>
      exportSvg: (source: string) => Promise<string>
    }
    inlineThemeVariables: (svg: string, vars: Record<string, string>) => string
    parseFenceTitle: (meta: string | undefined) => string | undefined
    parseSvgDimensions: (svg: string) => { width: number; height: number }
    resolveCssValue: (raw: string, readVar: (name: string) => string) => string
    toMermaidRenderError: (err: unknown, fallback?: string) => {
      code: string; message: string; line?: number; snippet?: string
    }
  }
}

test('declares required Client services without coupling to optional Host routes', () => {
  assert.deepEqual([...plugin.inject].sort(), ['locale', 'remote', 'slots'])
})

test('lazy-loads client.pele.js on first diagram render, caches output, and blocks unsafe links/images/styles', async () => {
  let loads = 0
  const service = plugin.__test.createMermaidRenderService({
    loadChunk: async () => {
      loads += 1
      return peleExports
    },
    createCard: () => () => null,
  })

  assert.equal(service.ready, false)
  assert.equal(loads, 0)

  const diagram = `%%{init: {"themeCSS": "@import url(https://evil.example/a.css);"}}%%
flowchart LR
  A[用户请求] -->|验证| B{是否有效？}
  B -->|有效| C["渲染结果<br/><b>安全</b><img src=x onerror=alert(1)>"]
  click C "https://evil.example/leak"
  click B "javascript:alert(1)"`

  assert.equal(await service.detectType(diagram), 'flowchart')
  assert.equal(await service.supports(diagram), true)
  assert.equal(service.ready, true)
  assert.equal(loads, 1)

  const first = await service.render(diagram)
  const second = await service.render(diagram)
  assert.equal(first, second, 'identical diagram hits LRU cache')
  assert.equal(first.type, 'flowchart')
  assert.ok(first.svg.startsWith('<svg '))
  assert.ok(first.svg.includes('用户请求'))
  assert.equal(first.svg.includes('evil.example'), false)
  assert.equal(first.svg.includes('javascript:'), false)
  assert.equal(first.svg.includes('<script'), false)
  assert.equal(first.svg.includes('<a '), false)
  assert.equal(first.svg.includes('<img'), false)
  assert.equal(first.svg.includes('<image'), false)

  // Syntax error returns structured MermaidRenderError with line info.
  await assert.rejects(
    () => service.render('flowchart LR\n  A --> --> B'),
    (error: { code: string; message: string; line?: number }) => {
      assert.equal(error.code, 'syntax')
      assert.ok(error.message.length > 0)
      assert.equal(error.line, 2)
      return true
    },
  )

  // Unsupported input returns unsupported-diagram error.
  await assert.rejects(
    () => service.render('not a mermaid diagram at all'),
    (error: { code: string }) => error.code === 'unsupported-diagram',
  )
})

test('theme helpers recursively expand CSS variables, inline them onto SVG, and parse titles/dimensions', () => {
  const vars: Record<string, string> = {
    '--pele-bg': 'var(--dsw-alias-markdown-code-block)',
    '--dsw-alias-markdown-code-block': '#181a20',
    '--pele-fg': 'var(--missing-var, #eceff4)',
  }
  const readVar = (name: string) => vars[name] ?? ''
  assert.equal(plugin.__test.resolveCssValue(vars['--pele-bg'], readVar), '#181a20')
  assert.equal(plugin.__test.resolveCssValue(vars['--pele-fg'], readVar), '#eceff4')

  const svg = '<svg class="pele" viewBox="0 0 320 180" width="320" height="180" style="color:var(--_fg)"><rect/></svg>'
  const inlined = plugin.__test.inlineThemeVariables(svg, { '--pele-bg': '#181a20', '--pele-fg': '#eceff4' })
  assert.ok(inlined.includes('style="--pele-bg:#181a20;--pele-fg:#eceff4;color:var(--_fg)"'))
  assert.deepEqual(plugin.__test.parseSvgDimensions(svg), { width: 320, height: 180 })
  assert.deepEqual(plugin.__test.parseSvgDimensions('<svg viewBox="0 0 640 240"></svg>'), { width: 640, height: 240 })
  assert.deepEqual(plugin.__test.parseSvgDimensions('<svg viewBox="-12 -8 500 220"></svg>'), { width: 500, height: 220 })

  assert.equal(plugin.__test.parseFenceTitle('title="Auth flow"'), 'Auth flow')
  assert.equal(plugin.__test.parseFenceTitle("title='State machine'"), 'State machine')
  assert.equal(plugin.__test.parseFenceTitle('System architecture'), 'System architecture')
  assert.equal(plugin.__test.parseFenceTitle('   '), undefined)
  assert.equal(plugin.__test.parseFenceTitle(undefined), undefined)
})

test('registers service, hot-toggles chat fence layers on plugin-manager/changed, and cleans up completely', async () => {
  const effects: Array<() => void> = []
  const provided = new Map<string, unknown>()
  const locales = new Map<string, Record<string, unknown>>()
  const slots = new Map<string, { key: string; id: string; component: (props: Record<string, unknown>) => unknown }>()
  const styles: Array<{ dataset: Record<string, string>; textContent: string; removed: boolean; remove: () => void }> = []
  const listeners = new Map<string, Set<() => void>>()

  const emit = (event: string) => {
    for (const fn of listeners.get(event) ?? []) fn()
  }
  const on = (event: string, fn: () => void) => {
    let set = listeners.get(event)
    if (!set) listeners.set(event, (set = new Set()))
    set.add(fn)
    return () => { set?.delete(fn) }
  }

  let hostScenes: string[] = ['chat']
  const transportGlobal = globalThis as { __DSH_TRANSPORT__?: unknown; document?: unknown }
  const prevTransport = transportGlobal.__DSH_TRANSPORT__
  const prevDocument = transportGlobal.document

  transportGlobal.__DSH_TRANSPORT__ = {
    fetch: async (url: string) => {
      assert.equal(url, '/api/dsh-mermaid-render.scenes')
      return Response.json({ scenes: hostScenes })
    },
  }
  transportGlobal.document = {
    createElement: () => ({
      dataset: {} as Record<string, string>,
      textContent: '',
      removed: false,
      remove() { this.removed = true },
    }),
    head: {
      appendChild: (el: (typeof styles)[number]) => { styles.push(el) },
    },
  }

  try {
    const ctx = {
      effect(fn: () => () => void) {
        const dispose = fn()
        effects.push(dispose)
        return dispose
      },
      provide(name: string, value: unknown) {
        provided.set(name, value)
        effects.push(() => { provided.delete(name) })
        return () => { provided.delete(name) }
      },
      on,
      remote: { $on: on },
      locale: {
        register(ns: string, dict: Record<string, unknown>) {
          locales.set(ns, dict)
          return () => { locales.delete(ns) }
        },
        bind: (ns: string) => (key: string) => {
          const dict = locales.get(ns) as { en?: Record<string, string> } | undefined
          return dict?.en?.[key] ?? key
        },
        subscribe: () => () => {},
        getSnapshot: () => ({ active: 'en' }),
      },
      slots: {
        inject: (_name: string, callback: () => () => void) => callback(),
        register(opts: { name: string; key: string; id: string }, component: (props: Record<string, unknown>) => unknown) {
          const slotKey = `${opts.name}:${opts.key}`
          slots.set(slotKey, { key: opts.key, id: opts.id, component })
          return () => { slots.delete(slotKey) }
        },
      },
    }

    const loadsBefore = chunkLoadCount
    plugin.apply(ctx)
    // Wait for initial microtask fetch of /api/dsh-mermaid-render.scenes.
    await new Promise((r) => setTimeout(r, 10))

    assert.equal(chunkLoadCount, loadsBefore, 'Pele chunk is NOT loaded during boot')
    assert.ok(provided.has('dshMermaidRender'), 'client service is provided')
    assert.equal(styles.length, 1)
    assert.equal(Object.keys(locales.get('dsh-mermaid-render') ?? {}).length, 8)
    assert.ok(slots.has('conversation.chat.markdown.fence:mermaid'))
    assert.ok(slots.has('conversation.chat.markdown.fence:mmd'))

    // While streaming, the fence layer passes straight through to native children.
    const layer = slots.get('conversation.chat.markdown.fence:mermaid')!.component
    const fallbackChild = { type: 'native-code-block' }
    const streamingOut = layer({
      lang: 'mermaid',
      code: 'flowchart LR\n  A -->',
      streaming: true,
      children: fallbackChild,
    }) as { type: (p: Record<string, unknown>) => unknown; props: Record<string, unknown> }
    assert.equal(streamingOut.type(streamingOut.props), fallbackChild)

    // Calling the service triggers lazy chunk load via require.async('./client.pele.js').
    const svc = provided.get('dshMermaidRender') as { render: (code: string) => Promise<{ svg: string }> }
    const rendered = await svc.render('flowchart LR\n  A --> B')
    assert.equal(chunkLoadCount, loadsBefore + 1)
    assert.ok(rendered.svg.includes('<svg '))

    // Toggling off the chat subpath row removes chat fence slots immediately without unloading the service.
    hostScenes = []
    emit('plugin-manager/changed')
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(slots.size, 0)
    assert.ok(provided.has('dshMermaidRender'), 'root service stays active when chat row is disabled')

    // Re-enabling the chat row after connection/reset restores both fence keys.
    hostScenes = ['chat']
    emit('connection/reset')
    await new Promise((r) => setTimeout(r, 10))
    assert.ok(slots.has('conversation.chat.markdown.fence:mermaid'))
    assert.ok(slots.has('conversation.chat.markdown.fence:mmd'))

    // Unloading the root plugin releases every resource cleanly.
    for (const dispose of effects) dispose()
    assert.equal(provided.size, 0)
    assert.equal(slots.size, 0)
    assert.equal(locales.size, 0)
    assert.equal(styles[0].removed, true)
  } finally {
    transportGlobal.__DSH_TRANSPORT__ = prevTransport
    transportGlobal.document = prevDocument
  }
})

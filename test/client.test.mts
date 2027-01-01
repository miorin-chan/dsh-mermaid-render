import assert from 'node:assert/strict'
import { test } from 'node:test'
import React from 'react'
import {
  assertEightLocaleParity,
  createTestContext,
  createTestPrimitives,
  installDomEnvironment,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import type { MermaidRenderService } from '../src/client/types.js'

const clientUrl = new URL('../client.js', import.meta.url)

interface MermaidClientPlugin {
  inject: string[]
  apply: (ctx: unknown) => void
  __test: {
    applyMaxHeightAspect: (container: unknown, result: { width: number; height: number }) => boolean
    createMermaidRenderService: (opts: {
      loadChunk?: () => Promise<unknown>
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
    decodeUtf8Bytes: (data: Uint8Array | ArrayBuffer) => string | null
    inlineThemeVariables: (svg: string, vars: Record<string, string>) => string
    parseFenceTitle: (meta: string | undefined) => string | undefined
    parseSvgDimensions: (svg: string) => { width: number; height: number }
    resolveCssValue: (raw: string, readVar: (name: string) => string) => string
    resolveMarkdownImageUrl: (base: string, docPath: string | undefined, dest: string, resourceAddress?: string) => string | undefined
    splitFrontmatter: (text: string) => { source: string; body: string } | undefined
    toMermaidRenderError: (err: unknown, fallback?: string) => {
      code: string; message: string; line?: number; snippet?: string
    }
  }
}

function loadMermaidBundle(primitives = createTestPrimitives(React)) {
  return loadClientBundle<MermaidClientPlugin>(clientUrl, {
    expectedId: '@miorin/dsh-mermaid-render',
    primitives,
  })
}

const plugin = loadMermaidBundle().plugin

test('declares required Client services without coupling to optional Host routes', () => {
  assert.deepEqual([...plugin.inject].sort(), ['locale', 'remote', 'slots'])
})

test('lazy-loads client.pele.js on first diagram render, caches output, and blocks unsafe links/images/styles', async () => {
  const loaded = loadMermaidBundle()
  const service = loaded.plugin.__test.createMermaidRenderService({
    createCard: () => () => null,
  })

  assert.equal(service.ready, false)
  assert.deepEqual(loaded.requiredAsyncModules, [])
  assert.deepEqual(loaded.loadedChunks, [])

  const diagram = `%%{init: {"themeCSS": "@import url(https://evil.example/a.css);"}}%%
flowchart LR
  A[用户请求] -->|验证| B{是否有效？}
  B -->|有效| C["渲染结果<br/><b>安全</b><img src=x onerror=alert(1)>"]
  click C "https://evil.example/leak"
  click B "javascript:alert(1)"`

  assert.equal(await service.detectType(diagram), 'flowchart')
  assert.equal(await service.supports(diagram), true)
  assert.equal(service.ready, true)
  assert.deepEqual(loaded.requiredAsyncModules, ['./client.pele.js'])
  assert.deepEqual(loaded.loadedChunks, ['client.pele.js'])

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

  // UTF-8 decoding accepts standard text, strips BOM, and rejects invalid UTF-8 bytes.
  const encoder = new TextEncoder()
  assert.equal(plugin.__test.decodeUtf8Bytes(encoder.encode('flowchart LR\r\n  A --> B')), 'flowchart LR\r\n  A --> B')
  const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...encoder.encode('graph TD\n  A-->B')])
  assert.equal(plugin.__test.decodeUtf8Bytes(withBom), 'graph TD\n  A-->B')
  assert.equal(plugin.__test.decodeUtf8Bytes(new Uint8Array([0xff, 0xfe, 0x00])), null)

  // Frontmatter splitting handles --- / ... fences, CRLF, BOM, and ignores mid-document rules.
  assert.deepEqual(
    plugin.__test.splitFrontmatter('\uFEFF---\r\ntitle: Spec\r\n---\r\n# Heading'),
    { source: 'title: Spec', body: '# Heading' },
  )
  assert.deepEqual(
    plugin.__test.splitFrontmatter('---\nkey: val\n...\nBody'),
    { source: 'key: val', body: 'Body' },
  )
  assert.deepEqual(plugin.__test.splitFrontmatter('---\n---\nBody'), { source: '', body: 'Body' })
  assert.equal(plugin.__test.splitFrontmatter('# Title\n---\nrule'), undefined)

  // Relative image URL resolution accepts local workspace paths and rejects external/malformed URLs.
  assert.equal(
    plugin.__test.resolveMarkdownImageUrl('http://localhost:8080/', '/repo/docs/spec.md', './img/a%20b.png?v=1#top'),
    'http://localhost:8080/api/file?path=%2Frepo%2Fdocs%2F.%2Fimg%2Fa%20b.png',
  )
  assert.equal(
    plugin.__test.resolveMarkdownImageUrl('dsh-app://app/', '/repo/docs/spec.md', '/abs/pic.svg'),
    'dsh-app://app/api/file?path=%2Fabs%2Fpic.svg',
  )
  assert.equal(plugin.__test.resolveMarkdownImageUrl('http://localhost:8080/', '/repo/spec.md', 'https://example.com/a.png'), undefined)
  assert.equal(plugin.__test.resolveMarkdownImageUrl('http://localhost:8080/', undefined, './rel.png'), undefined)
  assert.equal(plugin.__test.resolveMarkdownImageUrl('http://localhost:8080/', '/repo/spec.md', '//unc/share.png'), undefined)
  assert.equal(plugin.__test.resolveMarkdownImageUrl('http://localhost:8080/', '/repo/spec.md', '%E0%A4%A'), undefined)
  assert.equal(plugin.__test.resolveMarkdownImageUrl('file:///tmp/', '/repo/spec.md', './a.png'), undefined)

  // Remote execution-host session file addresses forward sessionId and host query parameters.
  assert.equal(
    plugin.__test.resolveMarkdownImageUrl(
      'http://localhost:8080/',
      '/srv/docs/spec.md',
      './img/chart.png',
      'dsh-resource://file/session/sess%2F1/docs/spec.md?host=ssh%3Abox-1#top',
    ),
    'http://localhost:8080/api/file?path=%2Fsrv%2Fdocs%2F.%2Fimg%2Fchart.png&sessionId=sess%2F1&host=ssh%3Abox-1',
  )
  assert.equal(
    plugin.__test.resolveMarkdownImageUrl(
      'dsh-app://app/',
      '/srv/docs/spec.md',
      '/abs/pic.svg',
      'dsh-resource://file/session/sess-1/docs/spec.md?host=remote-2',
    ),
    'dsh-app://app/api/file?path=%2Fabs%2Fpic.svg&sessionId=sess-1&host=remote-2',
  )
  assert.equal(
    plugin.__test.resolveMarkdownImageUrl(
      'http://localhost:8080/',
      '/repo/docs/spec.md',
      './local.png',
      'dsh-resource://file/session/sess-1/docs/spec.md',
    ),
    'http://localhost:8080/api/file?path=%2Frepo%2Fdocs%2F.%2Flocal.png',
  )
  assert.equal(
    plugin.__test.resolveMarkdownImageUrl(
      'http://localhost:8080/',
      '/repo/docs/spec.md',
      './local.png',
      'dsh-resource://file/absolute/repo/docs/spec.md',
    ),
    'http://localhost:8080/api/file?path=%2Frepo%2Fdocs%2F.%2Flocal.png',
  )
  assert.equal(
    plugin.__test.resolveMarkdownImageUrl(
      'http://localhost:8080/',
      '/repo/docs/spec.md',
      './local.png',
      'dsh-resource://file/session/sess-1/docs/spec.md?host=%E0%A4%A',
    ),
    'http://localhost:8080/api/file?path=%2Frepo%2Fdocs%2F.%2Flocal.png',
  )

  // applyMaxHeightAspect translates --dsh-mmd-max-h into an aspect-preserving max-width on svg.pele.
  const globalWithCs = globalThis as { getComputedStyle?: (el: unknown) => { getPropertyValue(name: string): string } }
  const prevGetComputedStyle = globalWithCs.getComputedStyle
  try {
    let fakeMaxH = '448px'
    globalWithCs.getComputedStyle = () => ({ getPropertyValue: (name: string) => (name === '--dsh-mmd-max-h' ? fakeMaxH : '') })
    const svg = { localName: 'svg', style: { maxWidth: '100%' } }
    assert.equal(plugin.__test.applyMaxHeightAspect({ firstElementChild: svg }, { width: 108, height: 1120 }), true)
    assert.equal(svg.style.maxWidth, `min(100%, calc(var(--dsh-mmd-max-h) * ${108 / 1120}))`)

    // Containers without --dsh-mmd-max-h (e.g. document variant) keep their existing max-width untouched.
    fakeMaxH = ''
    const docSvg = { localName: 'svg', style: { maxWidth: '100%' } }
    assert.equal(plugin.__test.applyMaxHeightAspect({ firstElementChild: docSvg }, { width: 108, height: 1120 }), false)
    assert.equal(docSvg.style.maxWidth, '100%')

    // Zero or negative dimensions are ignored safely.
    fakeMaxH = '448px'
    assert.equal(plugin.__test.applyMaxHeightAspect({ firstElementChild: docSvg }, { width: 0, height: 1120 }), false)
    assert.equal(docSvg.style.maxWidth, '100%')
  } finally {
    globalWithCs.getComputedStyle = prevGetComputedStyle
  }
})

const pngFallback = 'Could not copy. PNG download started.'
for (const [scenario, expected, downloads] of [
  ['copy PNG', 'Copied', 0],
  ['write rejected', pngFallback, 1],
  ['no clipboard', pngFallback, 1],
  ['clipboard access denied', pngFallback, 1],
  ['PNG generation failed', 'Export failed', 0],
  ['download failed', 'Export failed', 1],
  ['copy SVG', 'Copied', 0],
  ['SVG write refused', 'Export failed', 0],
] as const) {
  test(`diagram export feedback - ${scenario}`, async (t) => {
    const dom = installDomEnvironment({ fromUrl: import.meta.url })
    const writeClipboard = t.mock.fn(async () => scenario === 'copy SVG')
    const loaded = loadMermaidBundle(createTestPrimitives(React, { writeClipboard }))
    const roots = loaded.createRootManager()
    const ctx = createTestContext({ activeLocale: 'en' })
    ctx.setService('remote', { $on: ctx.on })
    t.mock.method(globalThis, 'fetch', async () => Response.json({ scenes: [] }))
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'ClipboardItem')
    t.after(() => {
      roots.unmountAll()
      ctx.disposeSync()
      if (previous) Object.defineProperty(globalThis, 'ClipboardItem', previous)
      else Reflect.deleteProperty(globalThis, 'ClipboardItem')
      dom.restore()
    })

    loaded.plugin.apply(ctx)
    const service = ctx.get('dshMermaidRender') as MermaidRenderService
    const png = new Blob(['diagram'], { type: 'image/png' })
    t.mock.method(service, 'mount', async () => ({ result: { svg: '<svg/>' }, destroy() {} }))
    t.mock.method(service, 'exportPng', async () => {
      if (scenario === 'PNG generation failed') throw new Error('Rasterization failed')
      return png
    })
    Object.defineProperty(globalThis, 'ClipboardItem', {
      configurable: true,
      value: class {
        constructor(data: Record<string, Blob>) { this.png = data['image/png'] }
        readonly png: Blob
      },
    })
    const writes: Blob[] = []
    Object.defineProperty(navigator, 'clipboard', {
      get() {
        if (scenario === 'clipboard access denied') throw new Error('Blocked')
        if (scenario === 'no clipboard' || scenario === 'download failed') return undefined
        return {
          async write([item]: { png: Blob }[]) {
            writes.push(item.png)
            if (scenario === 'write rejected') throw new Error('Denied')
          },
        }
      },
    })
    const files: string[] = []
    t.mock.method(dom.window.HTMLAnchorElement.prototype, 'click', function (this: HTMLAnchorElement) {
      files.push(this.download)
      if (scenario === 'download failed') throw new Error('Blocked')
    })

    const { container } = await roots.mountAsync(React.createElement(service.DiagramCard, { code: 'graph TD; A-->B' }))
    const fullscreen = scenario === 'write rejected'
    const click = async (button: HTMLElement | undefined | null) => {
      assert.ok(button)
      await roots.act(async () => button.click())
    }
    await click(container.querySelector(fullscreen ? '[aria-label="Fullscreen"]' : '[aria-label="Export diagram"]'))
    const actions = container.querySelectorAll<HTMLButtonElement>(fullscreen ? '[role="dialog"] button' : '[role="menuitem"]')
    const svg = scenario === 'copy SVG' || scenario === 'SVG write refused'
    const label = svg ? 'Copy SVG markup' : 'Copy PNG image'
    await click([...actions].find(button => button.textContent === label))
    assert.equal(writeClipboard.mock.callCount(), svg ? 1 : 0)
    assert.deepEqual(files, downloads ? ['diagram.png'] : [])
    assert.deepEqual(writes, scenario === 'copy PNG' || scenario === 'write rejected' ? [png] : [])
    assert.equal(container.querySelector('[role="status"]')?.textContent, expected)
  })
}

test('registers service, hot-toggles chat, file, and markdown scenes on plugin-manager/changed, and cleans up completely', async () => {
  const dom = installDomEnvironment({ fromUrl: import.meta.url, url: 'http://localhost:8080/' })
  // Use Pele's non-canvas text measurement in jsdom.
  dom.window.HTMLCanvasElement.prototype.getContext = () => null
  let source: string | undefined
  let delegate: {
    renderCode(fence: unknown): React.ReactElement<Record<string, unknown>>
    children: React.ReactElement<{ text: string; streaming: boolean; pathImages: { resolve(p: string): string | undefined } }>
  }
  const primitives = createTestPrimitives(React, {
    useClipboardCopy(code: string) { source = code; return { copied: false, onCopy() {} } },
    MarkdownDelegateProvider(props: typeof delegate) { delegate = props; return null },
  })
  const loaded = loadMermaidBundle(primitives)
  const roots = loaded.createRootManager()
  const documentPreviews = new Map<string, {
    id: string
    extensions: readonly string[]
    title: () => string
    loading: string
    wrap: boolean
  }>()
  let hostScenes: string[] = ['chat', 'file', 'markdown']
  const transportGlobal = globalThis as { __DSH_TRANSPORT__?: unknown }
  const prevTransport = transportGlobal.__DSH_TRANSPORT__

  transportGlobal.__DSH_TRANSPORT__ = {
    fetch: async (url: string) => {
      assert.equal(url, '/api/dsh-mermaid-render.scenes')
      return Response.json({ scenes: hostScenes })
    },
  }
  const previewRegistry = {
    register(def: { id: string; extensions: readonly string[]; title: () => string; loading: string; wrap: boolean }) {
      documentPreviews.set(def.id, def)
      return () => { documentPreviews.delete(def.id) }
    },
  }

  const ctx = createTestContext({
    activeLocale: 'en',
    services: {
      documentPreviews: previewRegistry,
    },
  })
  ctx.setService('remote', { $on: ctx.on })
  // Test-kit 0.1.1 returns a disposer function from ctx.inject, while Cordis returns a ForkScope with .dispose().
  const pluginCtx = Object.create(ctx, {
    inject: {
      value(deps: Parameters<typeof ctx.inject>[0], callback: Parameters<typeof ctx.inject>[1]) {
        const dispose = ctx.inject(deps, callback)
        return { dispose }
      },
    },
  })

  const findSlot = (name: string, key: string) =>
    ctx.slots.entries(name).find((entry) => entry.options.key === key)

  try {
    loaded.plugin.apply(pluginCtx)
    // Wait for initial microtask fetch of /api/dsh-mermaid-render.scenes.
    await new Promise((r) => setTimeout(r, 10))

    assert.deepEqual(loaded.requiredAsyncModules, [], 'Pele chunk is NOT loaded during boot')
    assert.deepEqual(loaded.loadedChunks, [], 'Pele chunk is NOT loaded during boot')
    assert.ok(ctx.get('dshMermaidRender'), 'client service is provided')
    const styles = document.head.querySelectorAll('style')
    assert.equal(styles.length, 1)
    assertEightLocaleParity(ctx.locale.getNamespace('dsh-mermaid-render'))
    assert.ok(findSlot('conversation.chat.markdown.fence', 'mermaid'))
    assert.ok(findSlot('conversation.chat.markdown.fence', 'mmd'))

    // File scene registers documentPreviews metadata and sidebar.right.tab.document body.
    const fileDef = documentPreviews.get('@miorin/dsh-mermaid-render/file')
    assert.ok(fileDef, 'file viewer metadata is registered')
    assert.deepEqual(fileDef.extensions, ['mmd', 'mermaid'])
    assert.equal(fileDef.title(), 'Mermaid')
    assert.equal(fileDef.loading, 'bytes-complete')
    assert.equal(fileDef.wrap, false)

    const fileSlot = findSlot('sidebar.right.tab.document', '@miorin/dsh-mermaid-render/file')
    assert.ok(fileSlot, 'file viewer body slot is registered')
    assert.equal(fileSlot.options.locale, 'dsh-mermaid-render')

    const preview = (slot: typeof fileSlot, data?: Blob) => React.createElement(slot.component, {
      resourceAddress: 'dsh-resource://file/s1/docs/design',
      content: data ? { kind: 'bytes', data } : { kind: 'text' },
      useResource: () => ({ value: { absolutePath: '/repo/docs/design.md' } }),
      t: ctx.locale.bind('dsh-mermaid-render'),
    })
    const file = await roots.mountAsync(preview(fileSlot, new Blob(['flowchart TD\n  A --> B'])))
    assert.ok(file.container.querySelector('.dsh-mmd-doc [data-variant="document"]'))
    assert.equal(source, 'flowchart TD\n  A --> B')

    // A late read must neither leave stale content visible nor replace a more recent revision.
    const slow = Promise.withResolvers<ArrayBuffer>()
    file.rerender(preview(fileSlot, Object.assign(new Blob(), { arrayBuffer: () => slow.promise })))
    assert.ok(!file.container.firstChild)
    const displayFile = (data: Blob) => roots.act(async () => { file.root.render(preview(fileSlot, data)) })
    await displayFile(new Blob(['  \n\t ']))
    await roots.act(async () => slow.resolve(new TextEncoder().encode('old').buffer))
    assert.equal(file.container.querySelector('[role="status"]')?.textContent, 'Empty Mermaid file')
    await displayFile(new Blob([new Uint8Array([0xff, 0xfe])]))
    assert.equal(file.container.querySelector('[role="alert"]')?.textContent, 'Could not decode file as UTF-8')
    await displayFile(Object.assign(new Blob(), { arrayBuffer: async () => { throw new Error('unreadable') } }))
    assert.equal(file.container.querySelector('[role="alert"]')?.textContent, 'Could not read file')
    file.rerender(preview(fileSlot))
    assert.ok(!file.container.firstChild)

    // Markdown scene registers parallel viewer metadata and delegates fences via MarkdownDelegateProvider.
    const mdDef = documentPreviews.get('@miorin/dsh-mermaid-render/markdown')
    assert.ok(mdDef, 'markdown viewer metadata is registered')
    assert.deepEqual(mdDef.extensions, ['md', 'markdown'])
    assert.equal(mdDef.title(), 'Markdown (Mermaid)')
    assert.equal(mdDef.loading, 'bytes-complete')
    assert.equal(mdDef.wrap, false)

    const mdSlot = findSlot('sidebar.right.tab.document', '@miorin/dsh-mermaid-render/markdown')
    assert.ok(mdSlot, 'markdown viewer body slot is registered')
    assert.equal(mdSlot.options.locale, 'dsh-mermaid-render')

    const md = await roots.mountAsync(preview(mdSlot, new Blob(['---\ntitle: Design\n---\n# Hi\n```mermaid\nflowchart LR\n  A --> B\n```'])))
    assert.equal(md.container.querySelector('[data-document-markdown="true"] .dsh-mmd-md-frontmatter pre')?.textContent, 'title: Design')
    assert.equal(delegate.children.type, primitives.MarkdownText)
    assert.equal(delegate.children.props.streaming, false)
    assert.equal(delegate.children.props.text, '# Hi\n```mermaid\nflowchart LR\n  A --> B\n```')
    assert.equal(
      delegate.children.props.pathImages.resolve('./fig.png'),
      'http://localhost:8080/api/file?path=%2Frepo%2Fdocs%2F.%2Ffig.png',
    )

    // renderCode routes mermaid/mmd to DiagramCard (with FenceCodeBlock fallback), math to FenceMathBlock, others to FenceCodeBlock.
    const svc = ctx.get('dshMermaidRender') as {
      DiagramCard: unknown
      render: (code: string) => Promise<{ svg: string }>
    }
    const mmdFence = delegate.renderCode({
      lang: 'mermaid',
      code: 'flowchart LR\n  A --> B',
      streaming: false,
      meta: 'title="Flow"',
    })
    assert.equal(mmdFence.type, svc.DiagramCard)
    assert.equal(mmdFence.props.variant, 'inline')
    assert.equal(mmdFence.props.meta, 'title="Flow"')
    assert.equal((mmdFence.props.fallback as { type: unknown }).type, primitives.FenceCodeBlock)

    const mathFence = delegate.renderCode({ lang: 'math', code: 'E = mc^2', streaming: false })
    assert.equal(mathFence.type, primitives.FenceMathBlock)

    const tsFence = delegate.renderCode({ lang: 'ts', code: 'const x = 1', streaming: false })
    assert.equal(tsFence.type, primitives.FenceCodeBlock)
    assert.equal(tsFence.props.lang, 'ts')

    const pending = Promise.withResolvers<ArrayBuffer>()
    md.rerender(preview(mdSlot, Object.assign(new Blob(), { arrayBuffer: () => pending.promise })))
    md.unmount()
    await roots.act(async () => pending.reject(new Error('unmounted')))

    // While streaming, the chat fence layer passes straight through to native children.
    const layer = findSlot('conversation.chat.markdown.fence', 'mermaid')!.component
    const streamingOut = roots.mount(React.createElement(layer, {
      lang: 'mermaid',
      code: 'flowchart LR\n  A -->',
      streaming: true,
      children: 'native-code-block',
    }))
    assert.equal(streamingOut.container.textContent, 'native-code-block')
    roots.unmountAll()

    // Calling the service triggers lazy chunk load via require.async('./client.pele.js').
    const rendered = await svc.render('flowchart LR\n  A --> B')
    assert.deepEqual(loaded.requiredAsyncModules, ['./client.pele.js'])
    assert.deepEqual(loaded.loadedChunks, ['client.pele.js'])
    assert.ok(rendered.svg.includes('<svg '))

    // Toggling off the markdown row alone removes only the markdown viewer while file and chat stay mounted.
    hostScenes = ['chat', 'file']
    ctx.emit('plugin-manager/changed')
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(documentPreviews.has('@miorin/dsh-mermaid-render/markdown'), false)
    assert.equal(findSlot('sidebar.right.tab.document', '@miorin/dsh-mermaid-render/markdown'), undefined)
    assert.ok(documentPreviews.has('@miorin/dsh-mermaid-render/file'))
    assert.ok(findSlot('conversation.chat.markdown.fence', 'mermaid'))

    // Toggling off the file row alone removes only the file viewer while chat stays mounted.
    hostScenes = ['chat']
    ctx.emit('plugin-manager/changed')
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(documentPreviews.size, 0)
    assert.equal(findSlot('sidebar.right.tab.document', '@miorin/dsh-mermaid-render/file'), undefined)
    assert.ok(findSlot('conversation.chat.markdown.fence', 'mermaid'))

    // Toggling off all scene rows keeps root service alive with zero scene registrations.
    hostScenes = []
    ctx.emit('plugin-manager/changed')
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(ctx.slots.size, 0)
    assert.equal(documentPreviews.size, 0)
    assert.ok(ctx.get('dshMermaidRender'), 'root service stays active when all scene rows are disabled')

    // Re-enabling file row when documentPreviews is unavailable stays safe without throwing.
    ctx.removeService('documentPreviews')
    hostScenes = ['chat', 'file']
    ctx.emit('connection/reset')
    await new Promise((r) => setTimeout(r, 10))
    assert.ok(findSlot('conversation.chat.markdown.fence', 'mermaid'))
    assert.equal(documentPreviews.size, 0)

    // Unloading the root plugin releases every resource cleanly.
    ctx.disposeSync()
    ctx.assertClean()
    assert.equal(documentPreviews.size, 0)
    assert.equal(styles[0].isConnected, false)
  } finally {
    roots.unmountAll()
    transportGlobal.__DSH_TRANSPORT__ = prevTransport
    dom.restore()
  }
})

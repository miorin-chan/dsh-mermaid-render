import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assertEightLocaleParity,
  createTestContext,
  createTestPrimitives,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'

const clientUrl = new URL('../client.js', import.meta.url)

/** Stateless VDOM stand-ins for pure render-output inspection without hook state/effect scheduling. */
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
const primitives = createTestPrimitives(react, {
  writeClipboard: async () => {},
})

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
    resolveMarkdownImageUrl: (base: string, docPath: string | undefined, dest: string) => string | undefined
    splitFrontmatter: (text: string) => { source: string; body: string } | undefined
    toMermaidRenderError: (err: unknown, fallback?: string) => {
      code: string; message: string; line?: number; snippet?: string
    }
  }
}

function loadMermaidBundle() {
  return loadClientBundle<MermaidClientPlugin>(clientUrl, {
    expectedId: '@miorin/dsh-mermaid-render',
    react,
    jsxRuntime,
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

test('registers service, hot-toggles chat, file, and markdown scenes on plugin-manager/changed, and cleans up completely', async () => {
  const loaded = loadMermaidBundle()
  const documentPreviews = new Map<string, {
    id: string
    extensions: readonly string[]
    title: () => string
    loading: string
    wrap: boolean
  }>()
  const styles: Array<{ dataset: Record<string, string>; textContent: string; removed: boolean; remove: () => void }> = []

  let hostScenes: string[] = ['chat', 'file', 'markdown']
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
    baseURI: 'http://localhost:8080/',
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

    // Valid UTF-8 file renders DiagramCard in document variant inside .dsh-mmd-doc.
    const encoder = new TextEncoder()
    const renderBody = (el: unknown) => {
      const node = el as { type: (props: Record<string, unknown>) => unknown; props: Record<string, unknown> }
      return typeof node.type === 'function' ? node.type(node.props) : node
    }
    const validFileOut = renderBody(fileSlot.component({
      resourceAddress: 'dsh-resource://file/s1/docs/arch.mmd',
      content: { kind: 'bytes', data: encoder.encode('flowchart TD\n  A --> B') },
    })) as { type: string; props: { className: string; children: { props: { code: string; variant: string } } } }
    assert.equal(validFileOut.type, 'div')
    assert.equal(validFileOut.props.className, 'dsh-mmd-doc')
    assert.equal(validFileOut.props.children.props.code, 'flowchart TD\n  A --> B')
    assert.equal(validFileOut.props.children.props.variant, 'document')

    // Empty and invalid UTF-8 files render calm status/alert messages instead of crashing.
    const emptyOut = renderBody(fileSlot.component({
      resourceAddress: 'dsh-resource://file/s1/empty.mmd',
      content: { kind: 'bytes', data: encoder.encode('  \n\t ') },
    })) as { props: { children: { props: { role: string; children: string } } } }
    assert.equal(emptyOut.props.children.props.role, 'status')
    assert.equal(emptyOut.props.children.props.children, 'Empty Mermaid file')

    const badUtf8Out = fileSlot.component({
      resourceAddress: 'dsh-resource://file/s1/bad.mmd',
      content: { kind: 'bytes', data: new Uint8Array([0xff, 0xfe, 0x00]) },
    }) as { props: { children: { props: { role: string; children: string } } } }
    assert.equal(badUtf8Out.props.children.props.role, 'alert')
    assert.equal(badUtf8Out.props.children.props.children, 'Could not decode file as UTF-8')

    // Non-bytes content returns null cleanly.
    assert.equal(fileSlot.component({
      resourceAddress: 'dsh-resource://file/s1/arch.mmd',
      content: { kind: 'text' },
    }), null)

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

    const mdOut = renderBody(mdSlot.component({
      resourceAddress: 'dsh-resource://file/s1/docs/design.md',
      content: { kind: 'bytes', data: encoder.encode('---\ntitle: Design\n---\n# Hi\n```mermaid\nflowchart LR\n  A --> B\n```') },
      useResource: () => ({ value: { absolutePath: '/repo/docs/design.md' } }),
    })) as {
      type: string
      props: {
        className: string
        'data-document-markdown': string
        children: [
          { props: { className: string; children: { props: { children: string } } } },
          {
            type: unknown
            props: {
              renderCode: (fence: { lang: string; code: string; streaming: boolean; meta?: string }) => {
                type: unknown
                props: Record<string, unknown>
              }
              children: {
                type: unknown
                props: { text: string; streaming: boolean; pathImages: { resolve: (p: string) => string | undefined } }
              }
            }
          },
        ]
      }
    }
    assert.equal(mdOut.type, 'div')
    assert.equal(mdOut.props.className, 'dsh-mmd-md-doc')
    assert.equal(mdOut.props['data-document-markdown'], 'true')
    assert.equal(mdOut.props.children[0].props.className, 'dsh-mmd-md-frontmatter')
    assert.equal(mdOut.props.children[0].props.children.props.children, 'title: Design')

    const delegateEl = mdOut.props.children[1]
    assert.equal(delegateEl.type, primitives.MarkdownDelegateProvider)
    assert.equal(delegateEl.props.children.type, primitives.MarkdownText)
    assert.equal(delegateEl.props.children.props.streaming, false)
    assert.equal(delegateEl.props.children.props.text, '# Hi\n```mermaid\nflowchart LR\n  A --> B\n```')
    assert.equal(
      delegateEl.props.children.props.pathImages.resolve('./fig.png'),
      'http://localhost:8080/api/file?path=%2Frepo%2Fdocs%2F.%2Ffig.png',
    )

    // renderCode routes mermaid/mmd to DiagramCard (with FenceCodeBlock fallback), math to FenceMathBlock, others to FenceCodeBlock.
    const svc = ctx.get('dshMermaidRender') as {
      DiagramCard: unknown
      render: (code: string) => Promise<{ svg: string }>
    }
    const mmdFence = delegateEl.props.renderCode({
      lang: 'mermaid',
      code: 'flowchart LR\n  A --> B',
      streaming: false,
      meta: 'title="Flow"',
    })
    assert.equal(mmdFence.type, svc.DiagramCard)
    assert.equal(mmdFence.props.variant, 'inline')
    assert.equal(mmdFence.props.meta, 'title="Flow"')
    assert.equal((mmdFence.props.fallback as { type: unknown }).type, primitives.FenceCodeBlock)

    const mathFence = delegateEl.props.renderCode({ lang: 'math', code: 'E = mc^2', streaming: false })
    assert.equal(mathFence.type, primitives.FenceMathBlock)

    const tsFence = delegateEl.props.renderCode({ lang: 'ts', code: 'const x = 1', streaming: false })
    assert.equal(tsFence.type, primitives.FenceCodeBlock)
    assert.equal(tsFence.props.lang, 'ts')

    // Invalid UTF-8 and non-bytes inputs are handled gracefully by the markdown viewer.
    const badMdOut = mdSlot.component({
      resourceAddress: 'dsh-resource://file/s1/bad.md',
      content: { kind: 'bytes', data: new Uint8Array([0xff, 0xfe]) },
    }) as { props: { children: { props: { role: string; children: string } } } }
    assert.equal(badMdOut.props.children.props.role, 'alert')
    assert.equal(badMdOut.props.children.props.children, 'Could not decode file as UTF-8')
    assert.equal(mdSlot.component({ resourceAddress: 'dsh-resource://file/s1/a.md', content: { kind: 'text' } }), null)

    // While streaming, the chat fence layer passes straight through to native children.
    const layer = findSlot('conversation.chat.markdown.fence', 'mermaid')!.component
    const fallbackChild = { type: 'native-code-block' }
    const streamingOut = layer({
      lang: 'mermaid',
      code: 'flowchart LR\n  A -->',
      streaming: true,
      children: fallbackChild,
    }) as { type: (p: Record<string, unknown>) => unknown; props: Record<string, unknown> }
    assert.equal(streamingOut.type(streamingOut.props), fallbackChild)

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
    assert.equal(styles[0].removed, true)
  } finally {
    transportGlobal.__DSH_TRANSPORT__ = prevTransport
    transportGlobal.document = prevDocument
  }
})

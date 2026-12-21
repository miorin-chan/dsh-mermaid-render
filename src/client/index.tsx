/**
 * Browser half of `@miorin/dsh-mermaid-render`.
 *
 * 1. Provides the lightweight `ctx.dshMermaidRender` service (lazy-loading Pele on
 *    first diagram render) and optional shared `DiagramCard` view shell.
 * 2. Syncs active subpath scene rows from `GET /api/dsh-mermaid-render.scenes`
 *    on boot, `plugin-manager/changed`, and `connection/reset`, mounting and
 *    unmounting each scene sub-plugin live without restarting DSH.
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { parseScenesPayload, PLUGIN_ID, SCENE_CHAT, SCENE_FILE, SCENE_MARKDOWN, SCENES_PATH } from '../lib/protocol.js'
import { createDiagramCard } from './DiagramCard.js'
import { LABELS, LOCALE_NS, type MermaidLabelKey } from './locales.js'
import { mountChatScene } from './scenes/chat.js'
import { decodeUtf8Bytes } from './scenes/document.js'
import { mountFileScene } from './scenes/file.js'
import { mountMarkdownScene, resolveMarkdownImageUrl, splitFrontmatter } from './scenes/markdown.js'
import { applyMaxHeightAspect, createMermaidRenderService, parseFenceTitle, toMermaidRenderError } from './service.js'
import { MERMAID_STYLES } from './styles.js'
import { inlineThemeVariables, parseSvgDimensions, resolveCssValue } from './theme.js'
import type { MermaidRenderService } from './types.js'

declare module '@deepseek-ai/cordis' {
  interface Context {
    dshMermaidRender: MermaidRenderService
  }
  interface Events {
    'connection/reset'(): void
  }
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    'dsh-mermaid-render': MermaidLabelKey
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

/** Resolve the authenticated fetch carrier for both Web and Desktop Electron windows. */
export function resolveFetch(override?: FetchLike): FetchLike | undefined {
  if (override !== undefined) return override
  const transport = (globalThis as { __DSH_TRANSPORT__?: { readonly fetch?: FetchLike } }).__DSH_TRANSPORT__?.fetch
  if (typeof transport === 'function') return transport
  return typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined
}

async function fetchActiveScenes(fetchImpl?: FetchLike): Promise<readonly string[] | null> {
  const carrier = resolveFetch(fetchImpl)
  if (carrier === undefined) return null
  try {
    const response = await carrier(SCENES_PATH, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    })
    return response.ok ? parseScenesPayload(await response.json()) : null
  } catch {
    return null
  }
}

const SCENE_MOUNTERS: Readonly<Record<string, (ctx: Context, service: MermaidRenderService) => () => void>> = {
  [SCENE_CHAT]: mountChatScene,
  [SCENE_FILE]: mountFileScene,
  [SCENE_MARKDOWN]: mountMarkdownScene,
}

export const inject = ['locale', 'slots', 'remote']

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(LOCALE_NS, LABELS), `${PLUGIN_ID}: locale`)
  const translate = ctx.locale.bind(LOCALE_NS)

  ctx.effect(() => {
    if (typeof document === 'undefined' || !document.head) return () => {}
    const style = document.createElement('style')
    style.dataset.plugin = PLUGIN_ID
    style.textContent = MERMAID_STYLES
    document.head.appendChild(style)
    return () => { style.remove() }
  }, `${PLUGIN_ID}: styles`)

  const service = createMermaidRenderService({
    createCard: (svc) => createDiagramCard(svc, {
      translate: (key) => translate(key),
      subscribe: (fn) => ctx.locale.subscribe(fn),
      getSnapshot: () => ctx.locale.getSnapshot(),
    }),
  })
  ctx.provide('dshMermaidRender', service)

  ctx.effect(() => {
    let disposed = false
    let syncSeq = 0
    const mounted = new Map<string, () => void>()

    const sync = () => {
      const seq = ++syncSeq
      void fetchActiveScenes().then((scenes) => {
        if (disposed || seq !== syncSeq || scenes === null) return
        const want = new Set(scenes)
        for (const [id, unmount] of [...mounted]) {
          if (!want.has(id)) {
            mounted.delete(id)
            unmount()
          }
        }
        for (const id of want) {
          if (!mounted.has(id) && SCENE_MOUNTERS[id]) mounted.set(id, SCENE_MOUNTERS[id](ctx, service))
        }
      })
    }

    sync()
    const offChanged = ctx.remote.$on('plugin-manager/changed', sync)
    const offReset = ctx.on('connection/reset', sync)
    return () => {
      disposed = true
      offChanged()
      offReset()
      for (const unmount of mounted.values()) unmount()
      mounted.clear()
    }
  }, `${PLUGIN_ID}: scenes`)
}

/** Internal helpers exposed for deterministic unit tests. */
export const __test = {
  applyMaxHeightAspect,
  createMermaidRenderService,
  decodeUtf8Bytes,
  fetchActiveScenes,
  inlineThemeVariables,
  parseFenceTitle,
  parseSvgDimensions,
  resolveCssValue,
  resolveFetch,
  resolveMarkdownImageUrl,
  splitFrontmatter,
  toMermaidRenderError,
}

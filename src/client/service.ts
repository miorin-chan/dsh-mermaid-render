/**
 * Core `dshMermaidRender` Client service backed by the lazy `client.pele.js` chunk.
 */

import type { ComponentType } from 'react'
import type * as PeleChunk from './pele-chunk.js'
import { THEME_CLASS } from './styles.js'
import { inlineThemeVariables, rasterizeSvgToPng, readPeleThemeVariables } from './theme.js'
import type {
  MermaidDiagramCardProps,
  MermaidMountOptions,
  MermaidMountedHandle,
  MermaidRenderError,
  MermaidRenderErrorCode,
  MermaidRenderOptions,
  MermaidRenderResult,
  MermaidRenderService,
} from './types.js'

export type PeleChunkModule = typeof PeleChunk

declare const __DSH_LOAD_PELE__: (() => Promise<PeleChunkModule>) | undefined

const DEFAULT_LIMIT = 50_000
const DEFAULT_OUTPUT_LIMIT = 4_000_000
const DEFAULT_MAX_EDGES = 5_000
const CACHE_CAPACITY = 64
const ERROR_CODES = new Set<MermaidRenderErrorCode>(['syntax', 'semantic', 'limit', 'unsupported-diagram', 'load'])

/** Normalize Pele or loader exceptions into a safe, plain-text-displayable structure. */
export function toMermaidRenderError(error: unknown, fallbackCode: MermaidRenderErrorCode = 'unknown'): MermaidRenderError {
  if (typeof error !== 'object' || error === null) return { code: fallbackCode, message: String(error) }
  const rec = error as Record<string, unknown>
  const code = typeof rec.code === 'string' && ERROR_CODES.has(rec.code as MermaidRenderErrorCode)
    ? (rec.code as MermaidRenderErrorCode)
    : fallbackCode
  const message = typeof rec.message === 'string' && rec.message.trim() !== '' ? rec.message : String(error)
  return {
    code,
    message,
    line: typeof rec.line === 'number' && rec.line > 0 ? rec.line : undefined,
    column: typeof rec.column === 'number' && rec.column > 0 ? rec.column : undefined,
    snippet: typeof rec.snippet === 'string' && rec.snippet !== '' ? rec.snippet : undefined,
    diagramType: typeof rec.type === 'string' ? rec.type : undefined,
  }
}

/** Extract an optional display title from a Markdown fence meta string (e.g. `title="Auth flow"`). */
export function parseFenceTitle(meta: string | undefined): string | undefined {
  const trimmed = meta?.trim()
  if (!trimmed) return undefined
  const quoted = /\btitle=(?:"([^"]+)"|'([^']+)'|(\S+))/i.exec(trimmed)
  const explicit = (quoted?.[1] ?? quoted?.[2] ?? quoted?.[3])?.trim()
  if (explicit) return explicit
  return trimmed.includes('=') ? undefined : trimmed
}

function toRenderResult(res: PeleChunk.RenderResult): MermaidRenderResult {
  return { svg: res.svg, width: res.width, height: res.height, type: res.type, mermaidType: res.mermaidType }
}

function safePeleOptions(options: MermaidRenderOptions = {}) {
  return {
    ...options,
    limit: options.limit ?? DEFAULT_LIMIT,
    outputLimit: options.outputLimit ?? DEFAULT_OUTPUT_LIMIT,
    maxEdges: options.maxEdges ?? DEFAULT_MAX_EDGES,
    // Lock egress-prone SVG elements off by default for untrusted model output.
    links: false as const,
    images: false as const,
  }
}

function cacheKey(code: string, o: MermaidRenderOptions): string {
  return JSON.stringify([
    code, o.fontFamily, o.fontFamilyMono, o.fontSize, o.maxWidth,
    o.autoDirection, o.directionBreakpoint, o.responsive, o.padding, o.idPrefix,
  ])
}

function cloneNaturalSvg(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const w = clone.getAttribute('width')
  const h = clone.getAttribute('height')
  if (w && h) clone.setAttribute('viewBox', `0 0 ${w} ${h}`)
  clone.removeAttribute('tabindex')
  for (const prop of ['width', 'height', 'max-width', 'margin', 'cursor', 'user-select', 'touch-action']) {
    clone.style.removeProperty(prop)
  }
  return clone.outerHTML
}

/**
 * Translate a container's `--dsh-mmd-max-h` cap into an aspect-preserving inline
 * `max-width` on Pele's `<svg>` so its DOM box matches the rendered diagram ratio.
 * Prevents Pele's zoom engine from miscomputing `fit = rect.width / naturalWidth`
 * and jumping in size on the first zoom step for tall diagrams.
 */
export function applyMaxHeightAspect(
  container: Element,
  result: { readonly width: number; readonly height: number },
): void {
  if (result.width <= 0 || result.height <= 0 || typeof getComputedStyle !== 'function') return
  const svg = container.firstElementChild
  if (!svg || svg.localName !== 'svg' || !('style' in svg)) return
  const maxHeight = getComputedStyle(container).getPropertyValue('--dsh-mmd-max-h').trim()
  if (!maxHeight) return
  ;(svg as SVGSVGElement).style.maxWidth = `min(100%, calc(var(--dsh-mmd-max-h) * ${result.width / result.height}))`
}

export interface CreateServiceOptions {
  readonly loadChunk?: (() => Promise<PeleChunkModule>) | undefined
  readonly createCard: (service: MermaidRenderService) => ComponentType<MermaidDiagramCardProps>
}

export function createMermaidRenderService({ loadChunk, createCard }: CreateServiceOptions): MermaidRenderService {
  let loaded: PeleChunkModule | undefined
  let pending: Promise<PeleChunkModule> | undefined
  let cardComponent: ComponentType<MermaidDiagramCardProps> | undefined
  const cache = new Map<string, MermaidRenderResult>()

  const getChunk = async (): Promise<PeleChunkModule> => {
    if (loaded !== undefined) return loaded
    if (pending === undefined) {
      const loader = loadChunk ?? (typeof __DSH_LOAD_PELE__ === 'function' ? __DSH_LOAD_PELE__ : undefined)
      if (loader === undefined) throw toMermaidRenderError('Pele chunk loader is unavailable', 'load')
      pending = loader().then(
        (mod) => ((loaded = mod)),
        (err) => {
          pending = undefined
          throw toMermaidRenderError(err, 'load')
        },
      )
    }
    return pending
  }

  const serializeSvg = async (source: string | SVGSVGElement, container?: Element | null) => {
    const vars = readPeleThemeVariables(container ?? (typeof source === 'string' ? null : source))
    let rawSvg: string
    if (typeof source !== 'string') {
      rawSvg = cloneNaturalSvg(source)
    } else if (source.trim().startsWith('<svg')) {
      rawSvg = source.trim()
    } else {
      rawSvg = (await service.render(source, {
        fontFamily: vars['--pele-font'],
        fontFamilyMono: vars['--pele-font-mono'],
      })).svg
    }
    return { svg: inlineThemeVariables(rawSvg, vars), bg: vars['--pele-bg'] }
  }

  const service: MermaidRenderService = {
    get ready() { return loaded !== undefined },
    async ensureReady() { await getChunk() },
    async detectType(code) { return (await getChunk()).detectType(code) },
    async supports(code) { return (await getChunk()).supports(code) },

    async render(code, options = {}) {
      const pele = await getChunk()
      const key = cacheKey(code, options)
      const hit = cache.get(key)
      if (hit !== undefined) {
        cache.delete(key)
        cache.set(key, hit)
        return hit
      }
      try {
        const result = toRenderResult(pele.render(code, safePeleOptions(options)))
        cache.set(key, result)
        if (cache.size > CACHE_CAPACITY) cache.delete(cache.keys().next().value!)
        return result
      } catch (error) {
        throw toMermaidRenderError(error)
      }
    },

    async mount(container, code, options = {}) {
      const pele = await getChunk()
      container.classList.add(THEME_CLASS)
      let mounted: ReturnType<typeof pele.mount> | undefined
      const toMountOptions = (opts: MermaidMountOptions) => ({
        ...safePeleOptions(opts),
        zoom: opts.zoom ?? { always: true, controls: false },
        onRender: (res: PeleChunk.RenderResult) => {
          applyMaxHeightAspect(container, res)
          mounted?.zoom?.refresh()
          opts.onRender?.(toRenderResult(res))
        },
        onError: opts.onError ? (err: unknown) => opts.onError?.(toMermaidRenderError(err)) : undefined,
      })
      mounted = pele.mount(container, code, toMountOptions(options))
      const handle: MermaidMountedHandle = {
        get result() { return mounted.result ? toRenderResult(mounted.result) : undefined },
        get source() { return mounted.source },
        get error() { return mounted.error !== undefined ? toMermaidRenderError(mounted.error) : undefined },
        get zoom() { return mounted.zoom },
        update: (nextCode, nextOptions) => mounted.update(nextCode, nextOptions && toMountOptions(nextOptions)),
        refresh: () => mounted.refresh(),
        destroy: () => mounted.destroy(),
      }
      return handle
    },

    async exportSvg(source, container) {
      return (await serializeSvg(source, container)).svg
    },

    async exportPng(source, container, scale = 2) {
      const { svg, bg } = await serializeSvg(source, container)
      return rasterizeSvgToPng(svg, scale, bg)
    },

    get DiagramCard() {
      cardComponent ??= createCard(service)
      return cardComponent
    },
  }

  return service
}

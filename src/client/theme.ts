/**
 * Theme variable inlining and offscreen PNG rasterization for Pele SVG output.
 *
 * Pele styles diagrams with `--pele-*` CSS custom properties so live diagrams
 * switch themes without re-rendering. Detached exports (standalone SVG or PNG
 * via `<canvas>`) lose host CSS inheritance unless those variables are resolved
 * and inlined onto the root `<svg>` element first.
 */

import { THEME_CLASS } from './styles.js'

export const PELE_THEME_VARS = [
  '--pele-bg', '--pele-fg', '--pele-fg-on-light', '--pele-fg-on-dark',
  '--pele-muted', '--pele-line', '--pele-surface', '--pele-surface-alt',
  '--pele-border', '--pele-accent', '--pele-critical', '--pele-error',
  '--pele-font', '--pele-font-mono', '--pele-radius',
  '--pele-series-1', '--pele-series-2', '--pele-series-3', '--pele-series-4',
  '--pele-series-5', '--pele-series-6', '--pele-series-7', '--pele-series-8',
] as const

const MAX_CANVAS_EDGE = 4096
const VAR_REF = /var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g

/** Recursively expand `var(--token, fallback)` strings against a computed style snapshot. */
export function resolveCssValue(raw: string, readVar: (name: string) => string, depth = 0): string {
  const trimmed = raw.trim()
  if (trimmed === '' || depth >= 6 || !trimmed.includes('var(')) return trimmed
  return trimmed.replace(VAR_REF, (_match, name: string, fallback?: string) => {
    const resolved = readVar(name).trim()
    if (resolved !== '') return resolveCssValue(resolved, readVar, depth + 1)
    return fallback ? resolveCssValue(fallback, readVar, depth + 1) : ''
  })
}

/** Collect resolved `--pele-*` custom properties from a DOM element (or a temporary `.dsh-mmd-theme` probe). */
export function readPeleThemeVariables(element?: Element | null): Record<string, string> {
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return {}
  let probe: HTMLElement | undefined
  let target: Element | null = element ?? null
  if (target === null && typeof document !== 'undefined' && document.body) {
    probe = document.createElement('div')
    probe.className = THEME_CLASS
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0'
    document.body.appendChild(probe)
    target = probe
  }
  if (target === null) return {}
  try {
    const computed = window.getComputedStyle(target)
    const readVar = (name: string) => computed.getPropertyValue(name)
    const vars: Record<string, string> = {}
    for (const name of PELE_THEME_VARS) {
      const value = resolveCssValue(readVar(name), readVar)
      if (value !== '' && !value.includes('var(')) vars[name] = value
    }
    return vars
  } finally {
    probe?.remove()
  }
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

/** Inline resolved `--pele-*` variables onto the root `<svg>` element's `style` attribute. */
export function inlineThemeVariables(svgMarkup: string, vars: Readonly<Record<string, string>>): string {
  const entries = Object.entries(vars)
  if (entries.length === 0) return svgMarkup
  const svgTag = /<svg\b([^>]*)>/i.exec(svgMarkup)
  if (svgTag === null) return svgMarkup
  const prefix = entries.map(([k, v]) => `${k}:${v}`).join(';')
  const attrs = svgTag[1]
  const styleAttr = /\bstyle="([^"]*)"/i.exec(attrs)
  const nextAttrs = styleAttr !== null
    ? attrs.slice(0, styleAttr.index) + `style="${escapeAttr(`${prefix};${styleAttr[1]}`)}"` + attrs.slice(styleAttr.index + styleAttr[0].length)
    : `${attrs} style="${escapeAttr(prefix)}"`
  return svgMarkup.slice(0, svgTag.index) + `<svg${nextAttrs}>` + svgMarkup.slice(svgTag.index + svgTag[0].length)
}

function positivePair(w: string | undefined, h: string | undefined): { width: number; height: number } | null {
  const width = Number(w)
  const height = Number(h)
  return Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0 ? { width, height } : null
}

/** Parse pixel dimensions from an SVG string (`width`/`height` attributes or `viewBox`). */
export function parseSvgDimensions(svgMarkup: string): { width: number; height: number } {
  const openTag = /<svg\b([^>]*)>/i.exec(svgMarkup)?.[1] ?? ''
  const fromAttrs = positivePair(/\bwidth="([\d.]+)"/i.exec(openTag)?.[1], /\bheight="([\d.]+)"/i.exec(openTag)?.[1])
  if (fromAttrs) return fromAttrs
  const vb = /\bviewBox="\s*[+-]?[\d.]+\s+[+-]?[\d.]+\s+([\d.]+)\s+([\d.]+)\s*"/i.exec(openTag)
  return positivePair(vb?.[1], vb?.[2]) ?? { width: 800, height: 600 }
}

/** Rasterize a standalone SVG string to a PNG Blob using an offscreen `<canvas>`. */
export async function rasterizeSvgToPng(svgMarkup: string, scale = 2, background?: string): Promise<Blob> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('PNG export requires a browser canvas environment')
  }
  const { width, height } = parseSvgDimensions(svgMarkup)
  const pad = 16
  const totalW = width + pad * 2
  const totalH = height + pad * 2
  const effScale = Math.min(scale, MAX_CANVAS_EDGE / Math.max(totalW, totalH, 1))
  const pixelW = Math.max(1, Math.round(totalW * effScale))
  const pixelH = Math.max(1, Math.round(totalH * effScale))

  const url = URL.createObjectURL(new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const img = await new Promise<HTMLImageElement>((resolveImg, rejectImg) => {
      const image = new Image()
      image.onload = () => resolveImg(image)
      image.onerror = () => rejectImg(new Error('Failed to decode SVG for PNG export'))
      image.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = pixelW
    canvas.height = pixelH
    const ctx2d = canvas.getContext('2d')
    if (ctx2d === null) throw new Error('Canvas 2D context is unavailable')
    if (background) {
      ctx2d.fillStyle = background
      ctx2d.fillRect(0, 0, pixelW, pixelH)
    }
    ctx2d.scale(effScale, effScale)
    ctx2d.drawImage(img, pad, pad, width, height)
    return await new Promise<Blob>((resolveBlob, rejectBlob) => {
      canvas.toBlob((out) => (out ? resolveBlob(out) : rejectBlob(new Error('Canvas failed to encode PNG'))), 'image/png')
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

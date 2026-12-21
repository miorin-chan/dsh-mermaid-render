/**
 * Public Client service contract exposed on `ctx.dshMermaidRender`.
 */

import type { ComponentType, ReactNode } from 'react'
import type { PeleErrorCode, RenderOptions, Zoom, ZoomOptions } from 'pele'

export type MermaidRenderErrorCode = PeleErrorCode | 'load' | 'unknown'

export interface MermaidRenderError {
  readonly code: MermaidRenderErrorCode
  readonly message: string
  readonly line?: number | undefined
  readonly column?: number | undefined
  readonly snippet?: string | undefined
  readonly diagramType?: string | undefined
}

/** Safe subset of Pele rendering options; links and external images stay disabled by default. */
export type MermaidRenderOptions = Readonly<Pick<
  RenderOptions,
  | 'fontFamily'
  | 'fontFamilyMono'
  | 'fontSize'
  | 'idPrefix'
  | 'responsive'
  | 'maxWidth'
  | 'autoDirection'
  | 'directionBreakpoint'
  | 'padding'
  | 'limit'
  | 'outputLimit'
  | 'maxEdges'
>>

export interface MermaidRenderResult {
  readonly svg: string
  readonly width: number
  readonly height: number
  readonly type: string
  readonly mermaidType: string
}

export interface MermaidMountOptions extends MermaidRenderOptions {
  readonly zoom?: boolean | 'auto' | ZoomOptions | undefined
  readonly onRender?: ((result: MermaidRenderResult) => void) | undefined
  readonly onError?: ((error: MermaidRenderError) => void) | undefined
}

export interface MermaidMountedHandle {
  readonly result: MermaidRenderResult | undefined
  readonly source: string
  readonly error: MermaidRenderError | undefined
  readonly zoom: Zoom | undefined
  update(code: string, options?: MermaidMountOptions): void
  refresh(): void
  destroy(): void
}

export interface MermaidDiagramCardProps {
  readonly code: string
  readonly meta?: string | undefined
  readonly streaming?: boolean | undefined
  /** Pre-rendered source code block (such as Chat's `children`) reused for streaming, source toggle, and error fallback. */
  readonly fallback?: ReactNode | undefined
  readonly variant?: 'inline' | 'document' | undefined
  readonly className?: string | undefined
}

export interface MermaidRenderService {
  readonly ready: boolean
  ensureReady(): Promise<void>
  detectType(code: string): Promise<string | null>
  supports(code: string): Promise<boolean>
  render(code: string, options?: MermaidRenderOptions): Promise<MermaidRenderResult>
  mount(container: HTMLElement, code: string, options?: MermaidMountOptions): Promise<MermaidMountedHandle>
  /** Return standalone SVG with current DSH `--pele-*` theme colors inlined. */
  exportSvg(source: string | SVGSVGElement, container?: Element | null): Promise<string>
  /** Rasterize the diagram to a high-DPI PNG Blob with current theme background preserved. */
  exportPng(source: string | SVGSVGElement, container?: Element | null, scale?: number): Promise<Blob>
  /** Optional shared DSH-styled diagram card with toggle, zoom, fullscreen modal, copy, and error fallback. */
  readonly DiagramCard: ComponentType<MermaidDiagramCardProps>
}

/**
 * Subpath Host row (`@miorin/dsh-mermaid-render/markdown`).
 *
 * Activates the optional right-sidebar `.md`/`.markdown` previewer with Mermaid
 * diagram support while this row is enabled.
 */

import type { Context } from '@deepseek-ai/cordis'
import { SCENE_MARKDOWN, type MermaidRenderHostService } from './protocol.js'

declare module '@deepseek-ai/cordis' {
  interface Context {
    dshMermaidRenderHost: MermaidRenderHostService
  }
}

export const inject = ['dshMermaidRenderHost']

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.dshMermaidRenderHost.activate(SCENE_MARKDOWN), 'dsh-mermaid-render: markdown scene')
}

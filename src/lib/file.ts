/**
 * Subpath Host row (`@miorin/dsh-mermaid-render/file`).
 *
 * Activates the right-sidebar standalone `.mmd`/`.mermaid` file preview scene
 * while this row is enabled; Cordis disposes the activation when toggled off.
 */

import type { Context } from '@deepseek-ai/cordis'
import { SCENE_FILE, type MermaidRenderHostService } from './protocol.js'

declare module '@deepseek-ai/cordis' {
  interface Context {
    dshMermaidRenderHost: MermaidRenderHostService
  }
}

export const inject = ['dshMermaidRenderHost']

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.dshMermaidRenderHost.activate(SCENE_FILE), 'dsh-mermaid-render: file scene')
}

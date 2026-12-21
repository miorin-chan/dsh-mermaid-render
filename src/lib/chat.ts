/**
 * Subpath Host row (`@miorin/dsh-mermaid-render/chat`).
 *
 * Activates the chat Markdown fence scene while this row is enabled;
 * Cordis disposes the activation automatically when the row is toggled off.
 */

import type { Context } from '@deepseek-ai/cordis'
import { SCENE_CHAT, type MermaidRenderHostService } from './protocol.js'

declare module '@deepseek-ai/cordis' {
  interface Context {
    dshMermaidRenderHost: MermaidRenderHostService
  }
}

export const inject = ['dshMermaidRenderHost']

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.dshMermaidRenderHost.activate(SCENE_CHAT), 'dsh-mermaid-render: chat scene')
}

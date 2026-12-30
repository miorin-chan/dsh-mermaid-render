/**
 * Shared Host/Client protocol constants and narrow validators for `dsh-mermaid-render`.
 */

import type { Context } from '@deepseek-ai/cordis'

export const PLUGIN_ID = 'dsh-mermaid-render'
export const SCENES_PATH = '/api/dsh-mermaid-render.scenes'
export const SCENE_CHAT = 'chat'
export const SCENE_FILE = 'file'
export const SCENE_MARKDOWN = 'markdown'

export interface MermaidRenderHostService {
  /** Mark a scene sub-plugin row active for the caller's lifetime; returns its disposer. */
  activate(scene: string): () => void
  /** Sorted snapshot of currently active scene identifiers. */
  list(): readonly string[]
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    dshMermaidRenderHost: MermaidRenderHostService
  }
}

/** Register a subpath Host row's scene activation for the lifetime of `ctx`. */
export function activateScene(ctx: Pick<Context, 'dshMermaidRenderHost' | 'effect'>, scene: string): void {
  ctx.effect(() => ctx.dshMermaidRenderHost.activate(scene), `${PLUGIN_ID}: ${scene} scene`)
}

/** Validate the JSON payload returned by `GET /api/dsh-mermaid-render.scenes`. */
export function parseScenesPayload(value: unknown): readonly string[] | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const scenes = (value as { scenes?: unknown }).scenes
  if (!Array.isArray(scenes)) return null
  const unique = new Set<string>()
  for (const item of scenes) {
    if (typeof item !== 'string') return null
    const trimmed = item.trim()
    if (trimmed !== '') unique.add(trimmed)
  }
  return [...unique].sort()
}

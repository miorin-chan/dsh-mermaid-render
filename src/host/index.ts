/**
 * Host half of `@miorin/dsh-mermaid-render`.
 *
 * Provides `ctx.dshMermaidRenderHost` so subpath scene rows register their active
 * state, and exposes an authenticated `GET /api/dsh-mermaid-render.scenes` route
 * so the browser Client mounts and unmounts scenes live without restarting DSH.
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import { jsonResponse, registerFetchRoute } from '@miorin/dsh-http-bridge/host'
import { SCENES_PATH, type MermaidRenderHostService } from '../lib/protocol.js'

export const inject = ['connection'] satisfies (keyof Context)[]

type PluginContext = Pick<Context, (typeof inject)[number] | 'effect' | 'provide'>

export function createHostSceneRegistry(): MermaidRenderHostService {
  const counts = new Map<string, number>()
  return {
    activate(scene: string) {
      const id = scene.trim()
      if (id === '') return () => {}
      counts.set(id, (counts.get(id) ?? 0) + 1)
      let disposed = false
      return () => {
        if (disposed) return
        disposed = true
        const next = (counts.get(id) ?? 1) - 1
        if (next <= 0) counts.delete(id)
        else counts.set(id, next)
      }
    },
    list() {
      return [...counts.keys()].sort()
    },
  }
}

export function apply(ctx: PluginContext): void {
  const registry = createHostSceneRegistry()
  ctx.provide('dshMermaidRenderHost', registry)
  registerFetchRoute(ctx, {
    path: SCENES_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    description: 'dsh-mermaid-render: scenes route',
    handle: () => jsonResponse({ scenes: registry.list() }),
  })
}

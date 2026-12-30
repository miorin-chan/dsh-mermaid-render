/** Subpath Host row (`@miorin/dsh-mermaid-render/file`). */

import type { Context } from '@deepseek-ai/cordis'
import { activateScene, SCENE_FILE } from './protocol.js'

export const inject = ['dshMermaidRenderHost'] satisfies (keyof Context)[]

type PluginContext = Pick<Context, (typeof inject)[number] | 'effect'>

export const apply = (ctx: PluginContext): void => { activateScene(ctx, SCENE_FILE) }

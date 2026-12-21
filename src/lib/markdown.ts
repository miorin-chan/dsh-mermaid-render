/** Subpath Host row (`@miorin/dsh-mermaid-render/markdown`). */

import type { Context } from '@deepseek-ai/cordis'
import { activateScene, SCENE_MARKDOWN } from './protocol.js'

export const inject = ['dshMermaidRenderHost']
export const apply = (ctx: Context): void => { activateScene(ctx, SCENE_MARKDOWN) }

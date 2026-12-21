/** Subpath Host row (`@miorin/dsh-mermaid-render/chat`). */

import type { Context } from '@deepseek-ai/cordis'
import { activateScene, SCENE_CHAT } from './protocol.js'

export const inject = ['dshMermaidRenderHost']
export const apply = (ctx: Context): void => { activateScene(ctx, SCENE_CHAT) }

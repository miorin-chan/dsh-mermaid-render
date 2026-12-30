/**
 * Thin Chat scene sub-plugin (`@miorin/dsh-mermaid-render/chat`).
 *
 * Registers `mermaid` and `mmd` language layers on Chat's `conversation.chat.markdown.fence`
 * HOC slot and delegates rendering to `service.DiagramCard`.
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { HocShare, PropsRuntime, SlotMap } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ReactNode } from 'react'
import type { MermaidRenderService } from '../types.js'

const FENCE_SLOT = 'conversation.chat.markdown.fence' as const
const FENCE_KEYS = ['mermaid', 'mmd'] as const

type FenceProps = PropsRuntime<typeof FENCE_SLOT> & HocShare<SlotMap[typeof FENCE_SLOT]>

export function mountChatScene(ctx: Pick<Context, 'slots'>, service: MermaidRenderService): () => void {
  const { DiagramCard } = service
  const Layer = ({ code, meta, streaming, children }: FenceProps): ReactNode => (
    <DiagramCard
      code={code}
      meta={meta}
      streaming={streaming}
      fallback={children}
      variant="inline"
    />
  )

  const disposers = FENCE_KEYS.map((key) =>
    ctx.slots.inject(FENCE_SLOT, () =>
      ctx.slots.register(
        {
          name: FENCE_SLOT,
          key,
          id: `@miorin/dsh-mermaid-render/chat:${key}`,
        },
        Layer,
      ),
    ),
  )

  return () => {
    for (const dispose of disposers) dispose()
  }
}

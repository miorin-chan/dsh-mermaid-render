/**
 * Thin standalone file preview sub-plugin (`@miorin/dsh-mermaid-render/file`).
 *
 * Registers a `Mermaid` document previewer for `.mmd` and `.mermaid` files in
 * DSH's right sidebar via `ctx.documentPreviews` and `sidebar.right.tab.document`.
 */

import type { Context } from '@deepseek-ai/cordis'
import { useMemo, type ReactNode } from 'react'
import { LOCALE_NS, type MermaidLabelKey } from '../locales.js'
import type { MermaidRenderService } from '../types.js'

const FILE_VIEWER_ID = '@miorin/dsh-mermaid-render/file'
const DOCUMENT_SLOT = 'sidebar.right.tab.document'
const FILE_EXTENSIONS = ['mmd', 'mermaid'] as const

/** Narrow structural subset of `@deepseek-ai/dsh-client-ui-sidebar-documentpreview`'s registry. */
interface DocumentPreviewRegistryLike {
  register(definition: {
    readonly id: string
    readonly extensions: readonly string[]
    readonly title: () => string
    readonly loading: 'bytes-complete'
    readonly wrap: boolean
  }): () => void
}

interface DocumentBodyProps {
  readonly resourceAddress: string
  readonly content: { readonly kind: 'bytes'; readonly data: Uint8Array } | { readonly kind: string }
  readonly t?: (key: MermaidLabelKey) => string
}

/** Decode UTF-8 bytes strictly (stripping any leading BOM); returns null on invalid UTF-8. */
export function decodeMermaidBytes(data: Uint8Array | ArrayBuffer): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    return null
  }
}

export function mountFileScene(ctx: Context, service: MermaidRenderService): () => void {
  const { DiagramCard } = service
  const fallbackT = ctx.locale.bind(LOCALE_NS)

  const MermaidFileBody = ({ resourceAddress, content, t }: DocumentBodyProps): ReactNode => {
    const translate = t ?? fallbackT
    const bytes = content.kind === 'bytes' && 'data' in content ? content.data : undefined
    const decoded = useMemo(
      () => (bytes === undefined ? undefined : decodeMermaidBytes(bytes)),
      [bytes],
    )
    if (decoded === undefined) return null
    const body = decoded === null
      ? <p className="dsh-mmd-doc-status" role="alert">{translate('invalidUtf8')}</p>
      : decoded.trim() === ''
        ? <p className="dsh-mmd-doc-status" role="status">{translate('emptyFile')}</p>
        : <DiagramCard key={resourceAddress} code={decoded} variant="document" />
    return <div className="dsh-mmd-doc" data-mermaid-document="">{body}</div>
  }

  const fiber = ctx.inject(['documentPreviews' as never], (scope) => {
    const previews = scope.get('documentPreviews' as never) as DocumentPreviewRegistryLike | undefined
    if (!previews || typeof previews.register !== 'function') return
    scope.effect(() => previews.register({
      id: FILE_VIEWER_ID,
      extensions: FILE_EXTENSIONS,
      title: () => 'Mermaid',
      loading: 'bytes-complete',
      wrap: false,
    }), `${FILE_VIEWER_ID}: metadata`)
    scope.effect(() => scope.slots.inject(DOCUMENT_SLOT as never, () =>
      scope.slots.register(
        { name: DOCUMENT_SLOT, key: FILE_VIEWER_ID, locale: LOCALE_NS } as never,
        MermaidFileBody as never,
      ),
    ), `${FILE_VIEWER_ID}: body`)
  })

  return () => {
    void fiber.dispose()
  }
}

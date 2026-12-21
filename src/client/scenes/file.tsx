/**
 * Thin standalone file preview sub-plugin (`@miorin/dsh-mermaid-render/file`).
 *
 * Registers a `Mermaid` document previewer for `.mmd` and `.mermaid` files in
 * DSH's right sidebar via `ctx.documentPreviews` and `sidebar.right.tab.document`.
 */

import type { Context } from '@deepseek-ai/cordis'
import { useMemo, type ReactNode } from 'react'
import { LOCALE_NS } from '../locales.js'
import type { MermaidRenderService } from '../types.js'
import { decodeUtf8Bytes, mountDocumentViewer, type DocumentBodyProps } from './document.js'

const FILE_VIEWER_ID = '@miorin/dsh-mermaid-render/file'
const FILE_EXTENSIONS = ['mmd', 'mermaid'] as const

export function mountFileScene(ctx: Context, service: MermaidRenderService): () => void {
  const { DiagramCard } = service
  const fallbackT = ctx.locale.bind(LOCALE_NS)

  const MermaidFileBody = ({ resourceAddress, content, t }: DocumentBodyProps): ReactNode => {
    const translate = t ?? fallbackT
    const bytes = content.kind === 'bytes' && 'data' in content ? content.data : undefined
    const decoded = useMemo(
      () => (bytes === undefined ? undefined : decodeUtf8Bytes(bytes)),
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

  return mountDocumentViewer(ctx, {
    id: FILE_VIEWER_ID,
    extensions: FILE_EXTENSIONS,
    title: () => 'Mermaid',
    loading: 'bytes-complete',
    wrap: false,
  }, MermaidFileBody)
}

/** Thin standalone `.mmd`/`.mermaid` file preview sub-plugin (`@miorin/dsh-mermaid-render/file`). */

import type { Context } from '@deepseek-ai/cordis'
import type { ReactNode } from 'react'
import type { MermaidRenderService } from '../types.js'
import { mountDocumentViewer, type DecodedDocumentProps } from './document.js'

export function mountFileScene(ctx: Pick<Context, 'inject' | 'slots'>, { DiagramCard }: MermaidRenderService): () => void {
  const FileBody = ({ text, t }: DecodedDocumentProps): ReactNode => (
    <div className="dsh-mmd-doc" data-mermaid-document="">
      {text.trim() === ''
        ? <p className="dsh-mmd-doc-status" role="status">{t('emptyFile')}</p>
        : <DiagramCard code={text} variant="document" />}
    </div>
  )

  return mountDocumentViewer(ctx, {
    id: '@miorin/dsh-mermaid-render/file',
    extensions: ['mmd', 'mermaid'],
    title: () => 'Mermaid',
    loading: 'bytes-complete',
    wrap: false,
  }, FileBody)
}

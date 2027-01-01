/**
 * Shared registration and UTF-8 decoding wrapper for right-sidebar document preview scenes.
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-workspace-files/client'
import type {} from '@deepseek-ai/dsh-client-resources/client'
import type { DocumentPreviewDefinition, DocumentPreviewProps } from '@deepseek-ai/dsh-client-ui-sidebar-documentpreview/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { LOCALE_NS, type MermaidLabelKey } from '../locales.js'

const DOCUMENT_SLOT = 'sidebar.right.tab.document'

type DocumentBodyProps = DocumentPreviewProps & PropsLocale<typeof LOCALE_NS>
type DecodedFile =
  | { readonly blob: Blob; readonly text: string }
  | { readonly blob: Blob; readonly error: 'invalidUtf8' | 'readFailed' }

export interface DecodedDocumentProps {
  readonly text: string
  readonly absolutePath: string | undefined
  readonly resourceAddress?: string | undefined
  readonly t: (key: MermaidLabelKey) => string
}

/** Decode UTF-8 bytes strictly (stripping any leading BOM); returns null on invalid UTF-8. */
export function decodeUtf8Bytes(data: Uint8Array | ArrayBuffer): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    return null
  }
}

/** Optionally register a right-sidebar `bytes-complete` document viewer with shared UTF-8 error handling. */
export function mountDocumentViewer(
  ctx: Pick<Context, 'inject' | 'slots'>,
  definition: DocumentPreviewDefinition & { readonly loading: 'bytes-complete' },
  Content: ComponentType<DecodedDocumentProps>,
): () => void {
  const Body = ({ resourceAddress, content, useResource, t }: DocumentBodyProps): ReactNode => {
    const absolutePath = useResource<'file'>(resourceAddress).value?.absolutePath
    const blob = content.kind === 'bytes' ? content.data : undefined
    const [decoded, setDecoded] = useState<DecodedFile>()
    useEffect(() => {
      if (!blob) return
      let active = true
      void blob.arrayBuffer().then(buffer => {
        if (!active) return
        const text = decodeUtf8Bytes(buffer)
        setDecoded(text === null ? { blob, error: 'invalidUtf8' } : { blob, text })
      }, () => {
        if (active) setDecoded({ blob, error: 'readFailed' })
      })
      return () => { active = false }
    }, [blob])
    if (!decoded || decoded.blob !== blob) return null
    if ('error' in decoded) {
      return (
        <div className="dsh-mmd-doc">
          <p className="dsh-mmd-doc-status" role="alert">{t(decoded.error)}</p>
        </div>
      )
    }
    return <Content key={resourceAddress} text={decoded.text} absolutePath={absolutePath} resourceAddress={resourceAddress} t={t} />
  }

  const services = ['documentPreviews'] satisfies (keyof Context)[]
  const fiber = ctx.inject(services, (scope: Pick<Context, (typeof services)[number] | 'effect' | 'slots'>) => {
    scope.effect(() => scope.documentPreviews.register(definition), `${definition.id}: metadata`)
    scope.effect(() => scope.slots.inject(DOCUMENT_SLOT, () =>
      scope.slots.register(
        { name: DOCUMENT_SLOT, key: definition.id, locale: LOCALE_NS },
        Body,
      ),
    ), `${definition.id}: body`)
  })
  return () => { void fiber.dispose() }
}

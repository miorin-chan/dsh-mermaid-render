/**
 * Shared registration and UTF-8 decoding wrapper for right-sidebar document preview scenes.
 */

import type { Context } from '@deepseek-ai/cordis'
import { useMemo, type ComponentType, type ReactNode } from 'react'
import { LOCALE_NS, type MermaidLabelKey } from '../locales.js'

const DOCUMENT_SLOT = 'sidebar.right.tab.document'

export interface DocumentPreviewDefinitionLike {
  readonly id: string
  readonly extensions: readonly string[]
  readonly title: () => string
  readonly loading: 'bytes-complete'
  readonly wrap: boolean
}

interface DocumentPreviewRegistryLike {
  register(definition: DocumentPreviewDefinitionLike): () => void
}

interface DocumentBodyProps {
  readonly resourceAddress: string
  readonly content: { readonly kind: 'bytes'; readonly data: Uint8Array } | { readonly kind: string }
  readonly useResource?: (address: string) => { readonly value?: { readonly absolutePath?: string } | undefined }
  readonly t?: (key: MermaidLabelKey) => string
}

export interface DecodedDocumentProps {
  readonly text: string
  readonly absolutePath: string | undefined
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
  ctx: Context,
  definition: DocumentPreviewDefinitionLike,
  Content: ComponentType<DecodedDocumentProps>,
): () => void {
  const fallbackT = ctx.locale.bind(LOCALE_NS)

  const Body = ({ resourceAddress, content, useResource, t }: DocumentBodyProps): ReactNode => {
    const translate = t ?? fallbackT
    const absolutePath = useResource?.(resourceAddress).value?.absolutePath
    const bytes = content.kind === 'bytes' && 'data' in content ? content.data : undefined
    const decoded = useMemo(
      () => (bytes === undefined ? undefined : decodeUtf8Bytes(bytes)),
      [bytes],
    )
    if (decoded === undefined) return null
    if (decoded === null) {
      return (
        <div className="dsh-mmd-doc">
          <p className="dsh-mmd-doc-status" role="alert">{translate('invalidUtf8')}</p>
        </div>
      )
    }
    return <Content key={resourceAddress} text={decoded} absolutePath={absolutePath} t={translate} />
  }

  const fiber = ctx.inject(['documentPreviews' as never], (scope) => {
    const previews = scope.get('documentPreviews' as never) as DocumentPreviewRegistryLike | undefined
    if (!previews || typeof previews.register !== 'function') return
    scope.effect(() => previews.register(definition), `${definition.id}: metadata`)
    scope.effect(() => scope.slots.inject(DOCUMENT_SLOT as never, () =>
      scope.slots.register(
        { name: DOCUMENT_SLOT, key: definition.id, locale: LOCALE_NS } as never,
        Body as never,
      ),
    ), `${definition.id}: body`)
  })
  return () => { void fiber.dispose() }
}

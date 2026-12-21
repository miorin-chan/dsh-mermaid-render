/**
 * Shared helpers for right-sidebar document preview scenes (`file` and `markdown`).
 */

import type { Context } from '@deepseek-ai/cordis'
import type { ComponentType } from 'react'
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

export interface DocumentBodyProps {
  readonly resourceAddress: string
  readonly content: { readonly kind: 'bytes'; readonly data: Uint8Array } | { readonly kind: string }
  readonly useResource?: (address: string) => { readonly value?: { readonly absolutePath?: string } | undefined }
  readonly t?: (key: MermaidLabelKey) => string
}

/** Decode UTF-8 bytes strictly (stripping any leading BOM); returns null on invalid UTF-8. */
export function decodeUtf8Bytes(data: Uint8Array | ArrayBuffer): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    return null
  }
}

/** Optionally register a right-sidebar document previewer when `documentPreviews` is present. */
export function mountDocumentViewer(
  ctx: Context,
  definition: DocumentPreviewDefinitionLike,
  Component: ComponentType<DocumentBodyProps>,
): () => void {
  const fiber = ctx.inject(['documentPreviews' as never], (scope) => {
    const previews = scope.get('documentPreviews' as never) as DocumentPreviewRegistryLike | undefined
    if (!previews || typeof previews.register !== 'function') return
    scope.effect(() => previews.register(definition), `${definition.id}: metadata`)
    scope.effect(() => scope.slots.inject(DOCUMENT_SLOT as never, () =>
      scope.slots.register(
        { name: DOCUMENT_SLOT, key: definition.id, locale: LOCALE_NS } as never,
        Component as never,
      ),
    ), `${definition.id}: body`)
  })
  return () => { void fiber.dispose() }
}

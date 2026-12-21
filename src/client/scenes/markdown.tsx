/**
 * Optional Markdown document preview sub-plugin (`@miorin/dsh-mermaid-render/markdown`).
 *
 * Registers a parallel `Markdown (Mermaid)` viewer for `.md`/`.markdown` files via
 * `ctx.documentPreviews`, delegating Markdown rendering to DSH's native `MarkdownText`
 * wrapped in `MarkdownDelegateProvider` so `mermaid`/`mmd` fences render via `DiagramCard`.
 */

import type { Context } from '@deepseek-ai/cordis'
import { useCallback, useMemo, type ReactNode } from 'react'
import {
  FenceCodeBlock,
  FenceMathBlock,
  MarkdownDelegateProvider,
  MarkdownText,
  type MarkdownDelegateFenceInfo,
  type MarkdownLabels,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { LOCALE_NS } from '../locales.js'
import type { MermaidRenderService } from '../types.js'
import { decodeUtf8Bytes, mountDocumentViewer, type DocumentBodyProps } from './document.js'

const MARKDOWN_VIEWER_ID = '@miorin/dsh-mermaid-render/markdown'
const MARKDOWN_EXTENSIONS = ['md', 'markdown'] as const
const FRONTMATTER_RE = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)??(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/u

/** Split an optional leading YAML frontmatter block from a Markdown document. */
export function splitFrontmatter(text: string): { readonly source: string; readonly body: string } | undefined {
  const match = FRONTMATTER_RE.exec(text)
  if (match === null) return undefined
  return { source: match[1] ?? '', body: text.slice(match[0].length) }
}

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[a-z]:[/\\]/iu.test(path)
}

/** Resolve a local Markdown image destination against the host `api/file` endpoint. */
export function resolveMarkdownImageUrl(
  base: string,
  documentPath: string | undefined,
  destination: string,
): string | undefined {
  if (!/^https?:/u.test(base) && !base.startsWith('dsh-app://app/')) return undefined
  const suffix = destination.search(/[?#]/u)
  let decoded: string
  try {
    decoded = decodeURIComponent(suffix === -1 ? destination : destination.slice(0, suffix))
  } catch {
    return undefined
  }
  if (decoded.length === 0) return undefined
  if (!isAbsolutePath(decoded)) {
    if (/^[a-z][a-z\d+.-]*:/iu.test(decoded) || documentPath === undefined) return undefined
    const slash = Math.max(documentPath.lastIndexOf('/'), documentPath.lastIndexOf('\\'))
    decoded = (slash < 0 ? '' : documentPath.slice(0, slash + 1)) + decoded
  }
  if (!isAbsolutePath(decoded) || /^[/\\]{2}/u.test(decoded) || /[\u0000-\u001f\u007f]/u.test(decoded)) {
    return undefined
  }
  return new URL(`api/file?path=${encodeURIComponent(decoded)}`, base).href
}

export function mountMarkdownScene(ctx: Context, service: MermaidRenderService): () => void {
  const { DiagramCard } = service
  const fallbackT = ctx.locale.bind(LOCALE_NS)

  const MarkdownMermaidBody = ({ resourceAddress, content, useResource, t }: DocumentBodyProps): ReactNode => {
    const translate = t ?? fallbackT
    const absolutePath = useResource?.(resourceAddress).value?.absolutePath
    const bytes = content.kind === 'bytes' && 'data' in content ? content.data : undefined
    const decoded = useMemo(
      () => (bytes === undefined ? undefined : decodeUtf8Bytes(bytes)),
      [bytes],
    )
    const split = useMemo(
      () => (typeof decoded === 'string' ? splitFrontmatter(decoded) : undefined),
      [decoded],
    )
    const labels = useMemo<MarkdownLabels>(() => ({
      code: {
        copyLabel: translate('copy'),
        copiedLabel: translate('copied'),
        toolbarLabels: {
          codeLabel: translate('codeTitle'),
          wrapLabel: translate('wrapCode'),
          unwrapLabel: translate('unwrapCode'),
        },
      },
      footnotes: translate('footnotes'),
    }), [translate])
    const pathImages = useMemo(() => ({
      resolve: (value: string) => {
        const base = typeof document !== 'undefined' ? document.baseURI : ''
        return resolveMarkdownImageUrl(base, absolutePath, value)
      },
    }), [absolutePath])
    const renderCode = useCallback((fence: MarkdownDelegateFenceInfo): ReactNode => {
      const fallback = (
        <FenceCodeBlock
          lang={fence.lang}
          code={fence.code}
          streaming={fence.streaming}
          labels={labels.code}
        />
      )
      if (fence.lang === 'mermaid' || fence.lang === 'mmd') {
        return (
          <DiagramCard
            code={fence.code}
            meta={fence.meta}
            streaming={fence.streaming}
            fallback={fallback}
            variant="inline"
          />
        )
      }
      if (!fence.streaming && fence.lang === 'math') {
        return <FenceMathBlock code={fence.code} />
      }
      return fallback
    }, [labels.code])

    if (decoded === undefined) return null
    if (decoded === null) {
      return (
        <div className="dsh-mmd-doc" data-document-markdown="true">
          <p className="dsh-mmd-doc-status" role="alert">{translate('invalidUtf8')}</p>
        </div>
      )
    }

    return (
      <div key={resourceAddress} className="dsh-mmd-md-doc" data-document-markdown="true">
        {split !== undefined && split.source !== '' && (
          <div className="dsh-mmd-md-frontmatter" data-document-frontmatter="true">
            <pre className="dsh-mmd-md-frontmatter-source">{split.source}</pre>
          </div>
        )}
        <MarkdownDelegateProvider renderCode={renderCode}>
          <MarkdownText
            text={split?.body ?? decoded}
            streaming={false}
            labels={labels}
            pathImages={pathImages}
          />
        </MarkdownDelegateProvider>
      </div>
    )
  }

  return mountDocumentViewer(ctx, {
    id: MARKDOWN_VIEWER_ID,
    extensions: MARKDOWN_EXTENSIONS,
    title: () => 'Markdown (Mermaid)',
    loading: 'bytes-complete',
    wrap: false,
  }, MarkdownMermaidBody)
}

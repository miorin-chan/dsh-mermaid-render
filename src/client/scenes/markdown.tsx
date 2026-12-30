/**
 * Optional Markdown document preview sub-plugin (`@miorin/dsh-mermaid-render/markdown`).
 *
 * Wraps DSH's native `MarkdownText` in `MarkdownDelegateProvider` so embedded
 * `mermaid`/`mmd` fences render via `DiagramCard`.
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
import type { MermaidRenderService } from '../types.js'
import { mountDocumentViewer, type DecodedDocumentProps } from './document.js'

const FRONTMATTER_RE = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)??(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/u

/** Split an optional leading YAML frontmatter block from a Markdown document. */
export function splitFrontmatter(text: string): { readonly source: string; readonly body: string } | undefined {
  const match = FRONTMATTER_RE.exec(text)
  return match === null ? undefined : { source: match[1] ?? '', body: text.slice(match[0].length) }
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

export function mountMarkdownScene(ctx: Pick<Context, 'inject' | 'slots'>, { DiagramCard }: MermaidRenderService): () => void {
  const MarkdownBody = ({ text, absolutePath, t }: DecodedDocumentProps): ReactNode => {
    const split = useMemo(() => splitFrontmatter(text), [text])
    const labels = useMemo<MarkdownLabels>(() => ({
      code: {
        copyLabel: t('copy'),
        copiedLabel: t('copied'),
        toolbarLabels: {
          codeLabel: t('codeTitle'),
          wrapLabel: t('wrapCode'),
          unwrapLabel: t('unwrapCode'),
        },
      },
      footnotes: t('footnotes'),
    }), [t])
    const pathImages = useMemo(() => ({
      resolve: (value: string) =>
        resolveMarkdownImageUrl(typeof document !== 'undefined' ? document.baseURI : '', absolutePath, value),
    }), [absolutePath])
    const renderCode = useCallback((fence: MarkdownDelegateFenceInfo): ReactNode => {
      if (!fence.streaming && fence.lang === 'math') return <FenceMathBlock code={fence.code} />
      const fallback = (
        <FenceCodeBlock lang={fence.lang} code={fence.code} streaming={fence.streaming} labels={labels.code} />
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
      return fallback
    }, [labels.code])

    return (
      <div className="dsh-mmd-md-doc" data-document-markdown="true">
        {split !== undefined && split.source !== '' && (
          <div className="dsh-mmd-md-frontmatter" data-document-frontmatter="true">
            <pre className="dsh-mmd-md-frontmatter-source">{split.source}</pre>
          </div>
        )}
        <MarkdownDelegateProvider renderCode={renderCode}>
          <MarkdownText text={split?.body ?? text} streaming={false} labels={labels} pathImages={pathImages} />
        </MarkdownDelegateProvider>
      </div>
    )
  }

  return mountDocumentViewer(ctx, {
    id: '@miorin/dsh-mermaid-render/markdown',
    extensions: ['md', 'markdown'],
    title: () => 'Markdown (Mermaid)',
    loading: 'bytes-complete',
    wrap: false,
  }, MarkdownBody)
}

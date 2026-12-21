/**
 * Optional shared DSH-native diagram card provided on `ctx.dshMermaidRender.DiagramCard`.
 *
 * Handles streaming passthrough, viewport-gated lazy rendering, diagram/source
 * toggle, Pele pan/zoom, fullscreen lightbox modal, clipboard/image export, and
 * calm error fallback with `data-archive-safe` for archived sessions.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode, RefObject } from 'react'
import {
  IconCheckOutlineRegular,
  IconCopyOutlineRegular,
  IconDownloadOutlineRegular,
  IconEyeOutlineRegular,
  IconFullscreenOutlineRegular,
  IconPlusOutlineRegular,
  IconRefreshOutlineRegular,
  IconWarningOutlineRegular,
  Menu,
  Modal,
  Tooltip,
  useClipboardCopy,
  writeClipboard,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { MenuItem } from '@deepseek-ai/dsh-client-ui-primitives'
import type { MermaidLabelKey } from './locales.js'
import { parseFenceTitle, toMermaidRenderError } from './service.js'
import { THEME_CLASS } from './styles.js'
import type {
  MermaidDiagramCardProps,
  MermaidMountOptions,
  MermaidMountedHandle,
  MermaidRenderError,
  MermaidRenderService,
} from './types.js'

export type TranslateCard = (key: MermaidLabelKey) => string

export interface LocaleBinding {
  readonly translate: TranslateCard
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => unknown
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function copyPngOrDownload(blob: Blob): Promise<void> {
  const ClipboardItemCtor = (globalThis as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem
  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.write === 'function' && ClipboardItemCtor) {
    try {
      await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })])
      return
    } catch {
      // Fall back to direct file download when clipboard image write is unavailable or denied.
    }
  }
  downloadBlob(blob, 'diagram.png')
}

/** Shared Pele mount lifecycle used by both the inline stage and the fullscreen modal. */
function useMountedDiagram(
  active: boolean,
  stageRef: RefObject<HTMLDivElement | null>,
  service: MermaidRenderService,
  code: string,
  options: MermaidMountOptions,
  callbacks?: { onStart?: () => void; onReady?: () => void; onError?: (err: MermaidRenderError) => void },
): RefObject<MermaidMountedHandle | null> {
  const handleRef = useRef<MermaidMountedHandle | null>(null)
  const optionsRef = useRef(options)
  const callbacksRef = useRef(callbacks)
  optionsRef.current = options
  callbacksRef.current = callbacks

  useEffect(() => {
    if (!active) return
    const el = stageRef.current
    if (!el) return
    let cancelled = false
    let reportedError = false
    callbacksRef.current?.onStart?.()

    const fail = (err: MermaidRenderError) => {
      if (cancelled || reportedError) return
      reportedError = true
      handleRef.current?.destroy()
      handleRef.current = null
      el.replaceChildren()
      callbacksRef.current?.onError?.(err)
    }

    void service.mount(el, code, {
      ...optionsRef.current,
      onRender: () => { if (!cancelled) callbacksRef.current?.onReady?.() },
      onError: fail,
    }).then((handle) => {
      if (cancelled) { handle.destroy(); return }
      if (handle.error !== undefined) {
        handle.destroy()
        fail(handle.error)
        return
      }
      handleRef.current = handle
      if (handle.result !== undefined) callbacksRef.current?.onReady?.()
    }).catch((err: unknown) => {
      fail(toMermaidRenderError(err, 'load'))
    })

    return () => {
      cancelled = true
      handleRef.current?.destroy()
      handleRef.current = null
      el.replaceChildren()
    }
  }, [active, code, service, stageRef])

  return handleRef
}

function ActionButton({
  label,
  pressed,
  expanded,
  hasPopup,
  onClick,
  children,
}: {
  readonly label: string
  readonly pressed?: boolean | undefined
  readonly expanded?: boolean | undefined
  readonly hasPopup?: 'menu' | undefined
  readonly onClick: () => void
  readonly children: ReactNode
}): ReactNode {
  return (
    <Tooltip label={label} side="top" portal>
      <button
        type="button"
        className="dsh-mmd-action"
        aria-label={label}
        aria-pressed={pressed}
        aria-expanded={expanded}
        aria-haspopup={hasPopup}
        onClick={onClick}
      >
        {children}
      </button>
    </Tooltip>
  )
}

function DiagramModal({
  open,
  onClose,
  code,
  title,
  service,
  t,
  onExport,
}: {
  readonly open: boolean
  readonly onClose: () => void
  readonly code: string
  readonly title: string
  readonly service: MermaidRenderService
  readonly t: TranslateCard
  readonly onExport: (format: 'png' | 'svg', handle: MermaidMountedHandle | null, host: Element | null) => void
}): ReactNode {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const handleRef = useMountedDiagram(open, stageRef, service, code, {
    autoDirection: false,
    zoom: { always: true, controls: false, maxScale: 6 },
  })

  return (
    <Modal open={open} onClose={onClose} title={title} closeLabel={t('close')} className="dsh-mmd-modal">
      <div className="dsh-mmd-modal-body" data-archive-safe="">
        <div ref={stageRef} className={`dsh-mmd-modal-stage ${THEME_CLASS}`} />
        <div className="dsh-mmd-modal-bar">
          <div className="dsh-mmd-modal-group">
            <button type="button" className="dsh-mmd-pill-btn" aria-label={t('zoomIn')}
              onClick={() => handleRef.current?.zoom?.zoomBy(1.3)}>
              <IconPlusOutlineRegular size={13} aria-hidden />
              <span>{t('zoomIn')}</span>
            </button>
            <button type="button" className="dsh-mmd-pill-btn" aria-label={t('zoomOut')}
              onClick={() => handleRef.current?.zoom?.zoomBy(1 / 1.3)}>
              <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <span>{t('zoomOut')}</span>
            </button>
            <button type="button" className="dsh-mmd-pill-btn" aria-label={t('zoomReset')}
              onClick={() => handleRef.current?.zoom?.reset()}>
              <IconRefreshOutlineRegular size={13} aria-hidden />
              <span>{t('zoomReset')}</span>
            </button>
          </div>
          <div className="dsh-mmd-modal-group">
            <button type="button" className="dsh-mmd-pill-btn"
              onClick={() => onExport('png', handleRef.current, stageRef.current)}>
              {t('copyPng')}
            </button>
            <button type="button" className="dsh-mmd-pill-btn"
              onClick={() => onExport('svg', handleRef.current, stageRef.current)}>
              {t('copySvg')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

export function createDiagramCard(service: MermaidRenderService, locale: LocaleBinding) {
  return function MermaidDiagramCard({
    code,
    meta,
    streaming = false,
    fallback,
    variant = 'inline',
    className,
  }: MermaidDiagramCardProps): ReactNode {
    const localeSnapshot = useSyncExternalStore(locale.subscribe, locale.getSnapshot)
    const t = useCallback((key: MermaidLabelKey) => {
      void localeSnapshot
      return locale.translate(key)
    }, [localeSnapshot])

    const title = useMemo(() => parseFenceTitle(meta), [meta])
    const [mode, setMode] = useState<'diagram' | 'source'>('diagram')
    const [inView, setInView] = useState<boolean>(() => typeof IntersectionObserver === 'undefined')
    const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
    const [error, setError] = useState<MermaidRenderError | null>(null)
    const [errorExpanded, setErrorExpanded] = useState(false)
    const [fullscreen, setFullscreen] = useState(false)
    const [exportOpen, setExportOpen] = useState(false)
    const [statusNote, setStatusNote] = useState<string | null>(null)

    const rootRef = useRef<HTMLDivElement | null>(null)
    const stageRef = useRef<HTMLDivElement | null>(null)
    const noteTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    const { copied, onCopy } = useClipboardCopy(code)

    const flashNote = useCallback((text: string) => {
      setStatusNote(text)
      if (noteTimerRef.current !== undefined) clearTimeout(noteTimerRef.current)
      noteTimerRef.current = setTimeout(() => { setStatusNote(null) }, 1800)
    }, [])

    useEffect(() => () => {
      if (noteTimerRef.current !== undefined) clearTimeout(noteTimerRef.current)
    }, [])

    // Gate lazy chunk download on viewport proximity once settled.
    useEffect(() => {
      if (streaming || inView) return
      const el = rootRef.current
      if (!el || typeof IntersectionObserver === 'undefined') {
        setInView(true)
        return
      }
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setInView(true)
            observer.disconnect()
          }
        },
        { rootMargin: '240px 0px' },
      )
      observer.observe(el)
      return () => observer.disconnect()
    }, [streaming, inView])

    const mountedRef = useMountedDiagram(
      !streaming && inView && mode === 'diagram',
      stageRef,
      service,
      code,
      { zoom: { always: true, controls: false } },
      {
        onStart: () => {
          setError(null)
          setErrorExpanded(false)
          setStatus(service.ready ? 'ready' : 'loading')
        },
        onReady: () => {
          setError(null)
          setStatus('ready')
        },
        onError: (err) => {
          setError(err)
          setStatus('error')
        },
      },
    )

    const handleExport = useCallback((format: 'png' | 'svg', handle: MermaidMountedHandle | null, host: Element | null) => {
      const source = handle?.result?.svg ?? code
      const target = host ?? rootRef.current
      const run = format === 'png'
        ? service.exportPng(source, target).then(copyPngOrDownload)
        : service.exportSvg(source, target).then(async (svg) => {
            if (!(await writeClipboard(svg))) throw new Error('Clipboard write refused')
          })
      void run.then(() => flashNote(t('copied')), () => flashNote(t('exportFailed')))
    }, [code, flashNote, t])

    const exportItems = useMemo<readonly MenuItem[]>(() => [
      { id: 'png', label: t('copyPng') },
      { id: 'svg', label: t('copySvg') },
    ], [t])

    // While streaming, stay zero-flicker and delegate directly to the native code block.
    if (streaming) {
      return fallback ?? <pre className="dsh-mmd-pre"><code>{code}</code></pre>
    }

    const hasFallback = fallback !== undefined && fallback !== null
    const showingSource = mode === 'source' || status === 'error'
    // Avoid double headers: hide outer header on error fallback, and hide fallback's inner banner on source toggle.
    const showHeader = !(status === 'error' && hasFallback)
    const sourceNode = hasFallback ? fallback : <pre className="dsh-mmd-pre"><code>{code}</code></pre>

    return (
      <div
        ref={rootRef}
        className={className ? `dsh-mmd-card ${THEME_CLASS} ${className}` : `dsh-mmd-card ${THEME_CLASS}`}
        data-variant={variant}
        data-mermaid-status={status}
        data-archive-safe=""
      >
        {showHeader && (
          <div className="dsh-mmd-header">
            <div className="dsh-mmd-heading">
              <span className="dsh-mmd-lang">mermaid</span>
              {title !== undefined && <span className="dsh-mmd-title" title={title}>{title}</span>}
            </div>
            <div className="dsh-mmd-actions">
              {statusNote !== null && <span className="dsh-mmd-status" role="status">{statusNote}</span>}
              {status !== 'error' && (
                <ActionButton
                  label={showingSource ? t('showDiagram') : t('showSource')}
                  pressed={showingSource}
                  onClick={() => setMode((prev) => prev === 'diagram' ? 'source' : 'diagram')}
                >
                  {showingSource ? (
                    <IconEyeOutlineRegular size={14} aria-hidden />
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M9 3.5 7 12.5" />
                    </svg>
                  )}
                </ActionButton>
              )}
              {!showingSource && status === 'ready' && (
                <>
                  <ActionButton label={t('fullscreen')} onClick={() => setFullscreen(true)}>
                    <IconFullscreenOutlineRegular size={14} aria-hidden />
                  </ActionButton>
                  <Menu
                    open={exportOpen}
                    onClose={() => setExportOpen(false)}
                    align="end"
                    portal
                    items={exportItems}
                    onSelect={(id) => {
                      setExportOpen(false)
                      if (id === 'png' || id === 'svg') handleExport(id, mountedRef.current, stageRef.current)
                    }}
                    anchor={(
                      <ActionButton
                        label={t('exportMenu')}
                        hasPopup="menu"
                        expanded={exportOpen}
                        onClick={() => setExportOpen((prev) => !prev)}
                      >
                        <IconDownloadOutlineRegular size={14} aria-hidden />
                      </ActionButton>
                    )}
                  />
                </>
              )}
              <ActionButton label={copied ? t('copied') : t('copySource')} onClick={onCopy}>
                {copied ? <IconCheckOutlineRegular size={14} aria-hidden /> : <IconCopyOutlineRegular size={14} aria-hidden />}
              </ActionButton>
            </div>
          </div>
        )}

        {showingSource ? (
          <div className={showHeader && hasFallback ? 'dsh-mmd-source dsh-mmd-source-headless' : 'dsh-mmd-source'}>
            {sourceNode}
          </div>
        ) : (
          <div className="dsh-mmd-stage-wrap">
            {status === 'loading' && <div className="dsh-mmd-loading" role="status">{t('loading')}</div>}
            <div ref={stageRef} className="dsh-mmd-stage" />
          </div>
        )}

        {status === 'error' && error !== null && (
          <div className="dsh-mmd-error-bar" role="status">
            <div className="dsh-mmd-error-row">
              <span className="dsh-mmd-error-summary" title={error.message}>
                <IconWarningOutlineRegular size={13} aria-hidden />
                <span>{t('renderFailed')}{error.line ? ` (L${error.line})` : ''}</span>
              </span>
              <button
                type="button"
                className="dsh-mmd-error-toggle"
                aria-expanded={errorExpanded}
                onClick={() => setErrorExpanded((prev) => !prev)}
              >
                {t('details')}
              </button>
            </div>
            {errorExpanded && (
              <pre className="dsh-mmd-error-detail">
                {error.snippet && !error.message.includes(error.snippet) ? `${error.message}\n${error.snippet}` : error.message}
              </pre>
            )}
          </div>
        )}

        {fullscreen && (
          <DiagramModal
            open={fullscreen}
            onClose={() => setFullscreen(false)}
            code={code}
            title={title ?? 'mermaid'}
            service={service}
            t={t}
            onExport={handleExport}
          />
        )}
      </div>
    )
  }
}

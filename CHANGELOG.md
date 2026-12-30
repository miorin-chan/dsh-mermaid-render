# Changelog

All notable changes to `@miorin/dsh-mermaid-render` are documented in this file.

## 0.1.4 — 2026-12-30

- Read document previews from blobs and ignore stale reads when switching files or closing the preview.

## 0.1.3 — 2026-12-29

- Expose per-row switches in atlas settings.
- Mount styles via shared mountPluginStyle.
- Adopt declarative plugin build template.

## 0.1.2 — 2026-12-28

- Keep the expanded diagram at its intended width when the host applies its default dialog styles.

## 0.1.1 — 2026-12-26

- Support the DSH 0.4.0 release line.

## 0.1.0

- Add the `dshMermaidRender` Client service powered by `pele@1.13.0` via an on-demand `client.pele.js` chunk.
- Provide the optional DSH-native `DiagramCard` view shell with source/diagram toggle,
  pan/zoom, fullscreen lightbox, theme-preserving SVG/PNG export, and calm error fallback.
- Add the toggleable `@miorin/dsh-mermaid-render/chat` subpath scene row covering `mermaid` and `mmd` fences
  across Chat views.
- Add the toggleable `@miorin/dsh-mermaid-render/file` subpath scene row for right-sidebar `.mmd`
  and `.mermaid` file previews via `ctx.documentPreviews` and `sidebar.right.tab.document`.
- Add the opt-in `@miorin/dsh-mermaid-render/markdown` subpath scene row (disabled
  by default) providing a parallel `Markdown (Mermaid)` right-sidebar viewer for `.md` and `.markdown` files.

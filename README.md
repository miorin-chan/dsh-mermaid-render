# dsh-mermaid-render

English | [中文](README.zh.md)

Lightweight Mermaid rendering service (`ctx.dshMermaidRender`) and optional shared diagram card
for DeepSeek Harness (DSH), powered by [obsidianmd/pele](https://github.com/obsidianmd/pele),
packaged together with toggleable scene sub-plugin rows.

## Included rows

Installing this single bundle adds four independently toggleable rows in **Plugins**:

- **Mermaid renderer** (`@miorin/dsh-mermaid-render`) —
  provides the lazy-loaded `ctx.dshMermaidRender` service (`render`, `mount`, `detectType`,
  `supports`, `exportSvg`, `exportPng`) and optional `DiagramCard` component.
  Zero runtime npm dependencies; the Pele engine (`client.pele.js`) loads on first diagram render.
- **Mermaid in chat** (`@miorin/dsh-mermaid-render/chat`) — thin scene sub-plugin registering `mermaid`
  and `mmd` layers on `conversation.chat.markdown.fence`.
  Covers assistant replies, expanded reasoning, tool details, right-sidebar subagent/side chats, translated cards,
  and archived read-only sessions.
- **Mermaid file preview** (`@miorin/dsh-mermaid-render/file`) —
  thin document-preview sub-plugin registering a `Mermaid` viewer for standalone `.mmd`
  and `.mermaid` files via `ctx.documentPreviews` and `sidebar.right.tab.document`,
  while preserving the native plain-text viewer switch and file reload controls.
- **Mermaid in Markdown preview** (`@miorin/dsh-mermaid-render/markdown`, disabled by default) —
  opt-in parallel right-sidebar viewer (`Markdown (Mermaid)`) for `.md` and `.markdown` files
  that wraps DSH's native `MarkdownText` with `MarkdownDelegateProvider` to render embedded `mermaid`/`mmd` fences
  while keeping the native `Markdown` viewer one click away in the header dropdown.
  Trade-offs: verbatim `<pre>` YAML frontmatter and full-file byte reads instead of paged reads.

## Features

- **Zero startup overhead**: sessions without Mermaid never fetch or parse `client.pele.js`.
- **Native theme sync**: maps DSH `--dsw-alias-*` tokens to `--pele-*` CSS variables so light/dark
  and custom themes update without re-rendering.
- **Calm streaming and error fallback**: shows the native highlighted code block while streaming or on syntax errors,
  with a collapsible plain-text error summary.
- **Diagram controls**: toggle source/diagram, pan and zoom (`⌘`/`Ctrl` + wheel, pinch, drag, double-click;
  plain wheel still scrolls chat), fullscreen lightbox, copy source, and theme-preserving PNG/SVG export.
- **Egress-free defaults**: disables external links and images (`links: false`, `images: false`),
  ignores script callbacks, and enforces source/output/edge limits.

## Requirements & install

Requires DeepSeek Harness `>=0.3.0-rc.4 <0.3.1-0`.

From a local checkout:

```sh
pnpm install
npm run check
```

Then install the directory through DSH's Plugin Manager (`install_bundle`).

## Documentation

- [Product design](DESIGN.md)
- [Documentation index](docs/README.md)
- [Implementation notes](docs/IMPLEMENTATION.md)
- [Third-party notices](THIRD-PARTY-NOTICES.md)

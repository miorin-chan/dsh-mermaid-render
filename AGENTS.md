# Agent Guidelines

Bundle-specific rules for `@miorin/dsh-mermaid-render`, supplementing the enclosing workspace `AGENTS.md`,
`AGENTS.local.md`, `plugins/AGENTS.md`, and `.agents/skills/`.

## Scope

This bundle provides the `dshMermaidRender` rendering service (powered by Pele)
with an optional shared diagram card, plus toggleable scene rows: `@miorin/dsh-mermaid-render/chat`,
`@miorin/dsh-mermaid-render/file`, and the opt-in `@miorin/dsh-mermaid-render/markdown`.
Keep the service free of scene-specific logic, and keep each scene sub-plugin thin.

## Documentation and locales

- Read [DESIGN.md](DESIGN.md) before changing product behavior, and index implementation notes
  and verification records in [docs/README.md](docs/README.md).
- Screenshots are defined in `scripts/shots.mts`; refresh them with `npx @miorin/dsh-plugin-shots --write`.

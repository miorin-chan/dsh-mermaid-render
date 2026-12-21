/**
 * DSH-native styling and `--dsw-alias-*` → `--pele-*` theme token mapping.
 *
 * Mirrors DSH's `CodeCard.module.css` geometry with zero outer margin (the
 * `.fenceSeat` container owns spacing between sibling Markdown blocks).
 */

export const THEME_CLASS = 'dsh-mmd-theme'

export const MERMAID_STYLES = `
.${THEME_CLASS} {
  --pele-bg: var(--dsw-alias-markdown-code-block, #f7f8fa);
  --pele-fg: var(--dsw-alias-label-primary, #1f2329);
  --pele-muted: var(--dsw-alias-label-tertiary, #646a73);
  --pele-line: var(--dsw-alias-label-secondary, #4e5969);
  --pele-surface: var(--dsw-alias-bg-layer-2, #ffffff);
  --pele-surface-alt: var(--dsw-alias-bg-module-platform, var(--dsw-alias-card-fill, #eef0f4));
  --pele-border: var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.16));
  --pele-accent: var(--dsw-alias-state-business-primary, #4d6bfe);
  --pele-critical: var(--dsw-alias-state-error-primary, #e5484d);
  --pele-error: var(--dsw-alias-state-error-primary, #e5484d);
  --pele-font: var(--dsw-font-family, sans-serif);
  --pele-font-mono: var(--ds-font-family-code, monospace);
  --pele-radius: var(--dsw-radius-sm, 8px);
}

.dsh-mmd-card {
  position: relative;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-markdown-code-block);
  border-radius: var(--dsw-radius-lg);
  overflow: hidden;
}

.dsh-mmd-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 18px 8px 22px;
  background: var(--dsl-code-block-background, var(--dsw-alias-markdown-code-block));
  color: var(--dsw-alias-label-secondary);
  font: 11px/18px var(--dsw-font-family);
}

.dsh-mmd-heading {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
}

.dsh-mmd-lang {
  color: var(--dsw-alias-label-tertiary);
  font-family: var(--ds-font-family-code);
  flex: none;
}

.dsh-mmd-title {
  color: var(--dsw-alias-label-tertiary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-mmd-actions,
.dsh-mmd-modal-group {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.dsh-mmd-status {
  margin-right: 4px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  white-space: nowrap;
}

.dsh-mmd-action,
.dsh-mmd-error-toggle,
.dsh-mmd-pill-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}

.dsh-mmd-action {
  width: 24px;
  height: 24px;
  padding: 0;
}

.dsh-mmd-action[aria-pressed="true"] {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-hover);
}

.dsh-mmd-action:active:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-active);
}

.dsh-mmd-error-toggle {
  flex: none;
  padding: 2px 6px;
  border-radius: var(--dsw-radius-xs, 4px);
  font: 11px/16px var(--dsw-font-family);
}

.dsh-mmd-pill-btn {
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  color: var(--dsw-alias-label-primary);
  font: 12px/18px var(--dsw-font-family);
}

@media (hover: hover) {
  .dsh-mmd-action:hover:not(:disabled),
  .dsh-mmd-error-toggle:hover,
  .dsh-mmd-pill-btn:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}

.dsh-mmd-action:focus-visible,
.dsh-mmd-error-toggle:focus-visible,
.dsh-mmd-pill-btn:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

.dsh-mmd-stage-wrap {
  position: relative;
  padding: 12px 18px 18px;
}

.dsh-mmd-stage,
.dsh-mmd-modal-stage {
  display: flex;
  justify-content: center;
  align-items: center;
  overflow: hidden;
}

.dsh-mmd-stage {
  min-height: 72px;
}

.dsh-mmd-card[data-variant="inline"] .dsh-mmd-stage {
  max-height: 480px;
}

.dsh-mmd-stage > svg.pele,
.dsh-mmd-modal-stage > svg.pele {
  display: block;
  max-width: 100%;
  height: auto;
}

.dsh-mmd-card[data-variant="inline"] .dsh-mmd-stage > svg.pele {
  max-height: 448px;
}

.dsh-mmd-loading {
  padding: 20px 18px;
  color: var(--dsw-alias-label-tertiary);
  font: 12px/18px var(--dsw-font-family);
  text-align: center;
}

.dsh-mmd-source > * {
  margin: 0 !important;
}

.dsh-mmd-source-headless [data-code-block-banner] {
  display: none;
}

.dsh-mmd-pre {
  margin: 0;
  padding: 6px 22px 20px;
  overflow-x: auto;
  font: var(--dsw-font-markdown-code-block, 13px/20px var(--ds-font-family-code));
  color: var(--dsw-alias-label-primary);
}

.dsh-mmd-error-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 18px 8px 22px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-markdown-code-block);
  color: var(--dsw-alias-label-tertiary);
  font: 12px/18px var(--dsw-font-family);
}

.dsh-mmd-error-row,
.dsh-mmd-modal-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.dsh-mmd-error-summary {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--dsw-alias-state-error-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-mmd-error-detail {
  margin: 0;
  padding: 8px 10px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font: 11px/16px var(--ds-font-family-code);
  white-space: pre-wrap;
  overflow-x: auto;
}

.dsh-mmd-modal {
  width: min(92vw, 1120px) !important;
  max-width: 92vw !important;
}

.dsh-mmd-modal-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.dsh-mmd-modal-stage {
  width: 100%;
  height: min(72vh, 720px);
  padding: 16px;
  box-sizing: border-box;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-markdown-code-block);
}

.dsh-mmd-modal-stage > svg.pele {
  max-height: 100%;
}

.dsh-mmd-doc {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 100%;
  padding: 12px;
  font-family: var(--dsw-font-family, inherit);
  white-space: normal;
}

.dsh-mmd-doc-status {
  margin: auto;
  padding: 24px 12px;
  color: var(--dsw-alias-label-tertiary);
  font: 13px/20px var(--dsw-font-family);
  text-align: center;
}

.dsh-mmd-md-doc {
  min-width: 0;
  padding: 10px 12px;
  font-family: var(--dsw-font, var(--dsw-font-family, inherit));
  white-space: normal;
}

.dsh-mmd-md-frontmatter {
  margin: 0 0 16px;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-markdown-small, 12px/18px var(--dsw-font-family));
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-mmd-md-frontmatter-source {
  margin: 0;
  font-family: var(--ds-font-family-code);
  white-space: inherit;
}
`

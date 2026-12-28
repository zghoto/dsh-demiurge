// Stylesheet for Workspace Graph v2 (project-scoped multi-agent session canvas).
// Built strictly with DSH 0.3.0-rc.4 `--dsw-alias-*` semantic tokens so light
// and dark themes look indistinguishable from native DSH surfaces.

const WSG_STYLE_ID = 'dsh-demiurge-ws-graph-styles'
const WSG_CSS = `
.dshwg-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 360px;
  width: 100%;
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary, #111827);
  font-size: 13px;
  position: relative;
  overflow: hidden;
  user-select: none;
}
.dshwg-toolbar {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  height: 44px;
  box-sizing: border-box;
  padding: 0 12px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  z-index: 6;
}
.dshwg-toolbar::-webkit-scrollbar { display: none; }
.dshwg-tb-sep {
  width: 1px;
  height: 18px;
  flex-shrink: 0;
  margin: 0 2px;
  background: var(--dsw-alias-border-l3, rgba(127,127,127,.22));
}
.dshwg-seg {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  padding: 2px;
  border-radius: 8px;
  flex-shrink: 0;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06));
}
.dshwg-seg-btn {
  height: 22px;
  padding: 0 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #64748b);
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  transition: background .12s ease, color .12s ease, box-shadow .12s ease;
}
.dshwg-seg-btn:hover {
  color: var(--dsw-alias-label-primary, inherit);
}
.dshwg-seg-btn[data-active="true"] {
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
  box-shadow: 0 1px 2px rgba(0,0,0,.08);
}
.dshwg-btn[data-variant="danger"] {
  background: var(--dsw-alias-state-error-primary, #dc2626);
  color: #fff;
  border-color: transparent;
}
.dshwg-btn[data-variant="danger"]:hover {
  opacity: 0.92;
}
.dshwg-icon-btn {
  width: 28px;
  padding: 0;
  font-size: 13px;
}
.dshwg-select {
  height: 28px;
  padding: 0 26px 0 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
  background: var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  max-width: 240px;
  cursor: pointer;
  outline: none;
  transition: background .12s ease, border-color .12s ease;
}
.dshwg-select:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
  border-color: var(--dsw-alias-border-l2, rgba(127,127,127,.3));
}
.dshwg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
  background: var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background .12s ease, border-color .12s ease, color .12s ease;
}
.dshwg-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
  border-color: var(--dsw-alias-border-l2, rgba(127,127,127,.3));
}
.dshwg-btn:active {
  background: var(--dsw-alias-interactive-bg-active, rgba(127,127,127,.14));
}
.dshwg-btn[data-variant="primary"] {
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4d6bfe));
  color: var(--dsw-alias-label-on-color, #fff);
  border-color: transparent;
}
.dshwg-btn[data-variant="primary"]:hover {
  background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-brand-primary, #3d5be6));
}
.dshwg-btn[data-variant="ghost"] {
  border-color: transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #64748b);
}
.dshwg-btn[data-variant="ghost"]:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
  color: var(--dsw-alias-label-primary, inherit);
}
.dshwg-btn[data-active="true"] {
  border-color: var(--dsw-alias-button-ghost-active-border, var(--dsw-alias-border-selected, #4d6bfe));
  background: var(--dsw-alias-button-ghost-active-fill, rgba(77,107,254,.1));
  color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
}
.dshwg-btn[data-active="true"]:hover {
  background: var(--dsw-alias-button-ghost-active-hover, rgba(77,107,254,.16));
}
.dshwg-btn[data-size="xs"] {
  height: 24px;
  padding: 0 8px;
  font-size: 11.5px;
  border-radius: 6px;
}
.dshwg-btn:disabled { opacity: .45; cursor: not-allowed; }
.dshwg-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
  color: var(--dsw-alias-label-secondary, #64748b);
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.05));
}
.dshwg-pill[data-tone="run"] {
  color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
  border-color: var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.35));
  background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.08));
}
.dshwg-pill[data-tone="warn"] {
  color: var(--dsw-alias-state-warn-label, var(--dsw-alias-state-warn-primary, #d97706));
  border-color: var(--dsw-alias-state-warn-secondary, rgba(217,119,6,.32));
  background: var(--dsw-alias-state-warn-tertiary, rgba(217,119,6,.08));
}
.dshwg-pill[data-tone="ok"] {
  color: var(--dsw-alias-state-success-primary, #16a34a);
  border-color: var(--dsw-alias-state-success-secondary, rgba(22,163,74,.32));
  background: var(--dsw-alias-state-success-tertiary, rgba(22,163,74,.08));
}
.dshwg-pill[data-tone="ext"] {
  color: var(--dsw-alias-state-business-primary, #7c3aed);
  border-color: rgba(124,58,237,.28);
  background: var(--dsw-alias-state-business-tertiary, rgba(124,58,237,.08));
}
.dshwg-pill-btn {
  cursor: pointer;
  font-family: inherit;
  transition: border-color .12s, background .12s, color .12s;
}
.dshwg-pill-btn:hover {
  border-color: var(--dsw-alias-brand-primary, #4d6bfe);
  background: var(--dsw-alias-interactive-bg-hover, rgba(77,107,254,.08));
}
.dshwg-pill-caret {
  font-size: 9px;
  opacity: .65;
  margin-left: 1px;
}
.dshwg-node[data-popover-open="true"] {
  z-index: 30;
}
.dshwg-node-popover {
  position: absolute;
  left: 10px;
  right: 10px;
  top: calc(100% + 6px);
  z-index: 40;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.28));
  background: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-base, #fff));
  box-shadow: 0 10px 28px rgba(15,23,42,.16);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshwg-node-popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary, #64748b);
}
.dshwg-role-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.dshwg-body {
  flex: 1;
  min-height: 0;
  display: flex;
  position: relative;
}
.dshwg-canvas-col {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
}
.dshwg-viewport {
  flex: 1;
  min-width: 0;
  min-height: 0;
  position: relative;
  overflow: hidden;
  cursor: grab;
  background-color: var(--dsw-alias-bg-base, #fff);
  background-image: radial-gradient(var(--dsw-alias-border-l3, rgba(127,127,127,.22)) 1px, transparent 1px);
  background-size: 22px 22px;
}
.dshwg-viewport[data-panning="true"] { cursor: grabbing; }
.dshwg-stage {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  will-change: transform;
}
.dshwg-edges-svg {
  position: absolute;
  top: 0;
  left: 0;
  overflow: visible;
  pointer-events: none;
}
.dshwg-edge-group {
  transition: opacity 0.16s ease;
}
.dshwg-complete-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  background: linear-gradient(90deg, rgba(22,163,74,.14), rgba(34,197,94,.08));
  border-bottom: 1px solid rgba(22,163,74,.32);
  color: var(--dsw-alias-label-primary, #14532d);
  font-size: 12px;
  flex-shrink: 0;
}
.dshwg-complete-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: #16a34a;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}
.dshwg-complete-body {
  flex: 1;
  min-width: 0;
}
.dshwg-complete-title {
  font-weight: 700;
  color: #15803d;
  line-height: 1.3;
}
.dshwg-complete-summary {
  margin-top: 2px;
  font-size: 11.5px;
  opacity: 0.9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dshwg-pill[data-tone="err"] {
  color: #b91c1c;
  background: rgba(239,68,68,.14);
  border-color: rgba(220,38,38,.36);
}
.dshwg-tpl-section {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06));
  border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.18));
}
.dshwg-tpl-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 290px;
  overflow-y: auto;
}
.dshwg-tpl-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.2));
}
.dshwg-review-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.dshwg-review-summary {
  padding: 9px 11px;
  border-radius: 8px;
  font-size: 12px;
  line-height: 1.55;
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06));
  border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.18));
}
.dshwg-issue-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshwg-issue-card {
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.2));
  background: var(--dsw-alias-bg-layer-1, #fff);
}
.dshwg-issue-card[data-sev="blocker"] {
  border-color: rgba(220,38,38,.42);
  background: rgba(239,68,68,.04);
}
.dshwg-issue-card[data-sev="warn"] {
  border-color: rgba(217,119,6,.36);
  background: rgba(245,158,11,.04);
}
.dshwg-issue-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
}
.dshwg-issue-detail {
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}
.dshwg-tel-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.dshwg-tel-stat {
  padding: 9px 10px;
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06));
  border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.16));
}
.dshwg-tel-label {
  font-size: 11px;
  opacity: 0.7;
}
.dshwg-tel-val {
  margin-top: 3px;
  font-size: 15px;
  font-weight: 700;
}
.dshwg-tel-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshwg-tel-row {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.18));
  cursor: pointer;
}
.dshwg-tel-row:hover {
  border-color: var(--dsw-alias-brand-primary, #2563eb);
}
.dshwg-tel-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  margin-bottom: 5px;
}
.dshwg-tel-bar-track {
  height: 6px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.16));
  overflow: hidden;
}
.dshwg-tel-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #3b82f6, #6366f1);
}
.dshwg-log-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-height: 460px;
  overflow-y: auto;
  padding-right: 2px;
}
.dshwg-log-row {
  padding: 6px 9px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.18));
  background: var(--dsw-alias-bg-layer-1, #fff);
  cursor: pointer;
  font-size: 11.5px;
}
.dshwg-log-row[data-level="error"] {
  border-color: rgba(220,38,38,.42);
  background: rgba(239,68,68,.05);
}
.dshwg-log-row[data-level="warn"] {
  border-color: rgba(217,119,6,.36);
  background: rgba(245,158,11,.05);
}
.dshwg-log-row-main {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dshwg-log-time {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10.5px;
  opacity: 0.65;
  flex-shrink: 0;
}
.dshwg-log-kind {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}
.dshwg-log-summary {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.88;
}
.dshwg-log-json {
  margin: 6px 0 0;
  padding: 7px 9px;
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.08));
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10.5px;
  line-height: 1.45;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
.dshwg-node[data-flash="true"] {
  border-color: var(--dsw-alias-brand-primary, #4d6bfe);
  animation: dshwg-node-flash 1.4s ease-out 1;
}
@keyframes dshwg-node-flash {
  0% { box-shadow: 0 0 0 0 rgba(77,107,254,.55); }
  50% { box-shadow: 0 0 0 9px rgba(77,107,254,.18); }
  100% { box-shadow: 0 0 0 0 rgba(77,107,254,0); }
}
.dshwg-search-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}
.dshwg-search-input {
  height: 28px;
  width: 156px;
  padding: 0 22px 0 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.06));
  color: inherit;
  font-size: 12px;
  outline: none;
  transition: width .15s ease, border-color .15s ease;
}
.dshwg-search-input:focus {
  width: 210px;
  border-color: var(--dsw-alias-brand-primary, #4d6bfe);
}
.dshwg-search-clear {
  position: absolute;
  right: 4px;
  width: 16px;
  height: 16px;
  border: none;
  background: transparent;
  color: inherit;
  opacity: .55;
  cursor: pointer;
  padding: 0;
  line-height: 1;
  font-size: 13px;
}
.dshwg-search-clear:hover {
  opacity: 1;
}
.dshwg-search-menu {
  position: absolute;
  top: 32px;
  right: 0;
  width: 290px;
  max-height: 300px;
  overflow-y: auto;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
  background: var(--dsw-alias-bg-base, #fff);
  box-shadow: 0 10px 28px rgba(15,23,42,.18);
  padding: 4px;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dshwg-search-item {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  padding: 6px 8px;
  border-radius: 7px;
  cursor: pointer;
  font-size: 12px;
}
.dshwg-search-item:hover {
  background: var(--dsw-alias-bg-layer-2, rgba(77,107,254,.08));
}
.dshwg-group {
  position: absolute;
  border-radius: 14px;
  border: 1px dashed var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.32));
  background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.03));
  pointer-events: auto;
  cursor: grab;
  transition: border-color .12s ease, background .12s ease;
}
.dshwg-group:hover {
  border-color: var(--dsw-alias-brand-primary, rgba(77,107,254,.55));
}
.dshwg-group[data-dragging="true"] {
  cursor: grabbing;
  border-style: solid;
  border-color: var(--dsw-alias-brand-primary, #4d6bfe);
  background: rgba(77,107,254,.07);
}
.dshwg-group[data-depth="1"] {
  border-color: rgba(99,102,241,.42);
  background: rgba(99,102,241,.05);
}
.dshwg-group[data-depth="2"] {
  border-color: rgba(14,165,233,.45);
  background: rgba(14,165,233,.06);
}
.dshwg-group[data-depth="1"] > .dshwg-group-label {
  color: #4f46e5;
  border-color: rgba(99,102,241,.42);
}
.dshwg-group[data-depth="2"] > .dshwg-group-label {
  color: #0284c7;
  border-color: rgba(14,165,233,.45);
}
.dshwg-group-label {
  position: absolute;
  top: -11px;
  left: 12px;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
  background: var(--dsw-alias-bg-base, #fff);
  border: 1px solid var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.32));
  z-index: 2;
  cursor: grab;
  user-select: none;
  pointer-events: auto;
}
.dshwg-group-label:active {
  cursor: grabbing;
}
.dshwg-node {
  position: absolute;
  box-sizing: border-box;
  width: 268px;
  z-index: 3;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.24));
  background: var(--dsw-alias-card-fill, var(--dsw-alias-bg-layer-1, #fff));
  box-shadow: 0 1px 3px rgba(0,0,0,.04), 0 4px 12px rgba(0,0,0,.03);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  cursor: pointer;
  transition: border-color .14s ease, box-shadow .14s ease, background .14s ease;
}
.dshwg-node:hover {
  z-index: 5;
  border-color: var(--dsw-alias-border-l1, rgba(127,127,127,.38));
  background: var(--dsw-alias-card-fill-hover, var(--dsw-alias-card-fill, #fff));
}
.dshwg-node[data-selected="true"] {
  z-index: 6;
  border-color: var(--dsw-alias-border-selected, var(--dsw-alias-brand-primary, #4d6bfe));
  box-shadow: 0 0 0 2px var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.16)), 0 6px 18px rgba(0,0,0,.07);
}
.dshwg-node[data-rework-pending="true"] {
  border-style: dashed;
  border-color: var(--dsw-alias-state-warning-primary, #d97706);
  box-shadow: 0 0 0 2px rgba(217,119,6,.18), 0 6px 18px rgba(217,119,6,.1);
}
.dshwg-node[data-current="true"] {
  border-color: var(--dsw-alias-state-success-primary, #16a34a);
  box-shadow: 0 0 0 2px var(--dsw-alias-state-success-tertiary, rgba(22,163,74,.14)), 0 4px 14px rgba(0,0,0,.06);
}
.dshwg-node[data-external="true"] {
  border-style: dashed;
  border-color: var(--dsw-alias-state-business-primary, rgba(124,58,237,.5));
}
.dshwg-node[data-planned="true"] {
  border-style: dashed;
  border-color: var(--dsw-alias-state-warning-primary, #d97706);
  background: var(--dsw-alias-bg-layer-2, #fffbeb);
  box-shadow: 0 0 0 1px rgba(217,119,6,.16), 0 4px 12px rgba(217,119,6,.08);
}
.dshwg-node-prompt-preview {
  font-size: 11px;
  line-height: 1.4;
  color: var(--dsw-alias-label-secondary, #64748b);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.dshwg-dot[data-status="pending"] {
  background: var(--dsw-alias-state-warning-primary, #d97706);
  box-shadow: 0 0 0 3px rgba(217,119,6,.18);
}
.dshwg-node-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dshwg-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--dsw-alias-state-idle-primary, #94a3b8);
}
.dshwg-dot[data-status="running"] {
  position: relative;
  background: var(--dsw-alias-brand-primary, #4d6bfe);
  box-shadow: 0 0 0 3px var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.22));
  animation: dshwg-dot-pulse 1.5s ease-in-out infinite;
}
.dshwg-dot[data-status="running"]::after {
  content: '';
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 1.5px solid var(--dsw-alias-brand-primary, #4d6bfe);
  animation: dshwg-dot-ping 1.5s cubic-bezier(0, 0, .2, 1) infinite;
}
.dshwg-node[data-working="true"] {
  border-color: var(--dsw-alias-brand-primary, #4d6bfe);
  animation: dshwg-node-working-glow 2s ease-in-out infinite;
}
.dshwg-node[data-working="true"]::before {
  content: '';
  position: absolute;
  left: 1px;
  right: 1px;
  top: 0;
  height: 2.5px;
  border-radius: 11px 11px 0 0;
  background: linear-gradient(90deg, rgba(77,107,254,.08) 0%, #4d6bfe 45%, #38bdf8 55%, rgba(77,107,254,.08) 100%);
  background-size: 220% 100%;
  animation: dshwg-working-bar 1.8s linear infinite;
  pointer-events: none;
}
.dshwg-working-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  color: var(--dsw-alias-brand-text, #2563eb);
  background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.12));
  border: 1px solid var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.3));
  white-space: nowrap;
}
.dshwg-node-stop {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(220,38,38,.36);
  background: rgba(239,68,68,.1);
  color: #b91c1c;
  font-size: 8px;
  line-height: 1;
  cursor: pointer;
}
.dshwg-node-stop:hover:not(:disabled) {
  background: rgba(239,68,68,.2);
  border-color: rgba(220,38,38,.6);
}
.dshwg-node-stop:disabled { opacity: .5; cursor: wait; }
@keyframes dshwg-node-working-glow {
  0%, 100% { box-shadow: 0 0 0 1px rgba(77,107,254,.24), 0 6px 18px rgba(77,107,254,.12); }
  50% { box-shadow: 0 0 0 4px rgba(77,107,254,.18), 0 8px 24px rgba(77,107,254,.24); }
}
@keyframes dshwg-working-bar {
  0% { background-position: 180% 0; }
  100% { background-position: -40% 0; }
}
@keyframes dshwg-dot-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.18); }
}
@keyframes dshwg-dot-ping {
  0% { transform: scale(.7); opacity: .85; }
  80%, 100% { transform: scale(1.9); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .dshwg-node[data-working="true"],
  .dshwg-node[data-working="true"]::before,
  .dshwg-dot[data-status="running"],
  .dshwg-dot[data-status="running"]::after {
    animation: none;
  }
}
.dshwg-dot[data-status="idle"] { background: var(--dsw-alias-state-success-primary, #16a34a); }
.dshwg-dot[data-status="unread"] {
  background: var(--dsw-alias-state-success-primary, #16a34a);
  box-shadow: 0 0 0 3px rgba(22,163,74,.22);
}
.dshwg-dot[data-status="approval"] {
  background: var(--dsw-alias-state-warning-primary, #d97706);
  box-shadow: 0 0 0 3px rgba(217,119,6,.25);
  animation: dshwg-dot-pulse 1.4s ease-in-out infinite;
}
.dshwg-dot[data-status="error"] {
  background: var(--dsw-alias-state-error-primary, #dc2626);
  box-shadow: 0 0 0 3px rgba(220,38,38,.22);
}
.dshwg-node[data-approval="true"] {
  border-color: var(--dsw-alias-state-warning-primary, #d97706);
  box-shadow: 0 0 0 2px rgba(217,119,6,.18), 0 6px 18px rgba(217,119,6,.12);
}
.dshwg-node[data-error="true"] {
  border-color: var(--dsw-alias-state-error-primary, #dc2626);
  box-shadow: 0 0 0 2px rgba(220,38,38,.16), 0 6px 18px rgba(220,38,38,.1);
}
.dshwg-status-badge {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}
.dshwg-status-badge[data-tone="warn"] {
  color: #b45309;
  background: rgba(245,158,11,.16);
  border: 1px solid rgba(217,119,6,.36);
}
.dshwg-status-badge[data-tone="error"] {
  color: #b91c1c;
  background: rgba(239,68,68,.14);
  border: 1px solid rgba(220,38,38,.36);
}
.dshwg-status-badge[data-tone="ok"] {
  color: #15803d;
  background: rgba(34,197,94,.14);
  border: 1px solid rgba(22,163,74,.32);
}
.dshwg-status-badge[data-tone="muted"] {
  color: var(--dsw-alias-label-secondary, #64748b);
  background: rgba(148,163,184,.16);
  border: 1px solid rgba(100,116,139,.28);
}
.dshwg-node-title {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  font-size: 12.5px;
  color: var(--dsw-alias-label-primary, inherit);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dshwg-node-remove {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  margin: -2px -4px -2px 0;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #94a3b8);
  font-size: 15px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0.45;
  transition: opacity .12s ease, background .12s ease, color .12s ease;
}
.dshwg-node:hover .dshwg-node-remove,
.dshwg-node[data-external="true"] .dshwg-node-remove,
.dshwg-node[data-planned="true"] .dshwg-node-remove {
  opacity: 1;
}
.dshwg-node-remove:hover {
  background: var(--dsw-alias-state-error-tertiary, rgba(220,38,38,.12));
  color: var(--dsw-alias-state-error-primary, #dc2626);
  opacity: 1;
}
.dshwg-node-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #64748b);
}
.dshwg-node-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  padding-top: 6px;
  border-top: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.14));
}
.dshwg-port {
  position: absolute;
  width: 12px;
  height: 12px;
  box-sizing: border-box;
  border-radius: 50%;
  background: var(--dsw-alias-bg-base, #fff);
  border: 2px solid var(--dsw-alias-brand-primary, #4d6bfe);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: crosshair;
  z-index: 3;
  transition: width .12s ease, height .12s ease, top .12s ease, bottom .12s ease, left .12s ease, right .12s ease, transform .12s ease, background .12s ease, box-shadow .12s ease, opacity .12s ease;
}
.dshwg-port[data-side="left"] { left: -6px; top: 50%; transform: translateY(-50%); }
.dshwg-port[data-side="right"] { right: -6px; top: 50%; transform: translateY(-50%); }
.dshwg-port[data-side="top"] { top: -6px; left: 50%; transform: translateX(-50%); }
.dshwg-port[data-side="bottom"] { bottom: -6px; left: 50%; transform: translateX(-50%); }
.dshwg-port[data-side="left"]:hover { transform: translateY(-50%) scale(1.24); background: var(--dsw-alias-brand-primary, #4d6bfe); }
.dshwg-port[data-side="right"]:hover { transform: translateY(-50%) scale(1.24); background: var(--dsw-alias-brand-primary, #4d6bfe); }
.dshwg-port[data-side="top"]:hover { transform: translateX(-50%) scale(1.24); background: var(--dsw-alias-brand-primary, #4d6bfe); }
.dshwg-port[data-side="bottom"]:hover { transform: translateX(-50%) scale(1.24); background: var(--dsw-alias-brand-primary, #4d6bfe); }
.dshwg-port-plus {
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  color: #fff;
  opacity: 0;
  transform: scale(0.4);
  pointer-events: none;
  user-select: none;
  margin-top: -1px;
  transition: opacity .12s ease, transform .12s ease;
}
.dshwg-port[data-addable="true"]:hover,
.dshwg-port[data-adding="true"] {
  width: 22px;
  height: 22px;
  border-color: var(--dsw-alias-brand-primary, #4d6bfe);
  background: var(--dsw-alias-brand-primary, #4d6bfe);
  box-shadow: 0 2px 8px rgba(77,107,254,.34);
  cursor: pointer;
  z-index: 9;
}
.dshwg-port[data-side="left"][data-addable="true"]:hover,
.dshwg-port[data-side="left"][data-adding="true"] { left: -11px; transform: translateY(-50%); }
.dshwg-port[data-side="right"][data-addable="true"]:hover,
.dshwg-port[data-side="right"][data-adding="true"] { right: -11px; transform: translateY(-50%); }
.dshwg-port[data-side="top"][data-addable="true"]:hover,
.dshwg-port[data-side="top"][data-adding="true"] { top: -11px; transform: translateX(-50%); }
.dshwg-port[data-side="bottom"][data-addable="true"]:hover,
.dshwg-port[data-side="bottom"][data-adding="true"] { bottom: -11px; transform: translateX(-50%); }
.dshwg-port[data-addable="true"]:hover .dshwg-port-plus,
.dshwg-port[data-adding="true"] .dshwg-port-plus {
  opacity: 1;
  transform: scale(1);
}
.dshwg-port[data-adding="true"] {
  cursor: wait;
  opacity: 0.85;
}
@keyframes dshwg-current-flow {
  from { stroke-dashoffset: 36; }
  to { stroke-dashoffset: 0; }
}
.dshwg-edge-flow {
  fill: none;
  pointer-events: none;
  stroke-linecap: round;
  stroke-dasharray: 8 28;
  animation: dshwg-current-flow 1.45s linear infinite;
  opacity: 0.82;
}
.dshwg-edge-flow[data-kind="feedback"] {
  stroke-dasharray: 10 26;
  animation-duration: 1.25s;
  opacity: 0.92;
}
.dshwg-edge-flow[data-active="true"] {
  stroke-dasharray: 12 24;
  animation-duration: 0.72s;
  opacity: 1;
}
@media (prefers-reduced-motion: reduce) {
  .dshwg-edge-flow { animation: none; opacity: 0; }
}
.dshwg-edge-pill {
  position: absolute;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  cursor: grab;
  z-index: 8;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.26));
  background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  box-shadow: 0 2px 8px rgba(0,0,0,.08);
  white-space: nowrap;
  touch-action: none;
  transition: background .12s ease, border-color .12s ease, box-shadow .12s ease;
}
.dshwg-edge-pill:hover {
  z-index: 18;
  box-shadow: 0 3px 10px rgba(0,0,0,.14);
}
.dshwg-edge-pill[data-dragging="true"] {
  cursor: grabbing;
  z-index: 25;
  box-shadow: 0 6px 18px rgba(0,0,0,.2);
  transition: none;
}
.dshwg-edge-pill[data-mode="full"] {
  border-color: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4d6bfe));
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4d6bfe));
  color: var(--dsw-alias-label-on-color, #fff);
}
.dshwg-edge-pill[data-kind="feedback"] {
  border-color: var(--dsw-alias-state-warn-primary, #d97706);
  background: var(--dsw-alias-state-warn-tertiary, rgba(217,119,6,.12));
  color: var(--dsw-alias-state-warn-label, #b45309);
}
.dshwg-edge-pill[data-state="stale"] {
  border-color: var(--dsw-alias-state-warn-primary, #d97706);
}
.dshwg-runbar {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 5px;
  min-height: 32px;
  box-sizing: border-box;
  padding: 3px 8px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  flex-shrink: 0;
  border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04));
  font-size: 11.5px;
  z-index: 5;
}
.dshwg-runbar::-webkit-scrollbar { display: none; }
.dshwg-approval-bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  background: rgba(217, 119, 6, 0.12);
  border-bottom: 1px solid rgba(217, 119, 6, 0.32);
  font-size: 12px;
  color: var(--dsw-alias-label-primary, #111827);
  z-index: 9;
  flex-shrink: 0;
}
.dshwg-approval-bar-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
  padding: 2px 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}
.dshwg-approval-bar-trigger:hover {
  background: rgba(217, 119, 6, 0.14);
}
.dshwg-approval-bar-label {
  color: var(--dsw-alias-state-warning-primary, #b45309);
  font-weight: 600;
  flex-shrink: 0;
}
.dshwg-approval-bar-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.92;
}
.dshwg-approval-menu {
  position: absolute;
  left: 12px;
  right: 12px;
  top: calc(100% + 2px);
  max-width: 460px;
  max-height: 280px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 6px;
  border-radius: 10px;
  border: 1px solid rgba(217, 119, 6, 0.38);
  background: var(--dsw-alias-bg-layer-1, #fff);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.16);
  z-index: 30;
}
.dshwg-approval-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-primary, #111827);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.dshwg-approval-item:hover {
  background: rgba(217, 119, 6, 0.11);
}
.dshwg-edge-pill-act {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 12px;
  padding: 0 2px;
  line-height: 1;
  opacity: .8;
}
.dshwg-edge-pill-act:hover { opacity: 1; }
.dshwg-turns-rail {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--dsw-alias-border-l4, rgba(127,127,127,.22));
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 220px;
  overflow-y: auto;
  user-select: text;
}
.dshwg-turn-chip {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04));
  font-size: 11px;
  line-height: 1.4;
}
.dshwg-turn-chip[data-picked="true"] {
  border-color: var(--dsw-alias-border-selected, var(--dsw-alias-brand-primary, #4d6bfe));
  background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.08));
}
.dshwg-inspector {
  width: 300px;
  flex-shrink: 0;
  border-left: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  padding: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  user-select: text;
}
.dshwg-inspector[data-mode="session"] {
  width: min(500px, 46%);
  padding: 0;
  overflow: hidden;
  gap: 0;
  background: var(--dsw-alias-bg-base, #fff);
  border-left: none;
}
.dshwg-resizer {
  width: 6px;
  flex-shrink: 0;
  cursor: col-resize;
  position: relative;
  background: transparent;
  z-index: 15;
  touch-action: none;
}
.dshwg-resizer::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 2px;
  width: 1px;
  background: var(--dsw-alias-border-l4, rgba(127,127,127,.22));
  transition: width .12s ease, background .12s ease, left .12s ease;
}
.dshwg-resizer:hover::before,
.dshwg-resizer[data-dragging="true"]::before {
  left: 1px;
  width: 3px;
  background: var(--dsw-alias-brand-primary, #4d6bfe);
}
.dshwg-inspector-head {
  padding: 7px 12px 6px;
  box-sizing: border-box;
  border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex-shrink: 0;
  position: relative;
  z-index: 20;
  overflow: visible;
}
.dshwg-inspector-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.dshwg-inspector-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 6px;
  min-width: 0;
  overflow: visible;
}
.dshwg-inspector-chat {
  flex: 1;
  min-height: 0;
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  z-index: 1;
}
.dshwg-inspector-foot {
  padding: 6px 10px;
  border-top: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.dshwg-role-menu-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}
.dshwg-role-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  min-width: 124px;
  padding: 4px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-overlay, var(--dsw-alias-hovercard-bg, var(--dsw-alias-bg-base, #fff)));
  box-shadow: 0 8px 28px rgba(0,0,0,.14), 0 1px 4px rgba(0,0,0,.06);
  z-index: 60;
  display: flex;
  flex-direction: column;
  flex-wrap: nowrap;
  gap: 1px;
}
.dshwg-role-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  box-sizing: border-box;
  height: 30px;
  padding: 0 10px;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  font-weight: 400;
  border-radius: 7px;
  cursor: pointer;
  text-align: left;
  white-space: nowrap;
  transition: background .1s ease;
}
.dshwg-role-item:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
}
.dshwg-role-item[data-active="true"] {
  background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.1));
  color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
  font-weight: 500;
}
.dshwg-inspector h4 { margin: 0; font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary, inherit); }
.dshwg-field { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; }
.dshwg-field label { color: var(--dsw-alias-label-secondary, #64748b); font-weight: 500; }
.dshwg-input, .dshwg-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.24));
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  outline: none;
  transition: border-color .12s ease;
}
.dshwg-input:focus, .dshwg-textarea:focus {
  border-color: var(--dsw-alias-border-selected, var(--dsw-alias-brand-primary, #4d6bfe));
}
.dshwg-textarea { min-height: 68px; resize: vertical; }
.dshwg-pre {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary, inherit);
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 11px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 220px;
  overflow-y: auto;
}
.dshwg-composer-bar {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-selected, var(--dsw-alias-brand-primary, #4d6bfe));
  background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-base, #fff));
  box-shadow: 0 8px 28px rgba(0,0,0,.14);
  z-index: 8;
  max-width: 92%;
}
.dshwg-modal-backdrop {
  position: absolute;
  inset: 0;
  background: var(--dsw-alias-bg-mask-2, rgba(15,23,42,.36));
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 30;
  padding: 16px;
}
.dshwg-modal {
  width: min(560px, 96%);
  max-height: 86%;
  overflow-y: auto;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  padding: 16px 18px;
  box-shadow: 0 18px 48px rgba(0,0,0,.18);
  display: flex;
  flex-direction: column;
  gap: 12px;
  user-select: text;
}
.dshwg-modal > * { flex-shrink: 0; }
.dshwg-modal-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-right: 4px;
}
.dshwg-modal-body > * { flex-shrink: 0; }
.dshwg-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.16));
}
.dshwg-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dshwg-modal-head h3 { margin: 0; font-size: 14px; font-weight: 600; }
.dshwg-list-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04));
}
.dshwg-toast {
  position: absolute;
  top: 52px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 999px;
  background: var(--dsw-alias-toast-bg, #1e293b);
  color: var(--dsw-alias-label-on-color, #fff);
  font-size: 12px;
  box-shadow: 0 6px 20px rgba(0,0,0,.18);
  z-index: 40;
  pointer-events: none;
}
.dshwg-empty {
  padding: 28px;
  text-align: center;
  color: var(--dsw-alias-label-secondary, #64748b);
  font-size: 12.5px;
}
.dshwg-hud {
  position: absolute;
  left: 14px;
  bottom: 14px;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-overlay, rgba(255,255,255,.92));
  backdrop-filter: blur(8px);
  box-shadow: 0 4px 14px rgba(0,0,0,.07);
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #64748b);
  z-index: 12;
  user-select: none;
}
.dshwg-hud-sep {
  width: 1px;
  height: 12px;
  background: var(--dsw-alias-border-l3, rgba(127,127,127,.25));
}
.dshwg-hud-swatch {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.dshwg-hud-line {
  display: inline-block;
  width: 16px;
  height: 0;
  border-top: 2px solid currentColor;
}
.dshwg-hud-line[data-dash="true"] { border-top-style: dashed; }
.dshwg-guide-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.dshwg-guide-card {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04));
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  line-height: 1.5;
}
.dshwg-guide-card b {
  font-size: 12.5px;
  color: var(--dsw-alias-label-primary, inherit);
}
`

export function ensureWorkspaceGraphStyles() {
  if (typeof document === 'undefined' || !document.head) return
  let style = document.getElementById(WSG_STYLE_ID)
  if (style) {
    // Always sync CSS text so hot-reloads pick up newly added rules immediately.
    if (style.textContent !== WSG_CSS) style.textContent = WSG_CSS
    return
  }
  style = document.createElement('style')
  style.id = WSG_STYLE_ID
  style.textContent = WSG_CSS
  document.head.appendChild(style)
}

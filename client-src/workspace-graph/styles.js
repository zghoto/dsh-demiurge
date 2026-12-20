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
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  z-index: 6;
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
.dshwg-body {
  flex: 1;
  min-height: 0;
  display: flex;
  position: relative;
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
.dshwg-group {
  position: absolute;
  border-radius: 14px;
  border: 1px dashed var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.32));
  background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.03));
  pointer-events: none;
}
.dshwg-group-label {
  position: absolute;
  top: -11px;
  left: 12px;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
  background: var(--dsw-alias-bg-base, #fff);
  border: 1px solid var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.32));
}
.dshwg-node {
  position: absolute;
  box-sizing: border-box;
  width: 268px;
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
  border-color: var(--dsw-alias-border-l1, rgba(127,127,127,.38));
  background: var(--dsw-alias-card-fill-hover, var(--dsw-alias-card-fill, #fff));
}
.dshwg-node[data-selected="true"] {
  border-color: var(--dsw-alias-border-selected, var(--dsw-alias-brand-primary, #4d6bfe));
  box-shadow: 0 0 0 2px var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.16)), 0 6px 18px rgba(0,0,0,.07);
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
  background: var(--dsw-alias-brand-primary, #4d6bfe);
  box-shadow: 0 0 0 3px var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.22));
}
.dshwg-dot[data-status="idle"] { background: var(--dsw-alias-state-success-primary, #16a34a); }
.dshwg-dot[data-status="error"] { background: var(--dsw-alias-state-error-primary, #dc2626); }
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
  transition: background .12s ease, color .12s ease;
}
.dshwg-node-remove:hover {
  background: var(--dsw-alias-state-error-tertiary, rgba(220,38,38,.12));
  color: var(--dsw-alias-state-error-primary, #dc2626);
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
  align-items: center;
  gap: 5px;
  padding-top: 6px;
  border-top: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.14));
}
.dshwg-port {
  position: absolute;
  top: 50%;
  width: 12px;
  height: 12px;
  box-sizing: border-box;
  border-radius: 50%;
  transform: translateY(-50%);
  background: var(--dsw-alias-bg-base, #fff);
  border: 2px solid var(--dsw-alias-brand-primary, #4d6bfe);
  cursor: crosshair;
  z-index: 3;
  transition: transform .12s ease, background .12s ease;
}
.dshwg-port:hover {
  transform: translateY(-50%) scale(1.28);
  background: var(--dsw-alias-brand-primary, #4d6bfe);
}
.dshwg-port[data-side="left"] { left: -6px; }
.dshwg-port[data-side="right"] { right: -6px; }
.dshwg-node-add-next {
  position: absolute;
  right: -28px;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 20px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.32));
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-secondary, #475569);
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 4;
  opacity: 0.72;
  box-shadow: 0 1px 4px rgba(0,0,0,.08);
  transition: opacity .12s ease, transform .12s ease, background .12s ease, color .12s ease, border-color .12s ease;
}
.dshwg-node:hover .dshwg-node-add-next,
.dshwg-node-add-next:hover {
  opacity: 1;
}
.dshwg-node-add-next:hover {
  transform: translateY(-50%) scale(1.12);
  border-color: var(--dsw-alias-brand-primary, #4d6bfe);
  background: var(--dsw-alias-brand-primary, #4d6bfe);
  color: #fff;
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
  cursor: pointer;
  z-index: 4;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.26));
  background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  box-shadow: 0 2px 8px rgba(0,0,0,.08);
  white-space: nowrap;
  transition: background .12s ease, border-color .12s ease;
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
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04));
  font-size: 12px;
  z-index: 5;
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
  padding: 8px 12px;
  min-height: 44px;
  box-sizing: border-box;
  border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  flex-shrink: 0;
  position: relative;
  z-index: 20;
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

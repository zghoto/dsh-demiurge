// Stylesheet for Workspace Graph v2 (project-scoped multi-agent session canvas).
// Reuses DSH `--dsw-alias-*` tokens so light and dark themes blend natively.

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
  padding: 8px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.04));
  z-index: 6;
}
.dshwg-select {
  height: 28px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  max-width: 240px;
}
.dshwg-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.dshwg-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.1)); }
.dshwg-btn[data-variant="primary"] {
  background: var(--dsw-alias-button-primary-bg, #2563eb);
  color: var(--dsw-alias-button-primary-text, #fff);
  border-color: transparent;
}
.dshwg-btn[data-variant="primary"]:hover { opacity: .92; }
.dshwg-btn[data-active="true"] {
  border-color: #2563eb;
  color: #2563eb;
  background: rgba(37,99,235,.08);
}
.dshwg-btn[data-size="xs"] { height: 22px; padding: 0 7px; font-size: 11px; border-radius: 5px; }
.dshwg-btn:disabled { opacity: .5; cursor: not-allowed; }
.dshwg-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.26));
  color: var(--dsw-alias-label-secondary, #64748b);
  background: var(--dsw-alias-bg-base, transparent);
}
.dshwg-pill[data-tone="run"] { color: #2563eb; border-color: rgba(37,99,235,.4); background: rgba(37,99,235,.07); }
.dshwg-pill[data-tone="warn"] { color: #d97706; border-color: rgba(217,119,6,.45); background: rgba(217,119,6,.08); }
.dshwg-pill[data-tone="ok"] { color: #16a34a; border-color: rgba(22,163,74,.4); background: rgba(22,163,74,.07); }
.dshwg-pill[data-tone="ext"] { color: #7c3aed; border-color: rgba(124,58,237,.38); background: rgba(124,58,237,.08); }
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
  background-image: radial-gradient(var(--dsw-alias-border-l4, rgba(127,127,127,.22)) 1px, transparent 1px);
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
  border: 1.5px dashed rgba(37,99,235,.32);
  background: rgba(37,99,235,.03);
  pointer-events: none;
}
.dshwg-group-label {
  position: absolute;
  top: -11px;
  left: 12px;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: #2563eb;
  background: var(--dsw-alias-bg-base, #fff);
  border: 1px solid rgba(37,99,235,.32);
}
.dshwg-node {
  position: absolute;
  width: 248px;
  border-radius: 12px;
  border: 1.5px solid var(--dsw-alias-border-l3, rgba(127,127,127,.28));
  background: var(--dsw-alias-bg-base, #fff);
  box-shadow: 0 2px 10px rgba(0,0,0,.06);
  padding: 10px 11px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  transition: border-color .14s ease, box-shadow .14s ease;
}
.dshwg-node:hover { border-color: rgba(37,99,235,.55); }
.dshwg-node[data-selected="true"] {
  border-color: #2563eb;
  box-shadow: 0 0 0 2px rgba(37,99,235,.18), 0 6px 18px rgba(0,0,0,.1);
}
.dshwg-node[data-current="true"] {
  border-color: #16a34a;
  box-shadow: 0 0 0 2px rgba(22,163,74,.18), 0 6px 18px rgba(0,0,0,.09);
}
.dshwg-node[data-external="true"] {
  border-style: dashed;
  border-color: rgba(124,58,237,.55);
}
.dshwg-node-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dshwg-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #94a3b8;
}
.dshwg-dot[data-status="running"] { background: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,.22); }
.dshwg-dot[data-status="idle"] { background: #16a34a; }
.dshwg-dot[data-status="error"] { background: #dc2626; }
.dshwg-node-title {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  font-size: 12.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
  gap: 4px;
  padding-top: 4px;
  border-top: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.16));
}
.dshwg-port {
  position: absolute;
  top: 56px;
  width: 14px;
  height: 14px;
  box-sizing: border-box;
  border-radius: 50%;
  transform: translateY(-50%);
  background: var(--dsw-alias-bg-base, #fff);
  border: 2px solid #2563eb;
  cursor: crosshair;
  z-index: 3;
  transition: transform .12s ease, background .12s ease;
}
.dshwg-port:hover { transform: translateY(-50%) scale(1.22); background: #2563eb; }
.dshwg-port[data-side="left"] { left: -7px; }
.dshwg-port[data-side="right"] { right: -7px; }
.dshwg-edge-pill {
  position: absolute;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  z-index: 4;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.32));
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary, inherit);
  box-shadow: 0 1px 6px rgba(0,0,0,.09);
  white-space: nowrap;
}
.dshwg-edge-pill[data-mode="full"] {
  border-color: #2563eb;
  background: #2563eb;
  color: #fff;
}
.dshwg-edge-pill[data-state="stale"] {
  border-color: #d97706;
}
.dshwg-edge-pill-act {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 11px;
  padding: 0 2px;
  line-height: 1;
  opacity: .85;
}
.dshwg-edge-pill-act:hover { opacity: 1; transform: scale(1.15); }
.dshwg-turns-rail {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--dsw-alias-border-l4, rgba(127,127,127,.26));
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
  gap: 5px;
  padding: 4px 6px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
  background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.05));
  font-size: 11px;
  line-height: 1.35;
}
.dshwg-turn-chip[data-picked="true"] {
  border-color: #2563eb;
  background: rgba(37,99,235,.09);
}
.dshwg-inspector {
  width: 286px;
  flex-shrink: 0;
  border-left: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
  background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.03));
  padding: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  user-select: text;
}
.dshwg-inspector h4 { margin: 0; font-size: 13px; font-weight: 650; }
.dshwg-field { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; }
.dshwg-field label { color: var(--dsw-alias-label-secondary, #64748b); font-weight: 500; }
.dshwg-input, .dshwg-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
}
.dshwg-textarea { min-height: 68px; resize: vertical; }
.dshwg-pre {
  margin: 0;
  padding: 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-base, #fff);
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
  gap: 6px;
  padding: 8px 12px;
  border-radius: 12px;
  border: 1.5px solid #2563eb;
  background: var(--dsw-alias-bg-base, #fff);
  box-shadow: 0 8px 28px rgba(0,0,0,.16);
  z-index: 8;
  max-width: 92%;
}
.dshwg-modal-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(15,23,42,.38);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  padding: 16px;
}
.dshwg-modal {
  width: min(560px, 96%);
  max-height: 86%;
  overflow-y: auto;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary, #111827);
  padding: 16px;
  box-shadow: 0 18px 48px rgba(0,0,0,.22);
  display: flex;
  flex-direction: column;
  gap: 10px;
  user-select: text;
}
.dshwg-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dshwg-modal-head h3 { margin: 0; font-size: 14px; font-weight: 650; }
.dshwg-list-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
  background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.04));
}
.dshwg-toast {
  position: absolute;
  top: 52px;
  left: 50%;
  transform: translateX(-50%);
  padding: 5px 12px;
  border-radius: 999px;
  background: #1e293b;
  color: #fff;
  font-size: 12px;
  box-shadow: 0 4px 16px rgba(0,0,0,.2);
  z-index: 25;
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
  if (document.getElementById(WSG_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = WSG_STYLE_ID
  style.textContent = WSG_CSS
  document.head.appendChild(style)
}

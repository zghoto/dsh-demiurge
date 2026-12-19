// Stylesheet for the visual delegation blueprint, injected once into <head>.
// Uses DSH `--dsw-alias-*` semantic tokens so light and dark themes stay native.

const GRAPH_STYLE_ID = 'dsh-demiurge-graph-styles'
const GRAPH_CSS = `
.dshbg-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 360px;
  width: 100%;
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 13px;
  position: relative;
  overflow: hidden;
  user-select: none;
}
.dshbg-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.04));
  z-index: 4;
}
.dshbg-title {
  font-weight: 650;
  font-size: 13px;
  margin-right: 4px;
}
.dshbg-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.26));
  color: var(--dsw-alias-label-secondary, #64748b);
  background: var(--dsw-alias-bg-base, transparent);
}
.dshbg-pill[data-tone="ok"] { color: #16a34a; border-color: rgba(22,163,74,.38); }
.dshbg-pill[data-tone="run"] { color: #2563eb; border-color: rgba(37,99,235,.4); }
.dshbg-pill[data-tone="warn"] { color: #d97706; border-color: rgba(217,119,6,.45); }
.dshbg-pill[data-tone="err"] { color: #dc2626; border-color: rgba(220,38,38,.45); }
.dshbg-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  line-height: 1.3;
  cursor: pointer;
}
.dshbg-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12));
}
.dshbg-btn:disabled { opacity: .48; cursor: default; }
.dshbg-btn[data-variant="primary"] {
  background: var(--dsw-alias-brand-primary, #2563eb);
  border-color: transparent;
  color: #fff;
}
.dshbg-btn[data-variant="primary"]:hover:not(:disabled) { opacity: .92; }
.dshbg-btn[data-variant="danger"] {
  color: #dc2626;
  border-color: rgba(220,38,38,.35);
}
.dshbg-body {
  flex: 1;
  min-height: 0;
  display: flex;
  position: relative;
  overflow: hidden;
}
.dshbg-viewport {
  flex: 1;
  min-width: 0;
  height: 100%;
  position: relative;
  overflow: hidden;
  cursor: grab;
  background-image: radial-gradient(var(--dsw-alias-border-l4, rgba(127,127,127,.22)) 1px, transparent 1px);
  background-size: 20px 20px;
}
.dshbg-viewport[data-panning="true"] { cursor: grabbing; }
/* Two-layer pan/scale split: pan translates with will-change, scene scales without
   forcing an independent raster layer so macOS WebKit text stays crisp at any zoom. */
.dshbg-pan {
  position: absolute;
  left: 0;
  top: 0;
  will-change: transform;
  transform-origin: 0 0;
}
.dshbg-scene {
  position: relative;
  transform-origin: 0 0;
}
.dshbg-edges {
  position: absolute;
  left: 0;
  top: 0;
  overflow: visible;
  pointer-events: none;
}
.dshbg-edge {
  fill: none;
  stroke: var(--dsw-alias-border-l2, rgba(127,127,127,.55));
  stroke-width: 1.6;
  pointer-events: stroke;
  cursor: pointer;
}
.dshbg-edge[data-mode="brief"] { stroke-dasharray: 5 4; }
.dshbg-edge[data-mode="full"] { stroke-width: 2.1; stroke: var(--dsw-alias-brand-primary, #2563eb); }
.dshbg-edge[data-kind="dep"] { opacity: .68; }
.dshbg-edge[data-highlight="true"] { opacity: 1; stroke: var(--dsw-alias-brand-primary, #2563eb); stroke-width: 2.4; }
.dshbg-card {
  position: absolute;
  box-sizing: border-box;
  border-radius: 11px;
  border: 1.5px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-base, #fff));
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  cursor: pointer;
  box-shadow: 0 2px 10px rgba(0,0,0,.06);
  transition: left .24s ease, top .24s ease, border-color .15s ease, box-shadow .15s ease;
}
.dshbg-card[data-dragging="true"] {
  transition: none;
  opacity: .88;
  z-index: 20;
  box-shadow: 0 10px 28px rgba(0,0,0,.18);
}
.dshbg-card[data-selected="true"] {
  border-color: var(--dsw-alias-brand-primary, #2563eb);
  box-shadow: 0 0 0 2px rgba(37,99,235,.22);
}
.dshbg-card[data-drop-target="true"] {
  border-color: #16a34a;
  box-shadow: 0 0 0 3px rgba(22,163,74,.28);
}
.dshbg-card[data-kind="root"] {
  background: var(--dsw-alias-bg-module-platform, rgba(37,99,235,.06));
  border-style: solid;
}
.dshbg-card[data-status="running"] { border-color: #2563eb; }
.dshbg-card[data-status="waiting_user"] { border-color: #d97706; }
.dshbg-card[data-status="completed"] { border-color: rgba(22,163,74,.65); }
.dshbg-card[data-status="failed"] { border-color: rgba(220,38,38,.75); }
.dshbg-cardHead {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dshbg-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: none;
  background: #94a3b8;
}
.dshbg-dot[data-status="running"] { background: #2563eb; animation: dshbg-pulse 1.4s ease-in-out infinite; }
.dshbg-dot[data-status="waiting_deps"] { background: #0284c7; }
.dshbg-dot[data-status="waiting_user"] { background: #d97706; }
.dshbg-dot[data-status="completed"] { background: #16a34a; }
.dshbg-dot[data-status="failed"] { background: #dc2626; }
.dshbg-dot[data-status="paused"] { background: #64748b; }
@keyframes dshbg-pulse {
  0%, 100% { background-color: #2563eb; }
  50% { background-color: #93c5fd; }
}
.dshbg-cardId {
  font-family: var(--ds-font-family-code, ui-monospace, monospace);
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #94a3b8);
  flex: none;
}
.dshbg-cardTitle {
  font-weight: 620;
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.dshbg-cardMeta {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #64748b);
}
.dshbg-tag {
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10.5px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12));
  color: var(--dsw-alias-label-secondary, #64748b);
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshbg-cardSummary {
  font-size: 11.5px;
  line-height: 1.38;
  color: var(--dsw-alias-label-secondary, #64748b);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.dshbg-addChild {
  position: absolute;
  right: -11px;
  bottom: -11px;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.4));
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 14px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0;
  transition: opacity .15s ease;
}
.dshbg-card:hover .dshbg-addChild,
.dshbg-card[data-selected="true"] .dshbg-addChild { opacity: 1; }
.dshbg-inboxBadge {
  position: absolute;
  top: -8px;
  right: 8px;
  padding: 1px 7px;
  border-radius: 999px;
  background: #d97706;
  color: #fff;
  font-size: 10.5px;
  font-weight: 600;
}
.dshbg-proposals {
  position: absolute;
  left: 12px;
  bottom: 12px;
  max-width: min(460px, calc(100% - 24px));
  max-height: 46%;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 6;
}
.dshbg-proposalCard {
  border: 1.5px dashed var(--dsw-alias-brand-primary, #2563eb);
  border-radius: 10px;
  padding: 10px 12px;
  background: var(--dsw-alias-bg-base, #fff);
  box-shadow: 0 6px 20px rgba(0,0,0,.12);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshbg-drawer {
  width: 330px;
  max-width: 48%;
  border-left: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
  background: var(--dsw-alias-bg-base, #fff);
  display: flex;
  flex-direction: column;
  overflow: auto;
  padding: 12px;
  gap: 10px;
  user-select: text;
  z-index: 5;
}
.dshbg-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dshbg-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary, #64748b);
}
.dshbg-input, .dshbg-select, .dshbg-textarea {
  width: 100%;
  box-sizing: border-box;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.32));
  background: var(--dsw-alias-bg-module-platform, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  padding: 5px 8px;
  font: inherit;
  font-size: 12px;
}
.dshbg-textarea { resize: vertical; min-height: 68px; line-height: 1.45; }
.dshbg-pre {
  margin: 0;
  padding: 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.05));
  font-family: var(--ds-font-family-code, ui-monospace, monospace);
  font-size: 11px;
  line-height: 1.45;
  max-height: 220px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
.dshbg-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
`

export function ensureGraphStyles() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.getElementById(GRAPH_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = GRAPH_STYLE_ID
  style.textContent = GRAPH_CSS
  document.head.appendChild(style)
}

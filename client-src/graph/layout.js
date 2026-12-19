// Pure contour-based compact tree layout + orthogonal/curved SVG edge routing +
// drag drop-target & sibling displacement calculations for the delegation canvas.
//
// Zero DOM or React dependencies: directly unit-testable in Node and inlined
// into `client.js` by `client-src/build.mjs`.

export const CARD_WIDTH = 248
export const CARD_HEIGHT = 116
export const ROOT_WIDTH = 220
export const ROOT_HEIGHT = 82
export const DEPTH_GAP = 64
export const CROSS_GAP = 28

/** Card dimensions for a node id/kind. */
export function cardSizeOf(node) {
  if (node?.kind === 'root') return { w: ROOT_WIDTH, h: ROOT_HEIGHT }
  return { w: CARD_WIDTH, h: CARD_HEIGHT }
}

/**
 * Compute a compact, crossing-free hierarchical tree layout along a unified
 * depth/cross axis pair so both vertical (top-to-bottom) and horizontal
 * (left-to-right) layouts share one deterministic contour algorithm.
 *
 * Returns `{ positions: Map<id, {x,y,w,h,depth}>, width, height, treeEdges, depEdges, visibleIds }`.
 */
export function layoutBlueprint(nodes, layout = 'vertical') {
  const horizontal = layout === 'horizontal'
  const byId = new Map()
  const childrenOf = new Map()
  for (const node of nodes ?? []) {
    if (!node || node.archived) continue
    byId.set(node.id, node)
    childrenOf.set(node.id, [])
  }
  const roots = []
  for (const node of byId.values()) {
    const parent = node.parentId && byId.has(node.parentId) ? node.parentId : null
    if (parent && parent !== node.id) {
      childrenOf.get(parent).push(node)
    } else {
      roots.push(node)
    }
  }
  const sortSiblings = (list) => list.sort((a, b) => {
    if (a.id === 'N0') return -1
    if (b.id === 'N0') return 1
    return (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0)
  })
  sortSiblings(roots)
  for (const list of childrenOf.values()) sortSiblings(list)

  const spanOf = (node) => {
    const size = cardSizeOf(node)
    return horizontal ? { depth: size.w, cross: size.h } : { depth: size.h, cross: size.w }
  }

  // Recursive contour calculation: each subtree returns:
  //   - `contour`: Array<{ lo, hi }> relative to subtree's cross origin, indexed by relative depth
  //   - `rel`: Map<nodeId, { depthOffset, crossOffset }>
  const buildSubtree = (node, visibleSet) => {
    visibleSet.add(node.id)
    const span = spanOf(node)
    const half = span.cross / 2
    const kids = node.collapsed ? [] : (childrenOf.get(node.id) ?? [])
    if (kids.length === 0) {
      return {
        contour: [{ lo: -half, hi: half }],
        rel: new Map([[node.id, { depthOffset: 0, crossOffset: 0 }]]),
      }
    }

    const childTrees = kids.map((child) => buildSubtree(child, visibleSet))
    const placedCross = []
    /** Merged contour of placed children, indexed by child-local depth (0 = direct child). */
    const merged = []

    for (let i = 0; i < childTrees.length; i++) {
      const ct = childTrees[i]
      let shift = 0
      if (i > 0) {
        let required = -Infinity
        const overlap = Math.min(merged.length, ct.contour.length)
        for (let d = 0; d < overlap; d++) {
          const need = merged[d].hi + CROSS_GAP - ct.contour[d].lo
          if (need > required) required = need
        }
        shift = Number.isFinite(required) ? required : (merged[0]?.hi ?? 0) + CROSS_GAP - (ct.contour[0]?.lo ?? 0)
      }
      placedCross.push(shift)
      for (let d = 0; d < ct.contour.length; d++) {
        const seg = { lo: ct.contour[d].lo + shift, hi: ct.contour[d].hi + shift }
        if (d < merged.length) {
          merged[d].lo = Math.min(merged[d].lo, seg.lo)
          merged[d].hi = Math.max(merged[d].hi, seg.hi)
        } else {
          merged.push(seg)
        }
      }
    }

    // Center parent over the midpoint between its first and last direct children.
    const center = (placedCross[0] + placedCross[placedCross.length - 1]) / 2
    const rel = new Map([[node.id, { depthOffset: 0, crossOffset: 0 }]])
    const depthStep = span.depth + DEPTH_GAP
    for (let i = 0; i < childTrees.length; i++) {
      const childShift = placedCross[i] - center
      for (const [id, pos] of childTrees[i].rel) {
        rel.set(id, {
          depthOffset: pos.depthOffset + depthStep,
          crossOffset: pos.crossOffset + childShift,
        })
      }
    }
    const contour = [
      { lo: -half, hi: half },
      ...merged.map((seg) => ({ lo: seg.lo - center, hi: seg.hi - center })),
    ]
    return { contour, rel }
  }

  const visibleIds = new Set()
  const positions = new Map()
  let forestCursor = 0
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const root of roots) {
    const tree = buildSubtree(root, visibleIds)
    const minCross = Math.min(...tree.contour.map((seg) => seg.lo))
    const maxCross = Math.max(...tree.contour.map((seg) => seg.hi))
    const offsetCross = forestCursor - minCross
    forestCursor = offsetCross + maxCross + CROSS_GAP * 2

    for (const [id, relPos] of tree.rel) {
      const node = byId.get(id)
      const size = cardSizeOf(node)
      const cx = horizontal ? relPos.depthOffset + size.w / 2 : relPos.crossOffset + offsetCross
      const cy = horizontal ? relPos.crossOffset + offsetCross : relPos.depthOffset + size.h / 2
      const x = Math.round(cx - size.w / 2)
      const y = Math.round(cy - size.h / 2)
      positions.set(id, { x, y, w: size.w, h: size.h, cx: x + size.w / 2, cy: y + size.h / 2 })
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x + size.w > maxX) maxX = x + size.w
      if (y + size.h > maxY) maxY = y + size.h
    }
  }

  // Normalize coordinates so the canvas starts at a tidy positive margin.
  const pad = 48
  if (positions.size > 0) {
    const dx = pad - minX
    const dy = pad - minY
    for (const box of positions.values()) {
      box.x += dx
      box.y += dy
      box.cx += dx
      box.cy += dy
    }
    maxX += dx + pad
    maxY += dy + pad
  } else {
    maxX = 640
    maxY = 360
  }

  const treeEdges = []
  const depEdges = []
  for (const id of visibleIds) {
    const node = byId.get(id)
    const toBox = positions.get(id)
    if (!node || !toBox) continue
    if (node.parentId && visibleIds.has(node.parentId)) {
      const fromBox = positions.get(node.parentId)
      const parentDep = (node.deps ?? []).find((dep) => dep.from === node.parentId)
      treeEdges.push({
        id: `tree:${node.parentId}->${id}`,
        from: node.parentId,
        to: id,
        mode: parentDep?.mode ?? 'brief',
        hasExplicitDep: Boolean(parentDep),
        d: orthogonalTreePath(fromBox, toBox, horizontal),
      })
    }
    for (const dep of node.deps ?? []) {
      if (!dep?.from || dep.from === node.parentId || !visibleIds.has(dep.from)) continue
      const fromBox = positions.get(dep.from)
      if (!fromBox) continue
      depEdges.push({
        id: `dep:${dep.from}->${id}`,
        from: dep.from,
        to: id,
        mode: dep.mode === 'full' ? 'full' : 'brief',
        d: curvedDepPath(fromBox, toBox, horizontal),
      })
    }
  }

  return {
    positions,
    width: Math.max(480, Math.round(maxX)),
    height: Math.max(320, Math.round(maxY)),
    treeEdges,
    depEdges,
    visibleIds,
  }
}

/** Crisp rounded orthogonal path connecting parent card to child card. */
export function orthogonalTreePath(from, to, horizontal = false) {
  if (horizontal) {
    const x1 = from.x + from.w
    const y1 = from.cy
    const x2 = to.x
    const y2 = to.cy
    const midX = Math.round((x1 + x2) / 2)
    return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`
  }
  const x1 = from.cx
  const y1 = from.y + from.h
  const x2 = to.cx
  const y2 = to.y
  const midY = Math.round((y1 + y2) / 2)
  return `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`
}

/** Smooth cubic Bezier arc for cross-branch DAG dependency edges. */
export function curvedDepPath(from, to, horizontal = false) {
  if (horizontal) {
    const x1 = from.x + from.w
    const y1 = from.cy
    const x2 = to.x
    const y2 = to.cy
    const span = Math.max(40, Math.abs(x2 - x1) * 0.45)
    return `M ${x1} ${y1} C ${x1 + span} ${y1}, ${x2 - span} ${y2}, ${x2} ${y2}`
  }
  const x1 = from.cx
  const y1 = from.y + from.h
  const x2 = to.cx
  const y2 = to.y
  const span = Math.max(40, Math.abs(y2 - y1) * 0.45)
  return `M ${x1} ${y1} C ${x1} ${y1 + span}, ${x2} ${y2 - span}, ${x2} ${y2}`
}

/**
 * Given a dragged node's scene coordinates `(px, py)`, find the drop target
 * (either re-parenting onto a card or reordering among siblings).
 */
export function resolveDropTarget(dragNodeId, px, py, nodes, positions, layout = 'vertical') {
  if (!dragNodeId || dragNodeId === 'N0') return null
  const byId = new Map((nodes ?? []).map((n) => [n.id, n]))
  const isDescendant = (candidateId) => {
    let cursor = candidateId
    const seen = new Set()
    while (cursor && !seen.has(cursor)) {
      if (cursor === dragNodeId) return true
      seen.add(cursor)
      cursor = byId.get(cursor)?.parentId ?? null
    }
    return false
  }
  for (const [id, box] of positions.entries()) {
    if (id === dragNodeId || isDescendant(id)) continue
    if (px >= box.x - 10 && px <= box.x + box.w + 10 && py >= box.y - 10 && py <= box.y + box.h + 10) {
      return { kind: 'reparent', parentId: id, box }
    }
  }
  // Check sibling slot insertion near the dragged node's current parent row/column.
  const dragged = byId.get(dragNodeId)
  if (!dragged?.parentId) return null
  const siblings = (nodes ?? [])
    .filter((n) => !n.archived && n.parentId === dragged.parentId && n.id !== dragNodeId && positions.has(n.id))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  if (siblings.length === 0) return null
  const horizontal = layout === 'horizontal'
  let order = siblings.length
  for (let i = 0; i < siblings.length; i++) {
    const box = positions.get(siblings[i].id)
    const coord = horizontal ? py : px
    const mid = horizontal ? box.cy : box.cx
    if (coord < mid) { order = i; break }
  }
  return { kind: 'reorder', parentId: dragged.parentId, order }
}

/** Compute pan/zoom transform that fits the whole blueprint comfortably in a viewport. */
export function fitViewport(graphWidth, graphHeight, viewWidth, viewHeight) {
  const vw = Math.max(320, viewWidth || 800)
  const vh = Math.max(240, viewHeight || 520)
  const scale = Math.max(0.35, Math.min(1.05, Math.min((vw - 40) / Math.max(1, graphWidth), (vh - 40) / Math.max(1, graphHeight))))
  const tx = Math.round((vw - graphWidth * scale) / 2)
  const ty = Math.round(Math.max(16, (vh - graphHeight * scale) / 2))
  return { tx, ty, zoom: Math.round(scale * 100) / 100 }
}

/**
 * Pure logic for KIRA's MCP server frontend (docs/design/mcp-server-contract.md
 * §6.1): the compact snapshot pushed into Rust-held state
 * (`update_mcp_board_context`) whenever the board changes, debounced, read
 * synchronously by the MCP tool handlers (`read_board_summary`,
 * `search_board`, `read_node`) — no event-with-timeout round-trip per call.
 *
 * Built the same way `collectKiraContext`'s `'full_board'` branch in
 * main.tsx already filters (`!aiExcluded`) and ranks (by `importance`) —
 * reimplemented here rather than imported, since every kira/ module is
 * standalone (no React, no DOM, unit-tested without the app) and main.tsx is
 * not a module other files import from (see placeNode.ts's own
 * `PlacedPoint` for the same reason: a minimal structural type here instead
 * of importing `Idea`/`EvidenceImage` etc.).
 *
 * No React, no DOM, unit-tested (`bun test apps/desktop/src/kira`).
 */

import type { GraphNodeKind } from './aiPanelTypes'

/** The handful of fields this needs from each of the five node kinds —
    structurally compatible with `Idea`/`EvidenceImage`/`PaletteNode`/
    `DiagramNode`/`PlaceholderNode` in main.tsx, so callers pass those arrays
    directly with no mapping. */
export type McpBoardSourceNode = {
  id: string
  title: string
  content: string
  importance?: number
  aiExcluded?: boolean
}

export type McpBoardSnapshotNode = {
  kind: GraphNodeKind
  id: string
  title: string
  content: string
}

export type McpBoardSnapshot = {
  projectTitle: string
  updatedAt: string
  nodes: McpBoardSnapshotNode[]
}

/** Same ceiling philosophy as `read_board_summary`'s own 12 — just wider: a
    board bigger than this only exposes its top 500 (by importance) to every
    MCP tool, not the whole thing. */
export const MCP_BOARD_NODE_CAP = 500

/**
 * `updatedAt` defaults to the real clock but takes a parameter so tests stay
 * deterministic (same convention as `formatConnectionLastSeen`'s `now`
 * parameter in pinterestConnection.ts) — the real call site in main.tsx
 * leaves it out.
 */
export function createMcpBoardContext(
  projectTitle: string,
  ideas: McpBoardSourceNode[],
  images: McpBoardSourceNode[],
  palettes: McpBoardSourceNode[],
  diagrams: McpBoardSourceNode[],
  placeholders: McpBoardSourceNode[],
  updatedAt: string = new Date().toISOString(),
): McpBoardSnapshot {
  const byKind: Array<[GraphNodeKind, McpBoardSourceNode[]]> = [
    ['idea', ideas],
    ['image', images],
    ['palette', palettes],
    ['diagram', diagrams],
    ['placeholder', placeholders],
  ]
  const nodes = byKind
    .flatMap(([kind, sourceNodes]) =>
      sourceNodes
        .filter((node) => !node.aiExcluded)
        .map((node) => ({ kind, id: node.id, title: node.title, content: node.content, importance: node.importance ?? 1 })),
    )
    .sort((a, b) => b.importance - a.importance)
    .slice(0, MCP_BOARD_NODE_CAP)
    .map(({ kind, id, title, content }): McpBoardSnapshotNode => ({ kind, id, title, content }))
  return { projectTitle, updatedAt, nodes }
}

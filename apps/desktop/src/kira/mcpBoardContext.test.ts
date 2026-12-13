/**
 * Run with: bun test apps/desktop/src/kira
 */
import { describe, expect, test } from 'bun:test'
import { createMcpBoardContext, MCP_BOARD_NODE_CAP, type McpBoardSourceNode } from './mcpBoardContext'

function node(id: string, overrides: Partial<McpBoardSourceNode> = {}): McpBoardSourceNode {
  return { id, title: `Title ${id}`, content: `Content ${id}`, ...overrides }
}

describe('createMcpBoardContext', () => {
  test('tags each array with its kind and carries projectTitle/updatedAt through', () => {
    const snapshot = createMcpBoardContext(
      'My board',
      [node('idea-1')],
      [node('img-1')],
      [node('pal-1')],
      [node('dia-1')],
      [node('ph-1')],
      '2026-12-13T00:00:00.000Z',
    )
    expect(snapshot.projectTitle).toBe('My board')
    expect(snapshot.updatedAt).toBe('2026-12-13T00:00:00.000Z')
    expect(snapshot.nodes.map((n) => n.kind)).toEqual(['idea', 'image', 'palette', 'diagram', 'placeholder'])
    expect(snapshot.nodes.map((n) => n.id)).toEqual(['idea-1', 'img-1', 'pal-1', 'dia-1', 'ph-1'])
  })

  test('drops x/y/importance/aiExcluded from the output shape', () => {
    const snapshot = createMcpBoardContext('t', [node('idea-1', { importance: 3 })], [], [], [], [])
    expect(snapshot.nodes).toEqual([{ kind: 'idea', id: 'idea-1', title: 'Title idea-1', content: 'Content idea-1' }])
  })

  test('filters out aiExcluded nodes', () => {
    const snapshot = createMcpBoardContext(
      't',
      [node('idea-1', { aiExcluded: true }), node('idea-2')],
      [],
      [],
      [],
      [],
    )
    expect(snapshot.nodes.map((n) => n.id)).toEqual(['idea-2'])
  })

  test('sorts by importance descending, defaulting missing importance to 1', () => {
    const snapshot = createMcpBoardContext(
      't',
      [node('low', { importance: 1 }), node('high', { importance: 5 }), node('default-importance')],
      [],
      [],
      [],
      [],
    )
    expect(snapshot.nodes.map((n) => n.id)).toEqual(['high', 'low', 'default-importance'])
  })

  test('caps the total node count at MCP_BOARD_NODE_CAP across all kinds combined', () => {
    const many = Array.from({ length: MCP_BOARD_NODE_CAP + 50 }, (_, i) => node(`idea-${i}`, { importance: i }))
    const snapshot = createMcpBoardContext('t', many, [], [], [], [])
    expect(snapshot.nodes.length).toBe(MCP_BOARD_NODE_CAP)
    // Highest-importance nodes survive the cap, not the first N in input order.
    expect(snapshot.nodes[0].id).toBe(`idea-${MCP_BOARD_NODE_CAP + 49}`)
  })

  test('defaults updatedAt to the real clock when not passed', () => {
    const before = Date.now()
    const snapshot = createMcpBoardContext('t', [], [], [], [], [])
    const parsed = new Date(snapshot.updatedAt).getTime()
    expect(parsed).toBeGreaterThanOrEqual(before)
    expect(parsed).toBeLessThanOrEqual(Date.now())
  })

  test('empty board produces an empty nodes array', () => {
    const snapshot = createMcpBoardContext('Empty', [], [], [], [], [])
    expect(snapshot.nodes).toEqual([])
    expect(snapshot.projectTitle).toBe('Empty')
  })
})

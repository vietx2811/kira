/**
 * IPC wrappers and shared state for the KIRA MCP server Settings section
 * (docs/design/mcp-server-contract.md §4, §7).
 *
 * `useMcpServerStore` is the "app-wide boolean" §6.1 of that contract asks
 * for ("isMcpServerEnabled ... reuse whatever UI/UX's Settings work already
 * holds, threaded down to FileWorkspace the same way other app-wide flags
 * are — see useConnectionsStore"). It lives here, not in main.tsx, so the
 * frontend board-push wiring (Worker's part of the contract) can import it
 * without this file and main.tsx touching the same lines.
 */
import { create } from 'zustand'
import { invoke } from '@tauri-apps/api/core'

export type McpServerInfo = {
  enabled: boolean
  port: number | null
  token: string | null
}

export type McpClientTarget = 'claude_desktop' | 'claude_code_cli'

const OFF_STATUS: McpServerInfo = { enabled: false, port: null, token: null }

function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export async function startMcpServer(): Promise<McpServerInfo> {
  if (!isDesktopRuntime()) throw new Error('desktop-only')
  return invoke<McpServerInfo>('start_mcp_server')
}

export async function stopMcpServer(): Promise<void> {
  if (!isDesktopRuntime()) throw new Error('desktop-only')
  return invoke<void>('stop_mcp_server')
}

export async function getMcpServerStatus(): Promise<McpServerInfo> {
  if (!isDesktopRuntime()) return OFF_STATUS
  return invoke<McpServerInfo>('get_mcp_server_status')
}

export async function buildMcpClientConfig(target: McpClientTarget): Promise<string> {
  if (!isDesktopRuntime()) throw new Error('desktop-only')
  return invoke<string>('build_mcp_client_config', { target })
}

type McpServerStoreState = {
  status: McpServerInfo
  setStatus: (status: McpServerInfo) => void
}

export const useMcpServerStore = create<McpServerStoreState>()((set) => ({
  status: OFF_STATUS,
  setStatus: (status) => set({ status }),
}))

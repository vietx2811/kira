import { SettingsMcpSection } from '@/components/application/settings/SettingsMcpSection'
import type { McpServerInfo } from '@/kira/mcpServer'

type TFn = (key: string, vars?: Record<string, string>) => string

// Reuses Settings > Advanced's MCP section as-is (onboarding-spec.md §4.4) —
// toggle, port/token display, and the two client-config copy buttons are
// already fully self-contained there. hideHeader drops its own "MCP server"
// header: the wizard shell already shows this step's title and hint.
export function OnboardingStepMcp({
  status,
  onToggle,
  onCopyClientConfig,
  t,
}: {
  status: McpServerInfo
  onToggle: (nextEnabled: boolean) => Promise<void>
  onCopyClientConfig: (target: 'claude_desktop' | 'claude_code_cli') => Promise<string>
  t: TFn
}) {
  return <SettingsMcpSection status={status} onToggle={onToggle} onCopyClientConfig={onCopyClientConfig} t={t} hideHeader />
}

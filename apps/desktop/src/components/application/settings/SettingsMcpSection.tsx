import { useEffect, useState } from 'react'
import { Clipboard } from 'lucide-react'
import { Button } from '@/components/base/buttons/button'
import { Badge } from '@/components/base/badges/badges'
import { Input } from '@/components/base/input/input'
import { Toggle } from '@/components/base/toggle/toggle'
import {
  buildMcpClientConfig,
  getMcpServerStatus,
  startMcpServer,
  stopMcpServer,
  useMcpServerStore,
  type McpClientTarget,
} from '@/kira/mcpServer'

type TFn = (key: string, vars?: Record<string, string>) => string

function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

// Config copy buttons flash their label to a translated "Copied" for this
// long, then revert — same transient-feedback shape as the token copy
// button, no shared global status line needed for a Settings-local action.
const COPIED_FEEDBACK_MS = 1500

export function SettingsMcpSection({ t }: { t: TFn }) {
  const status = useMcpServerStore((state) => state.status)
  const setStatus = useMcpServerStore((state) => state.setStatus)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<'token' | McpClientTarget | null>(null)

  useEffect(() => {
    if (!isDesktopRuntime()) return
    void getMcpServerStatus()
      .then(setStatus)
      .catch(() => undefined)
    // Runs once on mount — Settings re-reads status itself each time it
    // opens, matching the contract's "safe to poll repeatedly" note.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!copiedKey) return
    const timer = window.setTimeout(() => setCopiedKey(null), COPIED_FEEDBACK_MS)
    return () => window.clearTimeout(timer)
  }, [copiedKey])

  async function handleToggle(nextEnabled: boolean) {
    setBusy(true)
    setError(null)
    try {
      if (nextEnabled) {
        setStatus(await startMcpServer())
      } else {
        await stopMcpServer()
        setStatus({ enabled: false, port: null, token: null })
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('settings.advanced.mcp.toggleFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyToken() {
    if (!status.token) return
    try {
      await navigator.clipboard.writeText(status.token)
      setCopiedKey('token')
    } catch {
      setError(t('settings.advanced.mcp.clipboardFailed'))
    }
  }

  async function handleCopyConfig(target: McpClientTarget) {
    setError(null)
    try {
      const config = await buildMcpClientConfig(target)
      await navigator.clipboard.writeText(config)
      setCopiedKey(target)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('settings.advanced.mcp.toggleFailed'))
    }
  }

  return (
    <div className="mt-4 flex flex-col gap-2 border-t border-secondary pt-4" id="settings-mcp-server">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h4 className="text-sm font-semibold text-secondary">{t('settings.advanced.mcp.title')}</h4>
          <p className="text-xs text-tertiary">{t('settings.advanced.mcp.hint')}</p>
        </div>
        <Toggle
          aria-label={t('settings.advanced.mcp.title')}
          isSelected={status.enabled}
          isDisabled={busy || !isDesktopRuntime()}
          onChange={(isSelected) => void handleToggle(isSelected)}
          size="sm"
        />
      </div>

      {!isDesktopRuntime() && (
        <Badge color="gray" size="sm" className="w-max">
          {t('settings.advanced.mcp.desktopOnly')}
        </Badge>
      )}

      {error && <p className="text-xs text-error-primary">{error}</p>}

      {status.enabled && (
        <div className="mt-1 flex flex-col gap-2">
          <span className="text-xs text-tertiary">{t('settings.advanced.mcp.port', { port: String(status.port ?? '') })}</span>
          <div className="flex items-end gap-2">
            <Input label={t('settings.advanced.mcp.token')} size="sm" value={status.token ?? ''} isReadOnly className="flex-1" />
            <Button color="secondary" size="sm" iconLeading={Clipboard} onPress={() => void handleCopyToken()}>
              {copiedKey === 'token' ? t('settings.advanced.mcp.copied') : t('common.copy')}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button color="secondary" size="sm" onPress={() => void handleCopyConfig('claude_desktop')}>
              {copiedKey === 'claude_desktop' ? t('settings.advanced.mcp.copied') : t('settings.advanced.mcp.copyClaudeDesktop')}
            </Button>
            <Button color="secondary" size="sm" onPress={() => void handleCopyConfig('claude_code_cli')}>
              {copiedKey === 'claude_code_cli' ? t('settings.advanced.mcp.copied') : t('settings.advanced.mcp.copyClaudeCode')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

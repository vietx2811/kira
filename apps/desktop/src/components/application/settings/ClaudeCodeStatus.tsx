import { useState } from 'react'
import { Button } from '@/components/base/buttons/button'
import { Badge } from '@/components/base/badges/badges'
import type { AiProviderProfile } from '@/kira/ai/aiProviderDomain'
import { openClaudeCodeLoginTerminal } from '@/kira/ai/aiProviderDomain'

type TFn = (key: string, vars?: Record<string, string>) => string

export function ClaudeCodeStatus({ provider, t }: { provider: AiProviderProfile; t: TFn }) {
  const connected = provider.status === 'connected'
  const [launchError, setLaunchError] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Badge color={connected ? 'success' : 'gray'} type="pill-color" size="sm">
          {connected ? t('settings.claudeCode.connected') : t('settings.claudeCode.notConnected')}
        </Badge>
        {/* Without a lastMessage nothing has actually run yet, so this can only report that.
            Claiming the CLI is missing here was wrong whenever it was simply unchecked. */}
        <span className="text-sm text-tertiary">
          {provider.lastMessage ?? (connected ? t('settings.claudeCode.detectedAndSignedIn') : t('settings.claudeCode.notCheckedYet'))}
        </span>
      </div>
      <p className="text-sm text-tertiary">
        {t('settings.claudeCode.explainer1')}{' '}
        <code className="rounded bg-secondary px-1 py-0.5 font-mono text-xs">claude auth login</code> {t('settings.claudeCode.explainer2')}
      </p>
      {!connected && (
        <Button
          color="secondary"
          size="sm"
          className="self-start"
          onPress={() => {
            setLaunchError(null)
            void openClaudeCodeLoginTerminal().catch((error) => setLaunchError(String(error)))
          }}
        >
          {t('settings.claudeCode.signInInTerminal')}
        </Button>
      )}
      {launchError && (
        <p className="text-sm text-error-primary" role="alert">
          {launchError}
        </p>
      )}
    </div>
  )
}

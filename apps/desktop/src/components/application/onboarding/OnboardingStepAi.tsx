import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/base/buttons/button'
import { ButtonGroup, ButtonGroupItem } from '@/components/base/button-group/button-group'
import { Badge } from '@/components/base/badges/badges'
import { ClaudeCodeStatus } from '@/components/application/settings/ClaudeCodeStatus'
import { CodexApiKeyField } from '@/components/application/settings/CodexApiKeyField'
import type { AiProviderProfile, AiProviderType, CodexLoginEvent } from '@/kira/ai/aiProviderDomain'
import { aiProviderKeyHelp, cancelCodexLogin, onCodexLoginProgress, requestCodexLogin } from '@/kira/ai/aiProviderDomain'

type TFn = (key: string, vars?: Record<string, string>) => string
type AuthMethod = 'codex' | 'claude_code' | 'apiKey'
type ApiKeyType = Extract<AiProviderType, 'openai' | 'anthropic'>

// Three ways onto an AI provider: Codex (ChatGPT OAuth/device code), Claude
// Code (CLI, opened in Terminal — KIRA never sees the token), or a pasted
// API key. onboarding-spec.md §4.2. Kept self-contained rather than reusing
// SettingsAiProvidersTab's codex block, which is entangled with that tab's
// own provider list/detail view and not worth untangling for one step.
export function OnboardingStepAi({
  providers,
  onConnect,
  onTest,
  t,
}: {
  providers: AiProviderProfile[]
  onConnect: (providerId: string, secret?: string) => Promise<{ connected: boolean; message: string }>
  onTest: (providerId: string) => void | Promise<void>
  t: TFn
}) {
  const codex = providers.find((provider) => provider.type === 'codex')
  const claudeCode = providers.find((provider) => provider.type === 'claude_code')
  const connectedApiKeyType = (['openai', 'anthropic'] as ApiKeyType[]).find(
    (type) => providers.find((provider) => provider.type === type)?.status === 'connected',
  )
  const [method, setMethod] = useState<AuthMethod>(() =>
    codex?.status === 'connected' ? 'codex' : claudeCode?.status === 'connected' ? 'claude_code' : connectedApiKeyType ? 'apiKey' : 'codex',
  )
  const [apiKeyType, setApiKeyType] = useState<ApiKeyType>(connectedApiKeyType ?? 'openai')

  const [codexBusy, setCodexBusy] = useState(false)
  const [codexEvent, setCodexEvent] = useState<CodexLoginEvent | null>(null)
  const autoOpenedRef = useRef<string | null>(null)

  useEffect(() => {
    if (method !== 'codex' || !codex) return
    let unlisten: (() => void) | undefined
    void onCodexLoginProgress((event) => {
      setCodexEvent(event)
      const url = event.type === 'oauth_url' ? event.url : event.type === 'device_code' ? event.verificationUrl : null
      if (url && autoOpenedRef.current !== url) {
        autoOpenedRef.current = url
        window.open(url, '_blank', 'noopener,noreferrer')
      }
    }).then((cleanup) => {
      unlisten = cleanup
    })
    return () => unlisten?.()
  }, [method, codex])

  async function startCodexLogin(loginMethod: 'chatgpt' | 'device') {
    if (!codex) return
    setCodexBusy(true)
    setCodexEvent(null)
    autoOpenedRef.current = null
    try {
      await requestCodexLogin(loginMethod)
      await onTest(codex.id)
    } catch (error) {
      setCodexEvent({ type: 'error', message: error instanceof Error ? error.message : String(error) })
    } finally {
      setCodexBusy(false)
    }
  }

  const [apiKeyBusy, setApiKeyBusy] = useState(false)
  const [apiKeyResult, setApiKeyResult] = useState<{ connected: boolean; message: string } | null>(null)
  const apiKeyProvider = providers.find((provider) => provider.type === apiKeyType)
  const keyHelp = aiProviderKeyHelp(apiKeyType, t)

  async function connectApiKey(key: string) {
    if (!apiKeyProvider || !key) return
    setApiKeyBusy(true)
    try {
      setApiKeyResult(await onConnect(apiKeyProvider.id, key))
    } finally {
      setApiKeyBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ButtonGroup
        aria-label={t('onboarding.step.ai.title')}
        size="sm"
        selectedKeys={new Set([method])}
        onSelectionChange={(keys) => {
          const next = [...keys][0]
          if (next === 'codex' || next === 'claude_code' || next === 'apiKey') setMethod(next)
        }}
      >
        <ButtonGroupItem id="codex">{t('onboarding.step.ai.option.codex')}</ButtonGroupItem>
        <ButtonGroupItem id="claude_code">{t('onboarding.step.ai.option.claudeCode')}</ButtonGroupItem>
        <ButtonGroupItem id="apiKey">{t('onboarding.step.ai.option.apiKey')}</ButtonGroupItem>
      </ButtonGroup>

      {method === 'codex' && codex && (
        <div className="flex flex-col gap-3 rounded-lg border border-secondary p-3">
          <div className="flex items-center gap-2">
            <Badge color={codex.status === 'connected' ? 'success' : 'gray'} size="sm">
              {codex.status === 'connected' ? codex.name : t('status.unavailable')}
            </Badge>
            {codex.lastMessage && <span className="text-sm text-tertiary">{codex.lastMessage}</span>}
          </div>
          {codex.status !== 'connected' && (
            <div className="flex flex-col gap-2">
              <Button color="primary" size="md" isLoading={codexBusy} isDisabled={codexBusy} onPress={() => void startCodexLogin('chatgpt')}>
                {codexBusy ? t('onboarding.step.ai.checking') : t('settings.ai.signInWithChatGpt')}
              </Button>
              <div className="flex items-center gap-2">
                <Button color="secondary" size="sm" isDisabled={codexBusy} onPress={() => void startCodexLogin('device')}>
                  {t('settings.ai.useSignInCode')}
                </Button>
                {codexBusy && (
                  <Button color="secondary" size="sm" onPress={() => void cancelCodexLogin()}>
                    {t('common.cancel')}
                  </Button>
                )}
              </div>
            </div>
          )}
          {codex.status === 'connected' && (
            <Button color="secondary" size="sm" className="self-start" onPress={() => void onTest(codex.id)}>
              {t('onboarding.step.ai.retry')}
            </Button>
          )}
          {codexEvent?.type === 'device_code' && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-secondary p-3 text-sm">
              <span>{codexEvent.verificationUrl}</span>
              <code className="rounded bg-primary px-1.5 py-0.5 font-mono text-xs">{codexEvent.userCode}</code>
            </div>
          )}
          {codexEvent?.type === 'error' && <p className="text-sm text-error-primary" role="alert">{codexEvent.message}</p>}
        </div>
      )}

      {method === 'claude_code' && claudeCode && (
        <div className="rounded-lg border border-secondary p-3">
          <p className="mb-2 text-sm text-tertiary">{t('onboarding.step.ai.claudeCode.hint')}</p>
          <ClaudeCodeStatus provider={claudeCode} t={t} />
          {claudeCode.status !== 'connected' && (
            <Button color="secondary" size="sm" className="mt-2" onPress={() => void onTest(claudeCode.id)}>
              {t('onboarding.step.ai.retry')}
            </Button>
          )}
        </div>
      )}

      {method === 'apiKey' && apiKeyProvider && (
        <div className="flex flex-col gap-2 rounded-lg border border-secondary p-3">
          <ButtonGroup
            aria-label={t('onboarding.step.ai.option.apiKey')}
            size="sm"
            selectedKeys={new Set([apiKeyType])}
            onSelectionChange={(keys) => {
              const next = [...keys][0]
              if (next === 'openai' || next === 'anthropic') {
                setApiKeyType(next)
                setApiKeyResult(null)
              }
            }}
          >
            <ButtonGroupItem id="openai">OpenAI</ButtonGroupItem>
            <ButtonGroupItem id="anthropic">Anthropic</ButtonGroupItem>
          </ButtonGroup>
          {apiKeyProvider.status === 'connected' ? (
            <Badge color="success" size="sm" className="w-max">{apiKeyProvider.name}</Badge>
          ) : (
            <CodexApiKeyField busy={apiKeyBusy} onSubmit={(key) => void connectApiKey(key)} />
          )}
          {keyHelp && apiKeyProvider.status !== 'connected' && (
            <a className="text-sm text-brand-secondary underline" href={keyHelp.href} target="_blank" rel="noreferrer">
              {keyHelp.label} ↗
            </a>
          )}
          {apiKeyResult && !apiKeyResult.connected && (
            <p className="text-sm text-error-primary" role="alert">{apiKeyResult.message}</p>
          )}
        </div>
      )}
    </div>
  )
}

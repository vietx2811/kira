import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/base/buttons/button'
import { Badge } from '@/components/base/badges/badges'
import { Input } from '@/components/base/input/input'
import { Checkbox } from '@/components/base/checkbox/checkbox'
import { StringSelect } from './StringSelect'
import { CodexApiKeyField } from './CodexApiKeyField'
import { ClaudeCodeStatus } from './ClaudeCodeStatus'
import { DeleteProviderDialog } from './DeleteProviderDialog'
import { ModelPicker, ModelTag } from '@/components/application/ai/ModelPicker'
import { providerTag, type AiModelOption, type AiModelRef } from '@/kira/ai/modelCatalog'
import type { AiAuthMode, AiProviderProfile, AiProviderType, AiTaskKind, CodexLoginEvent } from '@/kira/ai/aiProviderDomain'
import {
  addableProviderTypes,
  aiProviderKeyHelp,
  aiProviderStatusCopy,
  aiProviderStatusLabel,
  aiProviderTypeLabels,
  aiTaskGroupLabel,
  aiTaskGroups,
  aiTaskLabel,
  cancelCodexLogin,
  codexLogout,
  formatMetadataTime,
  onCodexLoginProgress,
  primaryProviderTypeOrder,
  requestCodexLogin,
} from '@/kira/ai/aiProviderDomain'

// What the simple view needs: the model list, the default model, and one
// "connect" step (save key if given, check, fetch models). See main.tsx
// connectAiProvider.
export type ModelSettings = {
  options: AiModelOption[]
  value: AiModelRef | null
  onChange: (ref: AiModelRef) => void
  onConnect: (providerId: string, secret?: string) => Promise<{ connected: boolean; message: string }>
}

// Providers that connect with a pasted API key (as opposed to a CLI sign-in or
// a local runtime that only needs checking).
function usesApiKey(provider: AiProviderProfile) {
  return provider.authMode === 'api_key' || (provider.authMode === 'openai_compatible' && provider.type !== 'ollama' && provider.type !== 'lm_studio')
}

type TFn = (key: string, vars?: Record<string, string>) => string

export function SettingsAiProvidersTab({
  providers,
  modelSettings,
  activeProviderId,
  onActiveProviderChange,
  onProviderAdd,
  onProviderChange,
  onProviderDelete,
  onProviderSecretSave,
  onProviderSecretDelete,
  onProviderTest,
  onProviderModelsList,
  onProviderTaskToggle,
  lang,
  t,
}: {
  providers: AiProviderProfile[]
  modelSettings: ModelSettings
  activeProviderId: string
  onActiveProviderChange: (providerId: string) => void
  onProviderAdd: (type: Exclude<AiProviderType, 'apple_foundation'>) => void
  onProviderChange: (providerId: string, patch: Partial<Pick<AiProviderProfile, 'name' | 'baseUrl' | 'model' | 'authMode'>>) => void
  onProviderDelete: (providerId: string) => void
  onProviderSecretSave: (providerId: string, secret: string) => void
  onProviderSecretDelete: (providerId: string) => void
  onProviderTest: (providerId: string) => void | Promise<void>
  onProviderModelsList: (providerId: string) => void | Promise<void>
  onProviderTaskToggle: (providerId: string, task: AiTaskKind) => void
  lang: 'en' | 'vi'
  t: TFn
}) {
  const activeProvider = providers.find((provider) => provider.id === activeProviderId) ?? providers[0]
  const primaryProviders = primaryProviderTypeOrder
    .map((type) => providers.find((provider) => provider.type === type))
    .filter((provider): provider is AiProviderProfile => Boolean(provider))
  const primaryProviderIds = new Set(primaryProviders.map((provider) => provider.id))
  const moreProviders = providers.filter((provider) => !primaryProviderIds.has(provider.id))

  const [secretDrafts, setSecretDrafts] = useState<Record<string, string>>({})
  const [codexLoginBusy, setCodexLoginBusy] = useState(false)
  const [codexLoginEvent, setCodexLoginEvent] = useState<CodexLoginEvent | null>(null)
  const [codexLoginSlow, setCodexLoginSlow] = useState(false)
  const codexAutoOpenedUrlRef = useRef<string | null>(null)
  // onProviderTest/onProviderModelsList are async under the hood (native IPC
  // calls) but were previously fired with no feedback at all — not even a
  // disabled button — so a double-click could fire the same probe twice.
  const [providerBusy, setProviderBusy] = useState<{ id: string; action: 'test' | 'models' } | null>(null)
  const [pendingDeleteProviderId, setPendingDeleteProviderId] = useState<string | null>(null)
  const pendingDeleteProvider = pendingDeleteProviderId ? (providers.find((provider) => provider.id === pendingDeleteProviderId) ?? null) : null
  // Simple view: which row has its key field open, which row is connecting,
  // and the last result per row (shown under it in plain words).
  const [keyFormProviderId, setKeyFormProviderId] = useState<string | null>(null)
  const [connectingId, setConnectingId] = useState<string | null>(null)
  const [connectResult, setConnectResult] = useState<Record<string, { connected: boolean; message: string }>>({})

  async function connect(providerId: string, secret?: string) {
    setConnectingId(providerId)
    try {
      const result = await modelSettings.onConnect(providerId, secret)
      setConnectResult((current) => ({ ...current, [providerId]: result }))
      if (result.connected) {
        setKeyFormProviderId(null)
        setSecretDrafts((current) => ({ ...current, [providerId]: '' }))
      }
    } finally {
      setConnectingId(null)
    }
  }

  function statusLine(provider: AiProviderProfile) {
    if (provider.status === 'connected') {
      const count = modelSettings.options.filter((option) => option.providerId === provider.id).length
      return count === 1 ? t('settings.ai.connectedOneModel') : t('settings.ai.connectedModels', { count: String(count) })
    }
    if (provider.type === 'codex') return t('settings.ai.notSignedIn')
    if (provider.type === 'claude_code') return t('settings.ai.usesClaudeCodeCli')
    if (provider.type === 'ollama' || provider.type === 'lm_studio') return t('settings.ai.runsOnThisMac')
    return provider.secretRef ? t('settings.ai.keySavedNotChecked') : t('settings.ai.noApiKeyYet')
  }

  function renderConnectionRow(provider: AiProviderProfile) {
    const connected = provider.status === 'connected'
    const busy = connectingId === provider.id || (provider.type === 'codex' && codexLoginBusy)
    const result = connectResult[provider.id]
    const keyHelp = aiProviderKeyHelp(provider.type, t)
    let action: React.ReactNode
    if (provider.type === 'codex') {
      action = connected ? (
        <Button color="secondary" size="sm" onPress={() => void codexLogout().then(() => connect(provider.id))}>{t('settings.ai.signOut')}</Button>
      ) : (
        // Check as well as Sign in: a session made outside KIRA (codex login in
        // a terminal) is only noticed by checking, and Sign in alone would
        // start a second browser flow for an account that is already in.
        <span className="flex items-center gap-2">
          <Button color="secondary" size="sm" isDisabled={busy} onPress={() => void connect(provider.id)}>
            {t('settings.ai.check')}
          </Button>
          <Button color="primary" size="sm" isLoading={busy} isDisabled={busy} onPress={() => { onActiveProviderChange(provider.id); void startCodexLogin('chatgpt').then(() => connect(provider.id)) }}>
            {t('settings.ai.signInWithChatGpt')}
          </Button>
        </span>
      )
    } else if (usesApiKey(provider)) {
      action = connected ? (
        <Button color="secondary" size="sm" onPress={() => onProviderSecretDelete(provider.id)}>{t('settings.ai.removeKey')}</Button>
      ) : (
        <Button color="secondary" size="sm" onPress={() => setKeyFormProviderId((current) => (current === provider.id ? null : provider.id))}>
          {keyFormProviderId === provider.id ? t('common.cancel') : t('settings.ai.connect')}
        </Button>
      )
    } else {
      action = (
        <Button color="secondary" size="sm" isLoading={busy} isDisabled={busy} onPress={() => void connect(provider.id)}>
          {connected ? t('settings.ai.checkAgain') : t('settings.ai.check')}
        </Button>
      )
    }
    return (
      <li key={provider.id} className="flex flex-col gap-2 px-3 py-2.5">
        <div className="flex items-center gap-3">
          <span className={connected ? 'size-2 shrink-0 rounded-full bg-fg-success-primary' : 'size-2 shrink-0 rounded-full bg-quaternary'} aria-hidden="true" />
          <ModelTag type={provider.type} tag={providerTag(provider.type)} />
          <span className="flex min-w-0 flex-1 flex-col">
            <strong className="truncate text-sm font-semibold text-primary">{provider.name}</strong>
            <span className="truncate text-xs text-tertiary">{statusLine(provider)}</span>
          </span>
          {action}
        </div>
        {keyFormProviderId === provider.id && !connected && (
          <form
            className="flex flex-col gap-1.5 pl-5"
            onSubmit={(event) => {
              event.preventDefault()
              void connect(provider.id, secretDrafts[provider.id] ?? '')
            }}
          >
            <div className="flex items-end gap-2">
              <Input
                aria-label={t('settings.ai.apiKeyAria', { name: provider.name })}
                size="sm"
                type="password"
                autoFocus
                className="flex-1"
                value={secretDrafts[provider.id] ?? ''}
                placeholder={t('settings.ai.pasteApiKey')}
                onChange={(value) => setSecretDrafts((current) => ({ ...current, [provider.id]: value }))}
              />
              {/* onPress, not type="submit": the kit Button does not submit a
                  form in the macOS app's WKWebView. Enter in the field still
                  submits through the form. */}
              <Button color="primary" size="sm" isLoading={busy} isDisabled={busy || !(secretDrafts[provider.id] ?? '').trim()} onPress={() => void connect(provider.id, secretDrafts[provider.id] ?? '')}>
                {t('settings.ai.connect')}
              </Button>
            </div>
            <span className="text-xs text-tertiary">
              {t('settings.ai.keychainHint')}
              {keyHelp && (
                <>
                  {' '}
                  <a className="text-brand-secondary underline" href={keyHelp.href} target="_blank" rel="noreferrer">{keyHelp.label} ↗</a>
                </>
              )}
            </span>
          </form>
        )}
        {provider.type === 'claude_code' && !connected && <div className="pl-5"><ClaudeCodeStatus provider={provider} t={t} /></div>}
        {provider.type === 'codex' && codexLoginEvent?.type === 'error' && <p className="pl-5 text-sm text-error-primary">{codexLoginEvent.message}</p>}
        {result && !result.connected && !busy && <p className="pl-5 text-sm text-error-primary">{result.message}</p>}
      </li>
    )
  }

  const [providerTypeDraft, setProviderTypeDraft] = useState<Exclude<AiProviderType, 'apple_foundation'>>(addableProviderTypes[0])

  async function handleProviderTest(providerId: string) {
    setProviderBusy({ id: providerId, action: 'test' })
    try {
      await onProviderTest(providerId)
    } finally {
      setProviderBusy((current) => (current?.id === providerId && current.action === 'test' ? null : current))
    }
  }
  async function handleProviderModelsList(providerId: string) {
    setProviderBusy({ id: providerId, action: 'models' })
    try {
      await onProviderModelsList(providerId)
    } finally {
      setProviderBusy((current) => (current?.id === providerId && current.action === 'models' ? null : current))
    }
  }

  const activeProviderType = activeProvider?.type
  const activeProviderId_ = activeProvider?.id

  useEffect(() => {
    if (activeProviderType !== 'codex') return
    let unlisten: (() => void) | undefined
    void onCodexLoginProgress((event) => {
      setCodexLoginEvent(event)
      // The bundled codex binary is spawned headlessly (no TTY), so its own browser-open
      // attempt isn't reliable. Open the sign-in URL ourselves the moment it arrives, instead
      // of leaving the user staring at a spinner with only a small fallback link to notice.
      const urlToOpen = event.type === 'oauth_url' ? event.url : event.type === 'device_code' ? event.verificationUrl : null
      if (urlToOpen && codexAutoOpenedUrlRef.current !== urlToOpen) {
        codexAutoOpenedUrlRef.current = urlToOpen
        window.open(urlToOpen, '_blank', 'noopener,noreferrer')
      }
    }).then((u) => {
      unlisten = u
    })
    return () => unlisten?.()
  }, [activeProviderType])

  // If the login flow stays busy with no resolution for a while, surface a reassurance/escape
  // hatch instead of leaving the user guessing whether the app is stuck.
  useEffect(() => {
    if (!codexLoginBusy) {
      setCodexLoginSlow(false)
      return
    }
    const timer = window.setTimeout(() => setCodexLoginSlow(true), 15000)
    return () => window.clearTimeout(timer)
  }, [codexLoginBusy])

  // Reuse the existing Test-button handler (onProviderTest -> testAiProvider) to refresh provider status.
  function refreshCodexStatus() {
    if (activeProviderId_) onProviderTest(activeProviderId_)
  }

  async function startCodexLogin(method: 'chatgpt' | 'device' | 'api-key', apiKey?: string) {
    setCodexLoginBusy(true)
    setCodexLoginEvent(null)
    codexAutoOpenedUrlRef.current = null
    try {
      await requestCodexLogin(method, apiKey)
      refreshCodexStatus()
    } catch (error) {
      setCodexLoginEvent({ type: 'error', message: error instanceof Error ? error.message : String(error) })
    } finally {
      setCodexLoginBusy(false)
    }
  }

  function renderProviderRow(provider: AiProviderProfile) {
    const isActive = provider.id === activeProvider.id
    return (
      <Button
        key={provider.id}
        aria-pressed={isActive}
        color={isActive ? 'secondary' : 'tertiary'}
        size="sm"
        onPress={() => onActiveProviderChange(provider.id)}
        className="w-full justify-between px-3 py-2 text-left"
      >
        <span className="flex min-w-0 flex-col">
          <strong className="truncate text-sm font-semibold" title={provider.name}>
            {provider.name}
          </strong>
          <em className="truncate text-xs not-italic text-tertiary" title={aiProviderTypeLabels[provider.type]}>
            {aiProviderTypeLabels[provider.type]}
          </em>
        </span>
        <small className="shrink-0 text-xs text-tertiary">{aiProviderStatusLabel(provider.status, t)}</small>
      </Button>
    )
  }

  return (
    <section className="flex flex-col gap-6" id="settings-providers">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold text-primary">{t('settings.ai.defaultModel')}</h3>
          <p className="text-sm text-tertiary">{t('settings.ai.defaultModelHint')}</p>
        </div>
        <ModelPicker
          options={modelSettings.options}
          value={modelSettings.value}
          onChange={modelSettings.onChange}
          onConnect={() => setKeyFormProviderId(providers.find((provider) => usesApiKey(provider) && provider.status !== 'connected')?.id ?? null)}
          labels={{ pick: t('ai.model.pick'), notConnected: t('settings.ai.connectServiceBelow'), connectMore: t('ai.model.connectMore') }}
        />
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-primary">{t('settings.ai.aiServices')}</h3>
        <ul className="flex flex-col divide-y divide-secondary rounded-lg border border-secondary" aria-label={t('settings.ai.aiServices')}>
          {providers.filter((provider) => provider.type !== 'apple_foundation').map(renderConnectionRow)}
        </ul>
      </div>

      <details className="border-t border-secondary pt-3">
        <summary className="cursor-pointer text-sm font-semibold text-primary">{t('settings.tab.advanced')}</summary>
        <p className="mt-1 text-sm text-tertiary">{t('settings.ai.advancedHint')}</p>
      <div className="mt-4 grid grid-cols-[220px_minmax(0,1fr)] gap-5">
        <aside className="flex flex-col gap-3" aria-label={t('settings.ai.providerRegistryAria')}>
          <div className="flex flex-col gap-0.5">{primaryProviders.map(renderProviderRow)}</div>

          <details className="border-y border-secondary py-2">
            <summary className="flex cursor-pointer items-center justify-between gap-2 px-1 py-1">
              <h3 className="text-sm font-semibold text-primary">{t('settings.ai.moreProviders')}</h3>
              <Badge color="gray" size="sm">
                {moreProviders.length}
              </Badge>
            </summary>
            <div className="mt-1 flex flex-col gap-0.5">{moreProviders.map(renderProviderRow)}</div>
            <div className="mt-2 flex items-center gap-2 border-t border-secondary pt-2">
              <StringSelect
                aria-label={t('settings.ai.providerType')}
                value={providerTypeDraft}
                onChange={(value) => setProviderTypeDraft(value as Exclude<AiProviderType, 'apple_foundation'>)}
                options={addableProviderTypes.map((type) => ({ value: type, label: aiProviderTypeLabels[type] }))}
                size="sm"
                className="flex-1"
              />
              <Button color="secondary" size="sm" onPress={() => onProviderAdd(providerTypeDraft)}>
                {t('settings.ai.add')}
              </Button>
            </div>
          </details>
        </aside>

        {activeProvider && (
          <article className="flex flex-col gap-4 border-y border-secondary px-4 py-4">
            <div className="flex items-start justify-between gap-3 border-b border-secondary pb-3">
              <div className="flex flex-col gap-0.5">
                <strong className="text-md font-semibold text-primary">{activeProvider.name}</strong>
                <span className="text-sm text-tertiary">
                  {aiProviderTypeLabels[activeProvider.type]} · {aiProviderStatusCopy(activeProvider.status, t)}
                </span>
              </div>
              <Badge color={activeProvider.status === 'connected' ? 'success' : activeProvider.status === 'key_missing' ? 'warning' : 'gray'} size="md">
                {aiProviderStatusLabel(activeProvider.status, t)}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label={t('settings.ai.field.name')}
                size="sm"
                value={activeProvider.name}
                onChange={(value) => onProviderChange(activeProvider.id, { name: value })}
                isDisabled={activeProvider.authMode === 'local'}
              />
              {activeProvider.discoveredModels && activeProvider.discoveredModels.length > 0 ? (
                <StringSelect
                  label={t('settings.ai.field.model')}
                  value={activeProvider.model}
                  onChange={(value) => onProviderChange(activeProvider.id, { model: value })}
                  options={activeProvider.discoveredModels.map((model) => ({ value: model, label: activeProvider.discoveredModelLabels?.[model] ?? model }))}
                  size="sm"
                />
              ) : (
                <Input
                  label={t('settings.ai.field.model')}
                  size="sm"
                  value={activeProvider.model}
                  onChange={(value) => onProviderChange(activeProvider.id, { model: value })}
                  isDisabled={activeProvider.authMode === 'local'}
                />
              )}
            </div>

            {activeProvider.type !== 'codex' && activeProvider.type !== 'claude_code' && (
              <details className="border-y border-secondary py-3">
                <summary className="flex cursor-pointer items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-primary">{t('settings.ai.advanced.title')}</h3>
                  <span className="text-xs text-tertiary">{t('settings.ai.advanced.subtitle')}</span>
                </summary>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <StringSelect
                    label={t('settings.ai.field.authMode')}
                    value={activeProvider.authMode}
                    onChange={(value) => onProviderChange(activeProvider.id, { authMode: value as AiAuthMode })}
                    options={[
                      { value: 'local', label: 'local' },
                      { value: 'api_key', label: 'api_key' },
                      { value: 'oauth', label: 'oauth' },
                      { value: 'openai_compatible', label: 'openai_compatible' },
                    ]}
                    isDisabled={activeProvider.authMode === 'local'}
                    size="sm"
                  />
                  <Input
                    label={t('settings.ai.field.baseUrl')}
                    size="sm"
                    value={activeProvider.baseUrl ?? ''}
                    placeholder={activeProvider.authMode === 'local' ? t('settings.ai.field.localRuntimePlaceholder') : 'https://api.example.com/v1'}
                    onChange={(value) => onProviderChange(activeProvider.id, { baseUrl: value })}
                    isDisabled={activeProvider.authMode === 'local'}
                  />
                </div>

                {activeProvider.authMode === 'oauth' && (
                  <div className="mt-3 flex flex-col gap-1 border-y border-warning-secondary bg-warning-secondary px-3 py-3">
                    <strong className="text-sm font-semibold text-warning-primary">{t('settings.ai.advanced.oauthWarningTitle')}</strong>
                    <span className="text-sm text-warning-primary">
                      {t('settings.ai.advanced.oauthWarningBody1')} <strong>{t('settings.ai.field.apiKey')}</strong> {t('settings.ai.advanced.oauthWarningBody2')}
                    </span>
                  </div>
                )}
              </details>
            )}

            {activeProvider.type === 'codex' ? (
              <div className="flex flex-col gap-3">
                {activeProvider.status === 'connected' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="size-2 shrink-0 rounded-full bg-fg-success-primary" aria-hidden="true" />
                    <span className="text-sm text-secondary">{activeProvider.lastMessage ?? t('settings.ai.signedInToCodex')}</span>
                    <Button
                      color="tertiary"
                      size="sm"
                      onPress={() => {
                        void codexLogout().then(() => refreshCodexStatus())
                      }}
                    >
                      {t('settings.ai.signOut')}
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Button color="primary" size="md" isDisabled={codexLoginBusy} isLoading={codexLoginBusy} onPress={() => startCodexLogin('chatgpt')}>
                      {t('settings.ai.signInWithChatGpt')}
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button color="secondary" size="sm" isDisabled={codexLoginBusy} onPress={() => startCodexLogin('device')}>
                        {t('settings.ai.useSignInCode')}
                      </Button>
                      {codexLoginBusy && (
                        <Button
                          color="secondary"
                          size="sm"
                          onPress={() => {
                            void cancelCodexLogin()
                          }}
                        >
                          {t('common.cancel')}
                        </Button>
                      )}
                    </div>
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-brand-secondary">{t('settings.ai.codex.useApiKeyInstead')}</summary>
                      <CodexApiKeyField busy={codexLoginBusy} onSubmit={(key) => startCodexLogin('api-key', key)} />
                    </details>
                  </div>
                )}
                {codexLoginEvent?.type === 'oauth_url' && (
                  <p className="text-sm text-tertiary">
                    {t('settings.ai.codex.openedSignInTab')}{' '}
                    <a
                      href={codexLoginEvent.url}
                      className="text-brand-secondary underline"
                      onClick={(event) => {
                        event.preventDefault()
                        window.open(codexLoginEvent.url, '_blank', 'noopener,noreferrer')
                      }}
                    >
                      {t('settings.ai.codex.openItAgain')}
                    </a>
                  </p>
                )}
                {codexLoginBusy && codexLoginSlow && (
                  <p className="text-sm text-tertiary">
                    {t('settings.ai.codex.stillWaiting')}{' '}
                    <a
                      href="#"
                      className="text-brand-secondary underline"
                      onClick={(event) => {
                        event.preventDefault()
                        void cancelCodexLogin()
                      }}
                    >
                      {t('settings.ai.codex.cancelLink')}
                    </a>{' '}
                    {t('settings.ai.codex.trySignInCode')}
                  </p>
                )}
                {codexLoginEvent?.type === 'device_code' && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-secondary p-3 text-sm">
                    <span>
                      {t('settings.ai.codex.openPrefix')}{' '}
                      <a
                        href={codexLoginEvent.verificationUrl}
                        className="text-brand-secondary underline"
                        onClick={(event) => {
                          event.preventDefault()
                          window.open(codexLoginEvent.verificationUrl, '_blank', 'noopener,noreferrer')
                        }}
                      >
                        {codexLoginEvent.verificationUrl}
                      </a>{' '}
                      {t('settings.ai.codex.andEnter')}
                    </span>
                    <code className="rounded bg-primary px-1.5 py-0.5 font-mono text-xs">{codexLoginEvent.userCode}</code>
                    <Button
                      color="tertiary"
                      size="sm"
                      onPress={() => {
                        void navigator.clipboard.writeText(codexLoginEvent.userCode)
                      }}
                    >
                      {t('settings.ai.codex.copy')}
                    </Button>
                  </div>
                )}
                {codexLoginEvent?.type === 'error' && <p className="text-sm text-error-primary">{codexLoginEvent.message}</p>}
              </div>
            ) : activeProvider.type === 'claude_code' ? (
              <ClaudeCodeStatus provider={activeProvider} t={t} />
            ) : activeProvider.authMode !== 'local' ? (
              <div className="flex flex-col gap-1.5">
                <Input
                  label={t('settings.ai.field.apiKey')}
                  size="sm"
                  type="password"
                  value={secretDrafts[activeProvider.id] ?? ''}
                  placeholder={activeProvider.secretRef ? t('settings.ai.field.storedInKeychain') : t('settings.ai.pasteApiKey')}
                  onChange={(value) => setSecretDrafts((current) => ({ ...current, [activeProvider.id]: value }))}
                />
                {(() => {
                  const help = aiProviderKeyHelp(activeProvider.type, t)
                  return help ? (
                    <a className="text-sm text-brand-secondary underline" href={help.href} target="_blank" rel="noreferrer">
                      {help.label} ↗
                    </a>
                  ) : null
                })()}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-secondary pt-3">
              {activeProvider.authMode !== 'local' && activeProvider.type !== 'codex' && activeProvider.type !== 'claude_code' && (
                <>
                  <Button
                    color={activeProvider.secretRef ? 'secondary' : 'primary'}
                    size="sm"
                    onPress={() => {
                      onProviderSecretSave(activeProvider.id, secretDrafts[activeProvider.id] ?? '')
                      setSecretDrafts((current) => ({ ...current, [activeProvider.id]: '' }))
                    }}
                  >
                    {t('settings.ai.saveKey')}
                  </Button>
                  {activeProvider.secretRef && (
                    <Button color="secondary" size="sm" onPress={() => onProviderSecretDelete(activeProvider.id)}>
                      {t('settings.ai.removeKey')}
                    </Button>
                  )}
                </>
              )}
              <Button
                color="secondary"
                size="sm"
                isDisabled={providerBusy?.id === activeProvider.id}
                isLoading={providerBusy?.id === activeProvider.id && providerBusy.action === 'test'}
                onPress={() => void handleProviderTest(activeProvider.id)}
              >
                {t('settings.ai.test')}
              </Button>
              <Button
                color="tertiary"
                size="sm"
                isDisabled={providerBusy?.id === activeProvider.id}
                isLoading={providerBusy?.id === activeProvider.id && providerBusy.action === 'models'}
                onPress={() => void handleProviderModelsList(activeProvider.id)}
              >
                {t('settings.ai.models')}
              </Button>
              {activeProvider.authMode !== 'local' && (
                <Button color="link-destructive" size="sm" className="ml-auto" onPress={() => setPendingDeleteProviderId(activeProvider.id)}>
                  {t('settings.deleteProvider.confirm')}
                </Button>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-secondary pt-3" aria-label={t('settings.ai.defaultTasksAria')}>
              {aiTaskGroups.map((group) => (
                <div className="flex flex-col gap-1.5" key={group.id}>
                  <span className="text-xs font-semibold text-tertiary uppercase">{aiTaskGroupLabel(group.id, t)}</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {group.tasks.map((task) => (
                      <Checkbox
                        key={task}
                        size="sm"
                        label={aiTaskLabel(task, t)}
                        isSelected={activeProvider.defaultFor.includes(task)}
                        onChange={() => onProviderTaskToggle(activeProvider.id, task)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-secondary pt-3 text-xs text-tertiary" aria-label={t('settings.ai.runtimeStatusAria')}>
              <span>{activeProvider.authMode === 'local' ? t('settings.ai.localRuntime') : activeProvider.secretRef ? t('settings.ai.keychainSecret') : t('settings.ai.noSecret')}</span>
              <span>{activeProvider.lastTestedAt ? t('settings.ai.tested', { time: formatMetadataTime(activeProvider.lastTestedAt, lang) }) : t('settings.ai.untested')}</span>
              {activeProvider.lastMessage && <span>{activeProvider.lastMessage}</span>}
            </div>
          </article>
        )}
      </div>
      </details>

      <DeleteProviderDialog provider={pendingDeleteProvider} t={t} onCancel={() => setPendingDeleteProviderId(null)} onConfirm={(id) => {
        onProviderDelete(id)
        setPendingDeleteProviderId(null)
      }} />
    </section>
  )
}

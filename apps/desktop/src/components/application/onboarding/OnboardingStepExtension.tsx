import { useEffect, useRef, useState } from 'react'
import { Clipboard, ExternalLink, LogIn } from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { Button } from '@/components/base/buttons/button'
import { Badge } from '@/components/base/badges/badges'
import { Tooltip } from '@/components/base/tooltip/tooltip'
import type { ExtensionInstallStatus } from '@/kira/ai/aiProviderDomain'
import { extensionInstallTargets, extensionStatusForTarget, extensionTargetPrimary, extensionTargetSecondary } from '@/kira/ai/aiProviderDomain'
import type { PinterestConnectionKnowledge } from '@/kira/pinterestConnection'
import { classifyPinterestConnectionStatus, formatConnectionLastSeen } from '@/kira/pinterestConnection'

type TFn = (key: string, vars?: Record<string, string>) => string

function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

// get_extension_presence / kira:extension-seen (backend/extension-presence,
// not merged yet) — soft-fail per Orchestrator's instruction: an invoke
// error here just means "not seen yet", never a crash.
type ExtensionPresence = { lastSeenAtMs: number | null; browser: 'chrome' | 'safari' | null }
const PRESENCE_RECENT_MS = 5 * 60 * 1000
const TRY_CAPTURE_TIMEOUT_MS = 20_000

async function fetchExtensionPresence(): Promise<ExtensionPresence | null> {
  if (!isDesktopRuntime()) return null
  try {
    return await invoke<ExtensionPresence>('get_extension_presence')
  } catch {
    return null
  }
}

export function OnboardingStepExtension({
  extensionInstallStatus,
  onExtensionAction,
  onExtensionRefresh,
  onCopyChromeDistPath,
  pinterestConnectionStatus,
  onOpenPinterestLogin,
  lang,
  t,
}: {
  extensionInstallStatus: ExtensionInstallStatus
  onExtensionAction: (targetId: string) => void
  onExtensionRefresh: () => void
  onCopyChromeDistPath: () => void | Promise<void>
  pinterestConnectionStatus: PinterestConnectionKnowledge | null
  onOpenPinterestLogin: () => void
  lang: 'en' | 'vi'
  t: TFn
}) {
  const [presence, setPresence] = useState<ExtensionPresence | null>(null)
  useEffect(() => {
    let cancelled = false
    void fetchExtensionPresence().then((result) => {
      if (!cancelled) setPresence(result)
    })
    let unlisten: (() => void) | undefined
    if (isDesktopRuntime()) {
      void listen<ExtensionPresence>('kira:extension-seen', (event) => {
        if (!cancelled) setPresence(event.payload)
      })
        .then((cleanup) => {
          if (cancelled) cleanup()
          else unlisten = cleanup
        })
        .catch(() => undefined)
    }
    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [])

  const activeTarget = presence?.lastSeenAtMs != null && Date.now() - presence.lastSeenAtMs < PRESENCE_RECENT_MS ? presence.browser : null

  // "Try a sample capture": no separate test page or new backend route
  // needed — the extension's real capture path already emits kira:capture
  // on every successful POST /capture (lib.rs CAPTURE_EVENT, wired in
  // FileWorkspace). Asking the user to capture anything via the extension
  // while this is armed proves the same round-trip a dedicated sample page
  // would, without a new native command this task isn't scoped to add.
  const [tryCaptureState, setTryCaptureState] = useState<'idle' | 'waiting' | 'success' | 'timeout'>('idle')
  const tryCaptureTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (tryCaptureState !== 'waiting' || !isDesktopRuntime()) return
    let unlisten: (() => void) | undefined
    let cancelled = false
    void listen('kira:capture', () => {
      if (cancelled) return
      setTryCaptureState('success')
    }).then((cleanup) => {
      if (cancelled) cleanup()
      else unlisten = cleanup
    })
    const timer = window.setTimeout(() => setTryCaptureState((current) => (current === 'waiting' ? 'timeout' : current)), TRY_CAPTURE_TIMEOUT_MS)
    tryCaptureTimerRef.current = timer
    return () => {
      cancelled = true
      unlisten?.()
      window.clearTimeout(timer)
    }
  }, [tryCaptureState])

  const connectionKind = classifyPinterestConnectionStatus(pinterestConnectionStatus)
  const connectionBadgeColor = connectionKind === 'logged_in' ? 'success' : connectionKind === 'logged_out' ? 'warning' : 'gray'
  const connectionStatusKey =
    connectionKind === 'logged_in' ? 'settings.connections.status.loggedIn' : connectionKind === 'logged_out' ? 'settings.connections.status.loggedOut' : 'settings.connections.status.unknown'
  const lastSeenLabel = pinterestConnectionStatus && connectionKind !== 'unknown' ? formatConnectionLastSeen(pinterestConnectionStatus.lastSeenAt, lang) : null

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Tooltip title={t('settings.capture.detectInstalled')}>
            <Button color="tertiary" size="sm" onPress={onExtensionRefresh} aria-label={t('settings.capture.detectInstalled')}>
              {t('settings.capture.detectInstalled')}
            </Button>
          </Tooltip>
        </div>

        <div className="flex flex-col gap-3" role="list">
          {extensionInstallTargets.map((target) => {
            const status = extensionStatusForTarget(extensionInstallStatus, target.id)
            const installed = status.installed && !status.disabled
            const recentSeenAtMs = activeTarget === target.id ? (presence?.lastSeenAtMs ?? null) : null
            const active = recentSeenAtMs !== null
            const badgeColor = active ? 'success' : 'gray'
            const badgeLabel =
              recentSeenAtMs !== null
                ? t('onboarding.step.extension.active', { time: new Date(recentSeenAtMs).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US') })
                : installed
                  ? t('onboarding.step.extension.waiting')
                  : status.detail
            return (
              <div className="flex flex-col gap-3 border-y border-secondary py-4" role="listitem" key={target.id}>
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-sm font-semibold text-primary">{target.title}</strong>
                  <Badge color={badgeColor} size="sm">{badgeLabel}</Badge>
                </div>
                {target.id === 'safari' && installed && !active && (
                  <p className="text-sm text-tertiary">{t('onboarding.step.extension.safari.registered')}. {t('onboarding.step.extension.safari.allowAllSites')}</p>
                )}
                {!installed ? (
                  <div className="flex items-center gap-2">
                    <Button color="secondary" size="sm" onPress={() => onExtensionAction(target.installActionId)}>
                      {extensionTargetPrimary(target.id, t)}
                    </Button>
                    <Tooltip title={extensionTargetSecondary(target.id, t)}>
                      <Button color="tertiary" size="sm" iconLeading={ExternalLink} onPress={() => onExtensionAction(target.settingsActionId)} aria-label={extensionTargetSecondary(target.id, t)} />
                    </Tooltip>
                    {target.id === 'chrome' && (
                      <Button color="tertiary" size="sm" iconLeading={Clipboard} onPress={() => void onCopyChromeDistPath()}>
                        {t('settings.capture.copyPath')}
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <Button
                        color="secondary"
                        size="sm"
                        isLoading={tryCaptureState === 'waiting'}
                        isDisabled={tryCaptureState === 'waiting'}
                        onPress={() => setTryCaptureState('waiting')}
                      >
                        {t('onboarding.step.extension.tryCapture')}
                      </Button>
                    </div>
                    {tryCaptureState === 'success' && <Badge color="success" size="sm" className="w-max">{t('onboarding.step.extension.tryCapture.success')}</Badge>}
                    {tryCaptureState === 'timeout' && <p className="text-sm text-error-primary" role="alert">{t('onboarding.step.extension.tryCapture.failed')}</p>}
                  </div>
                )}
                {target.id === 'chrome' && !installed && (
                  <details className="group">
                    <summary className="cursor-pointer text-sm font-medium text-brand-secondary">{t('settings.capture.installSteps')}</summary>
                    <ol className="mt-3 flex flex-col gap-2.5 text-sm text-tertiary">
                      <li>{t('settings.capture.openChromeExtensions')}</li>
                      <li>{t('settings.capture.turnOnDeveloperMode')}</li>
                      <li>{t('settings.capture.loadUnpacked')}</li>
                      <li>{t('onboarding.step.extension.chrome.pasteShortcut')}</li>
                      <li>{t('onboarding.step.extension.chrome.pinIcon')}</li>
                    </ol>
                  </details>
                )}
              </div>
            )
          })}
        </div>
        <p className="text-sm text-tertiary">{t('onboarding.step.extension.shortcuts')}</p>
      </section>

      <section className="flex flex-col gap-2 border-t border-secondary pt-4" aria-label={t('settings.connections.pinterest.name')}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <strong className="text-sm font-semibold text-primary">{t('settings.connections.pinterest.name')}</strong>
              <Badge color={connectionBadgeColor} size="sm">{t(connectionStatusKey)}</Badge>
            </div>
            <p className="text-sm text-tertiary">
              {lastSeenLabel ? `${t('settings.connections.lastSeen.prefix')} ${lastSeenLabel}` : t('settings.connections.lastSeen.unknown')}
            </p>
          </div>
          <Button color="secondary" size="sm" iconLeading={LogIn} onPress={onOpenPinterestLogin}>
            {t('settings.connections.openLogin')}
          </Button>
        </div>
      </section>
    </div>
  )
}

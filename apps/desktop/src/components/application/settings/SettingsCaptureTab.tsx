import { Clipboard, ExternalLink, LogIn, RotateCcw } from 'lucide-react'
import { Button } from '@/components/base/buttons/button'
import { Badge } from '@/components/base/badges/badges'
import { Tooltip } from '@/components/base/tooltip/tooltip'
import type { ExtensionInstallStatus } from '@/kira/ai/aiProviderDomain'
import { extensionInstallTargets, extensionStatusForTarget, extensionTargetPrimary, extensionTargetSecondary } from '@/kira/ai/aiProviderDomain'
import type { PinterestConnectionKnowledge } from '@/kira/pinterestConnection'
import { classifyPinterestConnectionStatus, formatConnectionLastSeen } from '@/kira/pinterestConnection'

type TFn = (key: string, vars?: Record<string, string>) => string

export function SettingsCaptureTab({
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
  const connectionKind = classifyPinterestConnectionStatus(pinterestConnectionStatus)
  const connectionBadgeColor = connectionKind === 'logged_in' ? 'success' : connectionKind === 'logged_out' ? 'warning' : 'gray'
  const connectionStatusKey =
    connectionKind === 'logged_in'
      ? 'settings.connections.status.loggedIn'
      : connectionKind === 'logged_out'
        ? 'settings.connections.status.loggedOut'
        : 'settings.connections.status.unknown'
  const lastSeenLabel =
    pinterestConnectionStatus && connectionKind !== 'unknown'
      ? formatConnectionLastSeen(pinterestConnectionStatus.lastSeenAt, lang)
      : null
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4" aria-label={t('settings.capture.extensionsAria')}>
      <article className="flex items-start justify-between gap-4 border-b border-secondary pb-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-md font-semibold text-primary">{t('settings.capture.extensions')}</h3>
          <p className="text-sm text-tertiary">{t('settings.capture.extensionsHint')}</p>
        </div>
        <Tooltip title={t('settings.capture.detectInstalled')}>
          <Button color="tertiary" size="sm" iconLeading={RotateCcw} onPress={onExtensionRefresh} aria-label={t('settings.capture.detectInstalled')} />
        </Tooltip>
      </article>

      <div className="flex flex-col gap-3" role="list">
        {extensionInstallTargets.map((target) => {
          const status = extensionStatusForTarget(extensionInstallStatus, target.id)
          const installed = status.installed && !status.disabled
          if (target.id === 'chrome') {
            return (
              <div className="flex flex-col gap-3 border-y border-secondary py-4" role="listitem" key={target.id}>
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-sm font-semibold text-primary">{target.title}</strong>
                  <Badge color={installed ? 'success' : 'gray'} size="sm">
                    {installed ? t('settings.capture.installed') : status.detail}
                  </Badge>
                </div>
                <details className="group">
                  <summary className="cursor-pointer text-sm font-medium text-brand-secondary">{t('settings.capture.installSteps')}</summary>
                  <ol className="mt-3 flex flex-col gap-2.5 text-sm text-tertiary">
                    <li className="flex items-center justify-between gap-3">
                      <span>{t('settings.capture.copyInstallPath')}</span>
                      <Button color="secondary" size="sm" iconLeading={Clipboard} onPress={() => void onCopyChromeDistPath()}>
                        {t('settings.capture.copyPath')}
                      </Button>
                    </li>
                    <li className="flex items-center justify-between gap-3">
                      <span>{t('settings.capture.openChromeExtensions')}</span>
                      <Tooltip title={t('settings.capture.openChromeExtensions')}>
                        <Button
                          color="tertiary"
                          size="sm"
                          iconLeading={ExternalLink}
                          onPress={() => onExtensionAction(target.settingsActionId)}
                          aria-label={t('settings.capture.openChromeExtensions')}
                        />
                      </Tooltip>
                    </li>
                    <li>{t('settings.capture.turnOnDeveloperMode')}</li>
                    <li>{t('settings.capture.loadUnpacked')}</li>
                  </ol>
                </details>
              </div>
            )
          }
          return (
            <div className="flex items-center justify-between gap-3 border-y border-secondary py-4" role="listitem" key={target.id}>
              <div className="flex flex-col gap-1">
                <strong className="text-sm font-semibold text-primary">{target.title}</strong>
                <Badge color={installed ? 'success' : 'gray'} size="sm" className="w-max">
                  {installed ? t('settings.capture.installed') : status.detail}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <Button color="secondary" size="sm" onPress={() => onExtensionAction(target.installActionId)}>
                  {extensionTargetPrimary(target.id, t)}
                </Button>
                <Tooltip title={extensionTargetSecondary(target.id, t)}>
                  <Button
                    color="tertiary"
                    size="sm"
                    iconLeading={ExternalLink}
                    onPress={() => onExtensionAction(target.settingsActionId)}
                    aria-label={extensionTargetSecondary(target.id, t)}
                  />
                </Tooltip>
              </div>
            </div>
          )
        })}
      </div>
      </section>

      <section className="flex flex-col gap-4" aria-label={t('settings.connections.title')}>
        <article className="flex flex-col gap-1 border-b border-secondary pb-4">
          <h3 className="text-md font-semibold text-primary">
            {t('settings.connections.title')}
          </h3>
          <p className="text-sm text-tertiary">
            {t('settings.connections.description')}
          </p>
        </article>
        <div className="flex items-center justify-between gap-3 border-y border-secondary py-4" role="list">
          <div className="flex flex-col gap-1" role="listitem">
            <div className="flex items-center gap-2">
              <strong className="text-sm font-semibold text-primary">
                {t('settings.connections.pinterest.name')}
              </strong>
              <Badge color={connectionBadgeColor} size="sm">
                {t(connectionStatusKey)}
              </Badge>
            </div>
            <p className="text-sm text-tertiary">
              {lastSeenLabel ? (
                <>
                  {t('settings.connections.lastSeen.prefix')} {lastSeenLabel}
                </>
              ) : (
                t('settings.connections.lastSeen.unknown')
              )}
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

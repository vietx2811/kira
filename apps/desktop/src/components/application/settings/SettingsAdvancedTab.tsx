import { Bot, Check, Database, ShieldCheck, Sparkles } from 'lucide-react'
import { Button } from '@/components/base/buttons/button'
import { Badge } from '@/components/base/badges/badges'
import type { AiTaskRoute } from '@/kira/ai/aiProviderDomain'
import { aiTaskLabel, aiTaskRouteProviderNameLabel, aiTaskRouteReasonLabel } from '@/kira/ai/aiProviderDomain'
import type { McpServerInfo } from '@/kira/mcpServer'
import { SettingsMcpSection } from './SettingsMcpSection'

function ChipGrid({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>
}

function Chip({ icon: Icon, children }: { icon: typeof Check; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2 py-1 text-xs font-medium text-secondary">
      <Icon className="size-3.5 text-fg-quaternary" />
      {children}
    </span>
  )
}

type TFn = (key: string, vars?: Record<string, string>) => string

export function SettingsAdvancedTab({
  taskRoutes,
  storedSecretCount,
  remoteProviderCount,
  billingSeparatedCount,
  onWelcomeOpen,
  onOnboardingReset,
  mcpServerStatus,
  onToggleMcpServer,
  onCopyMcpClientConfig,
  t,
}: {
  taskRoutes: AiTaskRoute[]
  storedSecretCount: number
  remoteProviderCount: number
  billingSeparatedCount: number
  onWelcomeOpen: () => void
  onOnboardingReset: () => void
  mcpServerStatus: McpServerInfo
  onToggleMcpServer: (nextEnabled: boolean) => Promise<void>
  onCopyMcpClientConfig: (target: 'claude_desktop' | 'claude_code_cli') => Promise<string>
  t: TFn
}) {
  return (
    <section className="flex flex-col gap-4">
      {/* User decision 2026-09-15: Routing preview (previously its own
          disclosure under AI Providers) + Secrets + Usage + Onboarding
          merged into one disclosure instead of four stacked cards
          (DESIGN.md §5 One Density Rule / No-Nested-Card Rule). */}
      <details className="border-y border-secondary py-4" open>
        <summary className="flex cursor-pointer items-center justify-between gap-2">
          <h3 className="text-md font-semibold text-primary">{t('settings.tab.advanced')}</h3>
          <span className="text-sm text-tertiary">{t('settings.advanced.subtitle')}</span>
        </summary>

        <div className="mt-4 flex flex-col gap-2 border-t border-secondary pt-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-secondary">{t('settings.advanced.routingPreview')}</h4>
            <span className="text-xs text-tertiary">{t('settings.advanced.tasksCount', { count: String(taskRoutes.length) })}</span>
          </div>
          <div className="flex flex-col gap-1.5" aria-label={t('settings.advanced.routingPreviewAria')}>
            {taskRoutes.map((route) => (
              <div className="flex items-center gap-3 text-sm" key={route.task}>
                <span className="w-40 shrink-0 text-tertiary">{aiTaskLabel(route.task, t)}</span>
                <strong className="font-semibold text-primary">{aiTaskRouteProviderNameLabel(route, t)}</strong>
                <em className="not-italic text-xs text-tertiary">{aiTaskRouteReasonLabel(route.reason, t)}</em>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-secondary pt-4" id="settings-secrets">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-secondary">{t('settings.advanced.secrets')}</h4>
            <span className="text-xs text-tertiary">{t('settings.advanced.secretsStored', { count: String(storedSecretCount) })}</span>
          </div>
          <ChipGrid>
            <Chip icon={Check}>macOS Keychain</Chip>
            <Chip icon={ShieldCheck}>{t('settings.advanced.noBrowserTokens')}</Chip>
            <Chip icon={Database}>
              {t('settings.advanced.remoteCount', { stored: String(storedSecretCount), total: String(remoteProviderCount) })}
            </Chip>
          </ChipGrid>
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-secondary pt-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-secondary">{t('settings.advanced.usage')}</h4>
            <span className="text-xs text-tertiary">{t('settings.advanced.apiBilled', { count: String(billingSeparatedCount) })}</span>
          </div>
          <ChipGrid>
            <Chip icon={Bot}>{t('settings.advanced.byok')}</Chip>
            <Chip icon={Sparkles}>{t('settings.advanced.localFirstFallback')}</Chip>
            <Chip icon={Check}>{t('settings.advanced.noSubscriptionPassthrough')}</Chip>
          </ChipGrid>
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-secondary pt-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-secondary">{t('settings.advanced.onboarding')}</h4>
            <span className="text-xs text-tertiary">{t('settings.advanced.replayReset')}</span>
          </div>
          <p className="text-sm text-tertiary">{t('settings.advanced.onboardingHint')}</p>
          <div className="flex gap-2">
            <Button color="tertiary" size="sm" onPress={onWelcomeOpen}>
              {t('settings.advanced.openWelcome')}
            </Button>
            <Button color="tertiary" size="sm" onPress={onOnboardingReset}>
              {t('settings.advanced.resetOnboarding')}
            </Button>
          </div>
        </div>

        <SettingsMcpSection
          status={mcpServerStatus}
          onToggle={onToggleMcpServer}
          onCopyClientConfig={onCopyMcpClientConfig}
          t={t}
        />
      </details>
    </section>
  )
}

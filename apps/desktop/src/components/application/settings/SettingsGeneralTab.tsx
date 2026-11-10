import type { ComponentType } from 'react'
import { Badge } from '@/components/base/badges/badges'
import { ButtonGroup, ButtonGroupItem } from '@/components/base/button-group/button-group'
import { StringSelect } from './StringSelect'
import { PersonaSection } from './PersonaSection'
import type { AiProviderProfile, AiRoutingMode } from '@/kira/ai/aiProviderDomain'
import { aiRoutingLabels } from '@/kira/ai/aiProviderDomain'

type TFn = (key: string, vars?: Record<string, string>) => string

export function SettingsGeneralTab({
  routingMode,
  onRoutingModeChange,
  remoteProviders,
  selectedProviderId,
  onSelectedProviderChange,
  connectedProviderCount,
  totalProviderCount,
  localModelAvailable,
  localModelStatus,
  lang,
  setLang,
  railIconMode,
  setRailIconMode,
  T,
  t,
}: {
  routingMode: AiRoutingMode
  onRoutingModeChange: (mode: AiRoutingMode) => void
  remoteProviders: AiProviderProfile[]
  selectedProviderId: string
  onSelectedProviderChange: (providerId: string) => void
  connectedProviderCount: number
  totalProviderCount: number
  localModelAvailable: boolean
  localModelStatus: string
  lang: 'en' | 'vi'
  setLang: (lang: 'en' | 'vi') => void
  railIconMode: 'color' | 'mono'
  setRailIconMode: (mode: 'color' | 'mono') => void
  T: ComponentType<{ k: string }>
  t: TFn
}) {
  return (
    <div className="flex flex-col gap-6">
      <PersonaSection lang={lang} />
      <section className="flex flex-wrap items-end gap-3 border-b border-secondary pb-5" aria-label={t('settings.general.aiDefaultsAria')}>
        <StringSelect
          aria-label={t('settings.general.routing')}
          label={t('settings.general.routing')}
          value={routingMode}
          onChange={(value) => onRoutingModeChange(value as AiRoutingMode)}
          options={Object.keys(aiRoutingLabels).map((mode) => ({ value: mode, label: aiRoutingLabels[mode as AiRoutingMode] }))}
          className="min-w-40"
          size="sm"
        />
        <StringSelect
          aria-label={t('settings.general.remote')}
          label={t('settings.general.remote')}
          value={selectedProviderId}
          onChange={onSelectedProviderChange}
          options={remoteProviders.map((provider) => ({ value: provider.id, label: provider.name }))}
          isDisabled={remoteProviders.length === 0}
          className="min-w-40"
          size="sm"
        />
        <div className="ml-auto flex items-center gap-2">
          <Badge color="gray" size="md">
            {t('settings.general.providersCount', { connected: String(connectedProviderCount), total: String(totalProviderCount) })}
          </Badge>
          <Badge color={localModelAvailable ? 'success' : 'gray'} size="md">
            {t('settings.general.localAvailability', { availability: localModelAvailable ? t('settings.general.available') : t('settings.general.unavailable') })}
          </Badge>
        </div>
      </section>

      <section className="flex flex-col gap-2" aria-label={t('lang.label')}>
        <h3 className="text-md font-semibold text-primary">
          <T k="lang.label" />
        </h3>
        <p className="text-sm text-tertiary">
          <T k="lang.hint" />
        </p>
        <ButtonGroup
          aria-label={t('lang.label')}
          size="sm"
          selectedKeys={new Set([lang])}
          onSelectionChange={(keys) => {
            const next = [...keys][0]
            if (next === 'en' || next === 'vi') setLang(next)
          }}
        >
          {/* Language NAMES, not UI copy — "English" and "Tiếng Việt" read the
              same regardless of which one is currently selected. */}
          <ButtonGroupItem id="en">English</ButtonGroupItem>
          <ButtonGroupItem id="vi">Tiếng Việt</ButtonGroupItem>
        </ButtonGroup>
      </section>

      <section className="flex flex-col gap-2" aria-label={t('settings.general.railIcons')}>
        <h3 className="text-md font-semibold text-primary">{t('settings.general.railIcons')}</h3>
        <p className="text-sm text-tertiary">{t('settings.general.railIconsHint')}</p>
        <ButtonGroup
          aria-label={t('settings.general.railIcons')}
          size="sm"
          selectedKeys={new Set([railIconMode])}
          onSelectionChange={(keys) => {
            const next = [...keys][0]
            if (next === 'color' || next === 'mono') setRailIconMode(next)
          }}
        >
          <ButtonGroupItem id="color">{t('settings.general.color')}</ButtonGroupItem>
          <ButtonGroupItem id="mono">{t('settings.general.monochrome')}</ButtonGroupItem>
        </ButtonGroup>
      </section>

      <section className="flex flex-col gap-2" aria-label={t('settings.general.localModel')}>
        <h3 className="text-md font-semibold text-primary">{t('settings.general.local')}</h3>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-tertiary">{t('settings.general.appleFoundationModels')}</dt>
          <dd className="text-primary">{localModelAvailable ? t('settings.general.available') : t('settings.general.unavailable')}</dd>
          <dt className="text-tertiary">{t('settings.general.status')}</dt>
          <dd className="text-primary">{localModelStatus}</dd>
          <dt className="text-tertiary">{t('settings.general.defaultUse')}</dt>
          <dd className="text-primary">{t('settings.general.taggingClassification')}</dd>
        </dl>
      </section>
    </div>
  )
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Dialog, Modal, ModalOverlay } from '@/components/application/modals/modal'
import { Button } from '@/components/base/buttons/button'
import { Tooltip } from '@/components/base/tooltip/tooltip'
import { UiKitPortalHost } from '@/kira/uikit/PortalHost'
import { ONBOARDING_STEPS, type OnboardingStateV2, type OnboardingStepId } from '@/kira/onboarding'
import type { AiProviderProfile, ExtensionInstallStatus } from '@/kira/ai/aiProviderDomain'
import type { PinterestConnectionKnowledge } from '@/kira/pinterestConnection'
import type { McpServerInfo } from '@/kira/mcpServer'
import { OnboardingStepPersona } from './OnboardingStepPersona'
import { OnboardingStepAi } from './OnboardingStepAi'
import { OnboardingStepExtension } from './OnboardingStepExtension'
import { OnboardingStepMcp } from './OnboardingStepMcp'
import { OnboardingStepBoard } from './OnboardingStepBoard'

type TFn = (key: string, vars?: Record<string, string>) => string

// Same mount-focus fix as Settings' own dialog (SettingsView.tsx) — React
// Aria defers focus to rAF for a virtual click (e.g. a screen reader), which
// leaves Escape/Tab going nowhere for ~500ms. Focusing synchronously here
// first satisfies useDialog's "focus already inside" check.
function FocusDialogOnMount() {
  const anchorRef = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const dialog = anchorRef.current?.closest<HTMLElement>('[role="dialog"]')
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true })
  }, [])
  return <span ref={anchorRef} hidden />
}

/**
 * KIRA onboarding wizard — docs/design/onboarding-spec.md.
 *
 * Replaces the old two-line OnboardingOverlay (a custom backdrop with no
 * step concept) with a real Modal/Dialog, same mechanism Settings uses, so
 * reopening it while Settings is open is a content swap inside one overlay
 * stack instead of two custom backdrops layered on top of each other.
 *
 * Every step is skippable (§2.1) and the five segments are free-jump, not
 * linear — clicking an already-passed or current segment in the progress
 * bar just moves there (§3.5). "Passed" is derived from state alone: a step
 * index below the current one, or in skippedSteps.
 */
export function OnboardingWizard({
  state,
  onJump,
  onSkip,
  onNext,
  onExit,
  onFinish,
  lang,
  t,
  aiProviders,
  onAiConnect,
  onAiTest,
  extensionInstallStatus,
  onExtensionAction,
  onExtensionRefresh,
  onCopyChromeDistPath,
  pinterestConnectionStatus,
  onOpenPinterestLogin,
  mcpServerStatus,
  onToggleMcpServer,
  onCopyMcpClientConfig,
  aiAvailable,
  onOpenWelcome,
  onDraftBoard,
}: {
  state: OnboardingStateV2
  onJump: (step: OnboardingStepId) => void
  onSkip: () => void
  onNext: () => void
  onExit: () => void
  onFinish: () => void
  lang: 'en' | 'vi'
  t: TFn
  aiProviders: AiProviderProfile[]
  onAiConnect: (providerId: string, secret?: string) => Promise<{ connected: boolean; message: string }>
  onAiTest: (providerId: string) => void | Promise<void>
  extensionInstallStatus: ExtensionInstallStatus
  onExtensionAction: (targetId: string) => void
  onExtensionRefresh: () => void
  onCopyChromeDistPath: () => void | Promise<void>
  pinterestConnectionStatus: PinterestConnectionKnowledge | null
  onOpenPinterestLogin: () => void
  mcpServerStatus: McpServerInfo
  onToggleMcpServer: (nextEnabled: boolean) => Promise<void>
  onCopyMcpClientConfig: (target: 'claude_desktop' | 'claude_code_cli') => Promise<string>
  aiAvailable: boolean
  onOpenWelcome: () => void
  onDraftBoard: (prompt: string) => Promise<string | null>
}) {
  const currentStep = state.currentStep ?? 'persona'
  const currentIndex = ONBOARDING_STEPS.indexOf(currentStep)

  const [isPortalReady, setIsPortalReady] = useState(false)
  useEffect(() => setIsPortalReady(true), [])

  const isLastStep = currentIndex === ONBOARDING_STEPS.length - 1

  return (
    // uikit-passthrough-host (styles.css): this host sits bare under
    // .app-shell with no already-elevated ancestor of its own, same as the
    // close-file/quit confirm host below it. Without it, PortalHost's own
    // `isolation: isolate` traps this dialog's z-index and backdrop-filter
    // inside a separate layer — the backdrop stops dimming/blurring the
    // canvas behind it, and (when Settings is also open) this dialog can
    // win hit-testing but still lose the paint order to Settings' own
    // overlay. `display: contents` removes the wrapper's box entirely, so
    // both effects resolve against the real shared ancestor instead.
    <UiKitPortalHost className="kira-uikit uikit-passthrough-host">
      {isPortalReady && (
        <ModalOverlay
          isOpen
          onOpenChange={(isOpen) => !isOpen && onExit()}
          isDismissable
          // z-50 (the shared default) ties with .library-drawer-panel, which
          // then wins the paint order on first launch when the drawer is
          // already open — same fix styles.css already uses for
          // .canvas-bottom-bar.has-kira-open.
          className="z-[60]"
        >
          <Modal className="flex h-[min(640px,calc(100vh-32px))] w-[min(640px,calc(100vw-32px))] max-w-none flex-col overflow-hidden border border-secondary">
            <Dialog aria-label={t('onboarding.wizard.title')} className="flex h-full w-full flex-col overflow-hidden">
              <FocusDialogOnMount />

              <header className="flex items-center justify-between gap-3 border-b border-secondary p-4">
                <div className="flex items-center gap-1.5" role="tablist" aria-label={t('onboarding.wizard.title')}>
                  {ONBOARDING_STEPS.map((step, index) => {
                    const isCurrent = step === currentStep
                    const isPassed = index < currentIndex || state.skippedSteps.includes(step)
                    return (
                      <Tooltip key={step} title={t(`onboarding.step.${step}.title`)}>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={isCurrent}
                          aria-label={t(`onboarding.step.${step}.title`)}
                          onClick={() => onJump(step)}
                          className={
                            isCurrent
                              ? 'h-1.5 w-10 rounded-full bg-brand-solid ring-2 ring-offset-2 ring-offset-primary ring-brand'
                              : isPassed
                                ? 'h-1.5 w-10 rounded-full bg-brand-solid'
                                : 'h-1.5 w-10 rounded-full bg-quaternary'
                          }
                        />
                      </Tooltip>
                    )
                  })}
                </div>
                <Button color="tertiary" size="sm" iconLeading={X} onPress={onExit} aria-label={t('onboarding.exit')} />
              </header>

              <div className="min-w-0 flex-1 overflow-y-auto p-4">
                <div className="mb-4 flex flex-col gap-1">
                  <h2 className="text-lg font-semibold text-primary">{t(`onboarding.step.${currentStep}.title`)}</h2>
                  <p className="text-sm text-tertiary">{t(`onboarding.step.${currentStep}.hint`)}</p>
                </div>

                {currentStep === 'persona' && <OnboardingStepPersona lang={lang} />}
                {currentStep === 'ai' && <OnboardingStepAi providers={aiProviders} onConnect={onAiConnect} onTest={onAiTest} t={t} />}
                {currentStep === 'extension' && (
                  <OnboardingStepExtension
                    extensionInstallStatus={extensionInstallStatus}
                    onExtensionAction={onExtensionAction}
                    onExtensionRefresh={onExtensionRefresh}
                    onCopyChromeDistPath={onCopyChromeDistPath}
                    pinterestConnectionStatus={pinterestConnectionStatus}
                    onOpenPinterestLogin={onOpenPinterestLogin}
                    lang={lang}
                    t={t}
                  />
                )}
                {currentStep === 'mcp' && <OnboardingStepMcp status={mcpServerStatus} onToggle={onToggleMcpServer} onCopyClientConfig={onCopyMcpClientConfig} t={t} />}
                {currentStep === 'board' && (
                  <OnboardingStepBoard
                    aiAvailable={aiAvailable}
                    onOpenWelcome={onOpenWelcome}
                    onDraftBoard={onDraftBoard}
                    onGoToAiStep={() => onJump('ai')}
                    onFinish={onFinish}
                    t={t}
                  />
                )}
              </div>

              <footer className="flex items-center justify-end gap-2 border-t border-secondary p-4">
                {isLastStep ? (
                  <Button color="primary" size="md" onPress={onFinish}>
                    {t('onboarding.step.board.finish')}
                  </Button>
                ) : (
                  <>
                    <Button color="tertiary" size="md" onPress={onSkip}>
                      {t('common.skip')}
                    </Button>
                    <Button color="primary" size="md" onPress={onNext}>
                      {t('common.next')}
                    </Button>
                  </>
                )}
              </footer>
            </Dialog>
          </Modal>
        </ModalOverlay>
      )}
    </UiKitPortalHost>
  )
}

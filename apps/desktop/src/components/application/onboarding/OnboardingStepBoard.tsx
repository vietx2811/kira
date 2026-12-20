import { useState } from 'react'
import { Button } from '@/components/base/buttons/button'
import { TextArea } from '@/components/base/textarea/textarea'

type TFn = (key: string, vars?: Record<string, string>) => string

// Two ways to leave onboarding with something on the board instead of a
// blank canvas (onboarding-spec.md §4.5). Both reuse functions main.tsx
// already has for the same job elsewhere (zero-state welcome template /
// AI draft) — this step only owns the choice between them.
export function OnboardingStepBoard({
  aiAvailable,
  onOpenWelcome,
  onDraftBoard,
  onGoToAiStep,
  onFinish,
  t,
}: {
  aiAvailable: boolean
  onOpenWelcome: () => void
  onDraftBoard: (prompt: string) => Promise<string | null>
  onGoToAiStep: () => void
  onFinish: () => void
  t: TFn
}) {
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submitDraft() {
    if (!prompt.trim()) return
    setBusy(true)
    setError(null)
    try {
      const result = await onDraftBoard(prompt.trim())
      if (result) setError(result)
      else onFinish()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Button color="secondary" size="md" className="self-start" onPress={onOpenWelcome}>
        {t('onboarding.step.board.welcome')}
      </Button>

      <div className="flex flex-col gap-2 rounded-lg border border-secondary p-3">
        <p className="text-sm text-tertiary">{t('onboarding.step.board.aiPrompt')}</p>
        <TextArea
          size="sm"
          rows={3}
          value={prompt}
          onChange={setPrompt}
          isDisabled={!aiAvailable || busy}
        />
        {aiAvailable ? (
          <Button color="primary" size="sm" className="self-start" isLoading={busy} isDisabled={busy || !prompt.trim()} onPress={() => void submitDraft()}>
            {busy ? t('ai.status.drafting') : t('onboarding.step.board.draftButton')}
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-sm text-tertiary">{t('onboarding.step.board.aiDisabledHint')}</span>
            <Button color="tertiary" size="sm" onPress={onGoToAiStep}>
              {t('onboarding.step.ai.title')}
            </Button>
          </div>
        )}
        {error && (
          <p className="text-sm text-error-primary" role="alert">
            {error}
            {/not signed in|sign in|no ai|chatgpt/i.test(error) && (
              <>
                {' '}
                <button type="button" className="text-brand-secondary underline" onClick={onGoToAiStep}>
                  {t('onboarding.step.ai.title')}
                </button>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  )
}

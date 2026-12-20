// Onboarding wizard state — docs/design/onboarding-spec.md §3.2/§3.3.
//
// Only two things can't be derived from data already in the app (persona
// file, AI providers, extension install status, MCP flag, open project):
// which step the user was on, and which steps they chose to skip. That's
// the whole schema. "completed" folds in the old v1 flag so a single read
// tells the caller whether to show the wizard at all.

export type OnboardingStepId = 'persona' | 'ai' | 'extension' | 'mcp' | 'board'

export const ONBOARDING_STEPS: readonly OnboardingStepId[] = ['persona', 'ai', 'extension', 'mcp', 'board']

export type OnboardingStateV2 = {
  version: 2
  completed: boolean
  currentStep: OnboardingStepId | null
  skippedSteps: OnboardingStepId[]
}

const V1_KEY = 'kira.onboarding.v1.completed'
const V2_KEY = 'kira.onboarding.v2.state'

function isOnboardingStepId(value: unknown): value is OnboardingStepId {
  return typeof value === 'string' && (ONBOARDING_STEPS as readonly string[]).includes(value)
}

function isOnboardingStateV2(value: unknown): value is OnboardingStateV2 {
  if (!value || typeof value !== 'object') return false
  const state = value as Partial<OnboardingStateV2>
  return (
    state.version === 2 &&
    typeof state.completed === 'boolean' &&
    (state.currentStep === null || state.currentStep === undefined || isOnboardingStepId(state.currentStep)) &&
    Array.isArray(state.skippedSteps) &&
    state.skippedSteps.every(isOnboardingStepId)
  )
}

function freshState(): OnboardingStateV2 {
  return { version: 2, completed: false, currentStep: null, skippedSteps: [] }
}

// Reads the v2 state, migrating a completed v1 flag in place (once) the
// first time v2 has never been written. A v1 flag that was never set to
// 'true' (overlay seen, never finished — or never seen at all) has nothing
// to migrate: both cases just start the v2 wizard fresh at step 1, same as
// a brand-new install.
export function readOnboardingState(): OnboardingStateV2 {
  if (typeof window === 'undefined') return { version: 2, completed: true, currentStep: null, skippedSteps: [] }
  const stored = window.localStorage.getItem(V2_KEY)
  if (stored) {
    try {
      const parsed: unknown = JSON.parse(stored)
      if (isOnboardingStateV2(parsed)) return parsed
    } catch {
      // Falls through to the fresh/migrated state below.
    }
  }
  if (window.localStorage.getItem(V1_KEY) === 'true') {
    const migrated: OnboardingStateV2 = { version: 2, completed: true, currentStep: null, skippedSteps: [] }
    window.localStorage.setItem(V2_KEY, JSON.stringify(migrated))
    window.localStorage.removeItem(V1_KEY)
    return migrated
  }
  return freshState()
}

export function writeOnboardingState(state: OnboardingStateV2) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(V2_KEY, JSON.stringify(state))
}

// Settings > Advanced > "Restart onboarding" — reopens at step 1 with a
// clean skip list, but does not force Settings closed/open behind it (the
// wizard is its own Modal now, not a second overlay stacked on Settings).
export function restartOnboardingState(): OnboardingStateV2 {
  return { version: 2, completed: false, currentStep: 'persona', skippedSteps: [] }
}

export function finishOnboardingState(): OnboardingStateV2 {
  return { version: 2, completed: true, currentStep: null, skippedSteps: [] }
}

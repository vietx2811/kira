/**
 * Run with: bun test apps/desktop/src/kira
 *
 * onboarding.ts guards every read/write behind `typeof window === 'undefined'`
 * (so it's a no-op during SSR-ish evaluation), so these tests stub a minimal
 * `window.localStorage` rather than relying on a DOM test environment.
 */
import { describe, expect, test } from 'bun:test'
import { finishOnboardingState, readOnboardingState, restartOnboardingState, writeOnboardingState } from './onboarding'
import type { OnboardingStateV2 } from './onboarding'

class FakeStorage {
  private store = new Map<string, string>()
  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value)
  }
  removeItem(key: string): void {
    this.store.delete(key)
  }
}

// Each test gets its own storage and its own `window` stub, so none of them
// can see another's localStorage state.
function withFakeWindow<T>(run: (storage: FakeStorage) => T): T {
  const storage = new FakeStorage()
  const previous = (globalThis as { window?: unknown }).window
  ;(globalThis as { window?: unknown }).window = { localStorage: storage }
  try {
    return run(storage)
  } finally {
    ;(globalThis as { window?: unknown }).window = previous
  }
}

describe('readOnboardingState — v1 to v2 migration', () => {
  test('a completed v1 flag migrates to a completed v2 state and the v1 key is removed', () => {
    withFakeWindow((storage) => {
      storage.setItem('kira.onboarding.v1.completed', 'true')
      const state = readOnboardingState()
      expect(state).toEqual({ version: 2, completed: true, currentStep: null, skippedSteps: [] })
      expect(storage.getItem('kira.onboarding.v1.completed')).toBe(null)
      expect(storage.getItem('kira.onboarding.v2.state')).toBe(JSON.stringify(state))
    })
  })

  test('migration only runs once: a second read sees the already-written v2 state, not a fresh migration', () => {
    withFakeWindow((storage) => {
      storage.setItem('kira.onboarding.v1.completed', 'true')
      readOnboardingState()
      // Simulate a later session where v1 was deleted but something put the
      // key back (shouldn't happen, but a second read must still just read
      // v2 — not re-derive from a stray v1 flag).
      storage.setItem('kira.onboarding.v1.completed', 'true')
      const state = readOnboardingState()
      expect(state).toEqual({ version: 2, completed: true, currentStep: null, skippedSteps: [] })
    })
  })

  test('v1 absent (never seen the old overlay) starts fresh at step 1, not completed', () => {
    withFakeWindow(() => {
      const state = readOnboardingState()
      expect(state).toEqual({ version: 2, completed: false, currentStep: null, skippedSteps: [] })
    })
  })

  test('v1 explicitly "false" (overlay seen, never finished) also starts fresh — nothing to migrate', () => {
    withFakeWindow((storage) => {
      storage.setItem('kira.onboarding.v1.completed', 'false')
      const state = readOnboardingState()
      expect(state).toEqual({ version: 2, completed: false, currentStep: null, skippedSteps: [] })
    })
  })
})

describe('readOnboardingState — corrupted or invalid v2 storage', () => {
  test('unparseable JSON in the v2 key falls through to a fresh state instead of throwing', () => {
    withFakeWindow((storage) => {
      storage.setItem('kira.onboarding.v2.state', '{not json')
      expect(() => readOnboardingState()).not.toThrow()
      expect(readOnboardingState()).toEqual({ version: 2, completed: false, currentStep: null, skippedSteps: [] })
    })
  })

  test('valid JSON with the wrong shape (bad version) falls through to a fresh state', () => {
    withFakeWindow((storage) => {
      storage.setItem('kira.onboarding.v2.state', JSON.stringify({ version: 1, completed: true, currentStep: null, skippedSteps: [] }))
      expect(readOnboardingState()).toEqual({ version: 2, completed: false, currentStep: null, skippedSteps: [] })
    })
  })

  test('valid JSON with an unknown step id falls through to a fresh state', () => {
    withFakeWindow((storage) => {
      storage.setItem(
        'kira.onboarding.v2.state',
        JSON.stringify({ version: 2, completed: false, currentStep: 'not-a-real-step', skippedSteps: [] }),
      )
      expect(readOnboardingState()).toEqual({ version: 2, completed: false, currentStep: null, skippedSteps: [] })
    })
  })

  test('valid JSON with a non-array skippedSteps falls through to a fresh state', () => {
    withFakeWindow((storage) => {
      storage.setItem('kira.onboarding.v2.state', JSON.stringify({ version: 2, completed: false, currentStep: null, skippedSteps: 'persona' }))
      expect(readOnboardingState()).toEqual({ version: 2, completed: false, currentStep: null, skippedSteps: [] })
    })
  })

  test('a corrupted v2 key still falls back to a completed v1 flag when one is present', () => {
    withFakeWindow((storage) => {
      storage.setItem('kira.onboarding.v2.state', '{not json')
      storage.setItem('kira.onboarding.v1.completed', 'true')
      expect(readOnboardingState()).toEqual({ version: 2, completed: true, currentStep: null, skippedSteps: [] })
    })
  })
})

describe('readOnboardingState — no window (SSR-ish evaluation)', () => {
  test('reports completed so the wizard never opens where there is nowhere to persist it', () => {
    const previous = (globalThis as { window?: unknown }).window
    delete (globalThis as { window?: unknown }).window
    try {
      expect(readOnboardingState()).toEqual({ version: 2, completed: true, currentStep: null, skippedSteps: [] })
    } finally {
      ;(globalThis as { window?: unknown }).window = previous
    }
  })
})

describe('writeOnboardingState', () => {
  test('a written state with skipped steps round-trips exactly through localStorage', () => {
    withFakeWindow((storage) => {
      const state: OnboardingStateV2 = { version: 2, completed: false, currentStep: 'board', skippedSteps: ['ai', 'mcp'] }
      writeOnboardingState(state)
      expect(storage.getItem('kira.onboarding.v2.state')).toBe(JSON.stringify(state))
      expect(readOnboardingState()).toEqual(state)
    })
  })

  test('is a no-op without a window — does not throw', () => {
    const previous = (globalThis as { window?: unknown }).window
    delete (globalThis as { window?: unknown }).window
    try {
      expect(() => writeOnboardingState({ version: 2, completed: true, currentStep: null, skippedSteps: [] })).not.toThrow()
    } finally {
      ;(globalThis as { window?: unknown }).window = previous
    }
  })
})

describe('restartOnboardingState', () => {
  test('reopens at the persona step with an empty skip list, not completed', () => {
    expect(restartOnboardingState()).toEqual({ version: 2, completed: false, currentStep: 'persona', skippedSteps: [] })
  })

  test('restarting after skips/progress produces a clean slate, independent of prior state', () => {
    withFakeWindow((storage) => {
      writeOnboardingState({ version: 2, completed: false, currentStep: 'board', skippedSteps: ['ai', 'extension', 'mcp'] })
      const restarted = restartOnboardingState()
      writeOnboardingState(restarted)
      expect(JSON.parse(storage.getItem('kira.onboarding.v2.state')!)).toEqual({
        version: 2,
        completed: false,
        currentStep: 'persona',
        skippedSteps: [],
      })
    })
  })
})

describe('finishOnboardingState', () => {
  test('marks onboarding completed with no current step and no skipped steps', () => {
    expect(finishOnboardingState()).toEqual({ version: 2, completed: true, currentStep: null, skippedSteps: [] })
  })

  test('finishing from a state with skipped steps drops them — once done, skips no longer matter', () => {
    withFakeWindow((storage) => {
      writeOnboardingState({ version: 2, completed: false, currentStep: 'board', skippedSteps: ['ai', 'mcp'] })
      writeOnboardingState(finishOnboardingState())
      expect(JSON.parse(storage.getItem('kira.onboarding.v2.state')!)).toEqual({
        version: 2,
        completed: true,
        currentStep: null,
        skippedSteps: [],
      })
    })
  })
})

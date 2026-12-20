import { PersonaSection } from '@/components/application/settings/PersonaSection'

// Reuses the Settings > General persona form as-is — onboarding-spec.md
// §4.1 is explicit that this means the literal component, not a lookalike.
// The step title/hint (onboarding.step.persona.*) is rendered once by the
// wizard shell, not here — PersonaSection already carries its own header.
export function OnboardingStepPersona({ lang }: { lang: 'en' | 'vi' }) {
  return <PersonaSection lang={lang} />
}

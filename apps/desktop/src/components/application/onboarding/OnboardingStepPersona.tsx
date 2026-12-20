import { PersonaSection } from '@/components/application/settings/PersonaSection'

// Reuses the Settings > General persona form as-is — onboarding-spec.md
// §4.1 is explicit that this means the literal component, not a lookalike.
// The step title/hint (onboarding.step.persona.*) is rendered once by the
// wizard shell: hideHeader drops PersonaSection's own "About you" header so
// the step doesn't show it twice. Settings itself still gets the header.
export function OnboardingStepPersona({ lang }: { lang: 'en' | 'vi' }) {
  return <PersonaSection lang={lang} hideHeader />
}

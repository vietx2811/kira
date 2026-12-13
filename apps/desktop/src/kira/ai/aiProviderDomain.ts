// AI provider domain: types, labels, templates, and native-bridge functions
// shared by main.tsx (provider onboarding, routing, generation) and the
// Settings > AI Providers tab (apps/desktop/src/components/application/
// settings/). Extracted out of main.tsx (PHA 1 Untitled UI migration,
// 2026-09-16) as a first, low-risk step toward breaking up the 20k-line
// file: everything below is pure data or a pure function with no closure
// over app/component state, so relocating it changes nothing at the call
// sites beyond "imported" instead of "locally declared".
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

// This module is imported by main.tsx and by the Settings components (which
// receive their own `t` as a prop) — both already have a translator, neither
// wants this module to import UI_STRINGS/Lang from main.tsx (that would be
// circular). So every label/copy function below takes the caller's `t` as a
// plain callback instead (i18n sweep follow-up, 2026-12-13): the domain
// stays pure data plus stable ids, translation happens at render time.
export type TFn = (key: string, vars?: Record<string, string>) => string

export type AiTaskKind =
  | 'tag_reference'
  | 'classify_reference'
  | 'find_similar'
  | 'generate_palette'
  | 'rebalance_palette'
  | 'generate_outline'
  | 'generate_node'
  | 'summarize_diagram'
export type AiProviderType =
  | 'apple_foundation'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openrouter'
  | 'ollama'
  | 'lm_studio'
  | 'custom_openai_compatible'
  | 'codex'
  | 'claude_code'
export type AiAuthMode = 'local' | 'api_key' | 'oauth' | 'openai_compatible'
export type AiProviderStatus = 'connected' | 'unavailable' | 'billing_separate' | 'key_missing'
export type AiRoutingMode = 'local_only' | 'prefer_local' | 'selected_remote'
export type AiProviderProfile = {
  id: string
  type: AiProviderType
  name: string
  authMode: AiAuthMode
  baseUrl?: string
  model: string
  status: AiProviderStatus
  secretRef?: string
  defaultFor: AiTaskKind[]
  discoveredModels?: string[]
  discoveredModelLabels?: Record<string, string>
  lastTestedAt?: string
  lastMessage?: string
  userManaged?: boolean
}
export type AiSettingsSnapshot = {
  providers: AiProviderProfile[]
  routingMode: AiRoutingMode
  selectedProviderId: string
}
export type AiProviderTestResult = {
  connected: boolean
  status: string
  message: string
}
export type AiModelListResult = {
  status: string
  models: string[]
  // Display names by model id, when the provider reports them (Claude Code does).
  modelLabels?: Record<string, string>
}
export type AiGenerationResult = {
  status: string
  content: string
}
export type ExtensionTargetStatus = {
  installed: boolean
  disabled: boolean
  available: boolean
  detail: string
  installPath: string
}
export type ExtensionInstallStatus = {
  chrome: ExtensionTargetStatus
  safari: ExtensionTargetStatus
}
// reason is a stable code (optionally "code:{\"jsonVars\"}" for the two cases
// that embed a provider name), produced by selectAiProviderForTask in
// main.tsx, so it can be translated at render time instead of baking English
// into that function's return value.
export function aiTaskRouteReasonLabel(reason: string, t: TFn): string {
  const sep = reason.indexOf(':{')
  const code = sep === -1 ? reason : reason.slice(0, sep)
  const vars = sep === -1 ? undefined : (JSON.parse(reason.slice(sep + 1)) as Record<string, string>)
  return t(`aiRoute.reason.${code}`, vars)
}

export function aiTaskRouteProviderNameLabel(route: AiTaskRoute, t: TFn): string {
  return route.providerId ? route.providerName : t('status.unavailable')
}

export type AiTaskRoute = {
  task: AiTaskKind
  providerId: string | null
  providerName: string
  status: AiProviderStatus | 'local_fallback'
  reason: string
}

export const AI_TASK_KINDS: readonly AiTaskKind[] = [
  'tag_reference',
  'classify_reference',
  'find_similar',
  'generate_palette',
  'rebalance_palette',
  'generate_outline',
  'generate_node',
  'summarize_diagram',
]

export function aiTaskLabel(task: AiTaskKind, t: TFn): string {
  return t(`aiTask.${task}`)
}

// Grouped for the provider capability picker so 8 flat checkboxes read as
// two clusters instead of one dense row (DESIGN.md §2.1 — group before you
// dump everything at one altitude).
export const aiTaskGroups: { id: 'tagging' | 'canvasGeneration'; tasks: AiTaskKind[] }[] = [
  { id: 'tagging', tasks: ['tag_reference', 'classify_reference', 'find_similar'] },
  {
    id: 'canvasGeneration',
    tasks: ['generate_palette', 'rebalance_palette', 'generate_outline', 'generate_node', 'summarize_diagram'],
  },
]

export function aiTaskGroupLabel(id: 'tagging' | 'canvasGeneration', t: TFn): string {
  return t(`aiTaskGroup.${id}`)
}

export const aiProviderTypeLabels: Record<AiProviderType, string> = {
  apple_foundation: 'Apple Foundation Models',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
  ollama: 'Ollama',
  lm_studio: 'LM Studio',
  custom_openai_compatible: 'OpenAI-compatible',
  codex: 'Codex',
  claude_code: 'Claude Code',
}

// Validation-only lists (isAiProviderProfile/isAiSettingsSnapshot in main.tsx
// used to check membership in aiProviderStatusLabels/aiRoutingLabels; those
// Records are gone now that the labels are translated functions, so the
// valid-value check moved to these plain arrays).
export const AI_PROVIDER_STATUSES: readonly AiProviderStatus[] = ['connected', 'unavailable', 'billing_separate', 'key_missing']
export const AI_ROUTING_MODES: readonly AiRoutingMode[] = ['local_only', 'prefer_local', 'selected_remote']

export function aiProviderStatusLabel(status: AiProviderStatus, t: TFn): string {
  return t(`aiProviderStatus.label.${status}`)
}

export function aiProviderStatusCopy(status: AiProviderStatus, t: TFn): string {
  return t(`aiProviderStatus.copy.${status}`)
}

export function aiRoutingLabel(mode: AiRoutingMode, t: TFn): string {
  return t(`aiRouting.${mode}`)
}

export const providerConnectionNotes = [
  { id: 'openai', providerId: 'openai', href: 'https://platform.openai.com/api-keys' },
  { id: 'anthropic', providerId: 'anthropic', href: 'https://console.anthropic.com/settings/keys' },
  { id: 'local', providerId: 'apple-foundation', href: '' },
  { id: 'codex', providerId: 'codex', href: '' },
] as const

export function providerConnectionNoteTitle(id: (typeof providerConnectionNotes)[number]['id'], t: TFn): string {
  return t(`providerConnectionNote.${id}.title`)
}

export function providerConnectionNoteTruth(id: (typeof providerConnectionNotes)[number]['id'], t: TFn): string {
  return t(`providerConnectionNote.${id}.truth`)
}

export function providerConnectionNoteAction(id: (typeof providerConnectionNotes)[number]['id'], t: TFn): string {
  return t(`providerConnectionNote.${id}.action`)
}

// Where to mint a personal API key for the "bring your own key" flow, per provider type.
export function aiProviderKeyHelp(type: AiProviderType, t: TFn): { href: string; label: string } | null {
  switch (type) {
    case 'openai':
      return { href: 'https://platform.openai.com/api-keys', label: t('aiProviderKeyHelp.openai') }
    case 'anthropic':
      return { href: 'https://console.anthropic.com/settings/keys', label: t('aiProviderKeyHelp.anthropic') }
    case 'codex':
    case 'claude_code':
      return null
    default:
      return null
  }
}

export const extensionInstallTargets = [
  {
    id: 'chrome',
    title: 'Chrome / Chromium',
    href: 'chrome://extensions',
    installActionId: 'chrome_dist',
    settingsActionId: 'chrome',
  },
  {
    id: 'safari',
    title: 'Safari',
    href: 'x-apple.systempreferences:com.apple.Safari-Settings.extension',
    installActionId: 'safari_app',
    settingsActionId: 'safari',
  },
] as const

export function extensionTargetStatusLabel(id: (typeof extensionInstallTargets)[number]['id'], t: TFn): string {
  return t(`extensionTarget.${id}.status`)
}
export function extensionTargetPrimary(id: (typeof extensionInstallTargets)[number]['id'], t: TFn): string {
  return t(`extensionTarget.${id}.primary`)
}
export function extensionTargetSecondary(id: (typeof extensionInstallTargets)[number]['id'], t: TFn): string {
  return t(`extensionTarget.${id}.secondary`)
}
export function extensionTargetInstruction(id: (typeof extensionInstallTargets)[number]['id'], t: TFn): string {
  return t(`extensionTarget.${id}.instruction`)
}
// Fallback clipboard text (handleCopyChromeDistPath) when the native sync
// can't resolve a real path — human-readable, not a path the user pastes
// as-is, so it stays translated like the rest of this copy. The one actual
// path it ever writes to the clipboard is syncChromeExtensionDist()'s own
// resolved path; this is only a description of where that bundle lives.
export function extensionTargetPath(id: (typeof extensionInstallTargets)[number]['id'], t: TFn): string {
  return t(`extensionTarget.${id}.path`)
}

export function defaultExtensionInstallStatus(t: TFn): ExtensionInstallStatus {
  return {
    chrome: {
      installed: false,
      disabled: false,
      available: true,
      detail: t('extensionTarget.statusCheckNotRun'),
      installPath: extensionTargetPath('chrome', t),
    },
    safari: {
      installed: false,
      disabled: false,
      available: true,
      detail: t('extensionTarget.statusCheckNotRun'),
      installPath: extensionTargetPath('safari', t),
    },
  }
}

export function extensionStatusForTarget(status: ExtensionInstallStatus, targetId: string) {
  return targetId === 'safari' ? status.safari : status.chrome
}

export const aiProviderTemplates: Record<Exclude<AiProviderType, 'apple_foundation'>, Omit<AiProviderProfile, 'id' | 'userManaged'>> = {
  openai: {
    type: 'openai',
    name: 'OpenAI Platform',
    authMode: 'api_key',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4.1-mini',
    status: 'key_missing',
    defaultFor: ['generate_outline', 'generate_node', 'summarize_diagram'],
  },
  anthropic: {
    type: 'anthropic',
    name: 'Anthropic Console',
    authMode: 'api_key',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-sonnet-4-6',
    status: 'key_missing',
    defaultFor: ['generate_outline', 'generate_node'],
  },
  gemini: {
    type: 'gemini',
    name: 'Gemini API',
    authMode: 'api_key',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-1.5-pro',
    status: 'key_missing',
    defaultFor: ['classify_reference', 'generate_palette', 'generate_node'],
  },
  openrouter: {
    type: 'openrouter',
    name: 'OpenRouter',
    authMode: 'openai_compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'auto',
    status: 'key_missing',
    defaultFor: ['find_similar', 'generate_outline', 'generate_node'],
  },
  ollama: {
    type: 'ollama',
    name: 'Ollama',
    authMode: 'openai_compatible',
    baseUrl: 'http://localhost:11434/v1',
    model: 'llama3.2',
    status: 'unavailable',
    defaultFor: ['tag_reference', 'classify_reference', 'generate_node'],
  },
  lm_studio: {
    type: 'lm_studio',
    name: 'LM Studio',
    authMode: 'openai_compatible',
    baseUrl: 'http://localhost:1234/v1',
    model: 'local-model',
    status: 'unavailable',
    defaultFor: ['tag_reference', 'generate_node'],
  },
  custom_openai_compatible: {
    type: 'custom_openai_compatible',
    name: 'Custom OpenAI-compatible',
    authMode: 'openai_compatible',
    baseUrl: 'http://localhost:8000/v1',
    model: 'model-id',
    status: 'key_missing',
    defaultFor: ['generate_node'],
  },
  codex: {
    type: 'codex',
    name: 'Codex CLI (ChatGPT login)',
    authMode: 'oauth',
    model: 'gpt-5.5',
    status: 'unavailable',
    defaultFor: ['generate_outline', 'generate_node', 'summarize_diagram'],
  },
  claude_code: {
    type: 'claude_code',
    name: 'Claude Code (CLI)',
    authMode: 'oauth',
    model: 'claude-sonnet-4-6',
    status: 'unavailable',
    defaultFor: [],
  },
}

// Types addable a second time from "Add other provider" — CLI singletons (codex, claude_code) and the
// local runtime (apple_foundation) are fixed default entries, not user-instantiable duplicates.
export const addableProviderTypes = (Object.keys(aiProviderTemplates) as Exclude<AiProviderType, 'apple_foundation'>[]).filter(
  (type) => type !== 'codex' && type !== 'claude_code',
)

// The handful of providers shown up front in Settings > AI Providers; everything else (extra
// OpenAI-compatible endpoints, Ollama, LM Studio, OpenRouter, Gemini, duplicate profiles) lives
// behind the "More providers" disclosure so the default view stays a short, obvious list.
export const primaryProviderTypeOrder: AiProviderType[] = ['apple_foundation', 'claude_code', 'codex', 'openai', 'anthropic']

export function formatMetadataTime(value: string, lang?: 'en' | 'vi') {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(lang === 'vi' ? 'vi-VN' : lang === 'en' ? 'en-US' : undefined)
}

export type CodexLoginEvent =
  | { type: 'oauth_url'; url: string }
  | { type: 'device_code'; verificationUrl: string; userCode: string }
  | { type: 'success' }
  | { type: 'error'; message: string }

export function requestCodexLogin(method: 'chatgpt' | 'device' | 'api-key', apiKey?: string) {
  return invoke<void>('codex_login', { method, apiKey })
}

export function cancelCodexLogin() {
  return invoke<void>('codex_cancel_login')
}

export function codexLogout() {
  return invoke<void>('codex_logout')
}

// Opens Terminal with `claude auth login` running. KIRA shows no login UI of its own and never
// handles the token — the CLI owns the flow end to end.
export function openClaudeCodeLoginTerminal() {
  return invoke<void>('claude_code_open_login_terminal')
}

export function onCodexLoginProgress(callback: (event: CodexLoginEvent) => void) {
  return listen<CodexLoginEvent>('codex://login', (event) => callback(event.payload))
}

// Detects the native error surfaced when a Codex (ChatGPT OAuth) provider runs a
// generation while the user is signed out. Used to turn a raw error into an
// actionable "sign in" prompt instead of dumping the message into the node body.
export function isCodexLoggedOutError(message: string): boolean {
  return /not signed in|sign in with chatgpt|not logged in/i.test(message)
}

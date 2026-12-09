/**
 * Pure logic for the reference-tag status line (OCR / AI tag refine, in
 * main.tsx's TagBlock): decides which translation key and variables a status
 * CODE maps to, and whether that code counts as an error.
 *
 * Before this module, `ocrStatusByImageId`/`modelStatusByImageId` stored the
 * literal English display copy itself (e.g. `'OCR failed'`), and a sibling
 * set (`AI_STATUS_ERROR_STRINGS`) matched that same copy to decide the error
 * style (i18n sweep, 2026-11-11: that copy could not be translated without
 * breaking the match). Callers now store one of the short, stable CODES
 * below instead; `parseAiTagStatus` turns a code into a translation key
 * (main.tsx calls `t(key, lang, vars)`) plus an `isError` flag, so display
 * text and the error match never go out of sync.
 *
 * No React, no DOM, no import from main.tsx — unit-testable on its own
 * (`bun test apps/desktop/src/kira`), same reasoning as the rest of this
 * directory (see README.md).
 */

export type AiTagStatusCode =
  | 'ocr:unavailable'
  | 'ocr:reading'
  | 'ocr:noText'
  | 'ocr:failed'
  | `ocr:suggestions:${number}`
  | 'tags:refining'
  | 'tags:localUnavailable'
  | 'tags:noNew'
  | 'tags:failed'
  | `tags:suggestions:${number}`

export interface AiTagStatusInfo {
  /** Key into UI_STRINGS (main.tsx), passed to `t(key, lang, vars)`. */
  key: string
  vars?: Record<string, string>
  /** Whether the shared status line should render with the error treatment. */
  isError: boolean
}

const STATUS_KEYS: Record<string, string> = {
  'ocr:unavailable': 'aiTagStatus.ocr.unavailable',
  'ocr:reading': 'aiTagStatus.ocr.reading',
  'ocr:noText': 'aiTagStatus.ocr.noText',
  'ocr:failed': 'aiTagStatus.ocr.failed',
  'tags:refining': 'aiTagStatus.tags.refining',
  'tags:localUnavailable': 'aiTagStatus.tags.localUnavailable',
  'tags:noNew': 'aiTagStatus.tags.noNew',
  'tags:failed': 'aiTagStatus.tags.failed',
}

const ERROR_CODES = new Set<string>(['ocr:unavailable', 'ocr:failed', 'tags:localUnavailable', 'tags:failed'])

const SUGGESTIONS_RE = /^(ocr|tags):suggestions:(\d+)$/

/** `code` is `Record<string, string>[imageId]`, so it can be `undefined` (no
    status yet) or, in principle, a stale/unknown string — both return `null`,
    which callers treat as "nothing to show". */
export function parseAiTagStatus(code: string | undefined): AiTagStatusInfo | null {
  if (!code) return null
  const suggestions = SUGGESTIONS_RE.exec(code)
  if (suggestions) {
    const count = Number(suggestions[2])
    return {
      key: count === 1 ? 'aiTagStatus.suggestion' : 'aiTagStatus.suggestions',
      vars: { count: String(count) },
      isError: false,
    }
  }
  const key = STATUS_KEYS[code]
  if (!key) return null
  return { key, isError: ERROR_CODES.has(code) }
}

export function aiTagSuggestionsCode(kind: 'ocr' | 'tags', count: number): AiTagStatusCode {
  return `${kind}:suggestions:${count}`
}

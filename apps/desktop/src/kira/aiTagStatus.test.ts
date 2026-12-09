/**
 * Run with: bun test apps/desktop/src/kira
 */
import { describe, expect, test } from 'bun:test'
import { aiTagSuggestionsCode, parseAiTagStatus } from './aiTagStatus'

describe('parseAiTagStatus', () => {
  test('undefined status (nothing set yet) is nothing to show', () => {
    expect(parseAiTagStatus(undefined)).toBe(null)
  })

  test('unknown/stale code is nothing to show, not a crash', () => {
    expect(parseAiTagStatus('some-old-english-copy')).toBe(null)
  })

  test('maps every known OCR code to its key and error flag', () => {
    expect(parseAiTagStatus('ocr:unavailable')).toEqual({ key: 'aiTagStatus.ocr.unavailable', isError: true })
    expect(parseAiTagStatus('ocr:reading')).toEqual({ key: 'aiTagStatus.ocr.reading', isError: false })
    expect(parseAiTagStatus('ocr:noText')).toEqual({ key: 'aiTagStatus.ocr.noText', isError: false })
    expect(parseAiTagStatus('ocr:failed')).toEqual({ key: 'aiTagStatus.ocr.failed', isError: true })
  })

  test('maps every known tag-refine code to its key and error flag', () => {
    expect(parseAiTagStatus('tags:refining')).toEqual({ key: 'aiTagStatus.tags.refining', isError: false })
    expect(parseAiTagStatus('tags:localUnavailable')).toEqual({ key: 'aiTagStatus.tags.localUnavailable', isError: true })
    expect(parseAiTagStatus('tags:noNew')).toEqual({ key: 'aiTagStatus.tags.noNew', isError: false })
    expect(parseAiTagStatus('tags:failed')).toEqual({ key: 'aiTagStatus.tags.failed', isError: true })
  })

  test('a suggestions code carries its count as a var and is never an error', () => {
    expect(parseAiTagStatus('ocr:suggestions:3')).toEqual({
      key: 'aiTagStatus.suggestions',
      vars: { count: '3' },
      isError: false,
    })
    expect(parseAiTagStatus('tags:suggestions:1')).toEqual({
      key: 'aiTagStatus.suggestion',
      vars: { count: '1' },
      isError: false,
    })
  })

  test('aiTagSuggestionsCode round-trips through parseAiTagStatus', () => {
    const code = aiTagSuggestionsCode('ocr', 5)
    expect(code).toBe('ocr:suggestions:5')
    expect(parseAiTagStatus(code)).toEqual({ key: 'aiTagStatus.suggestions', vars: { count: '5' }, isError: false })
  })
})

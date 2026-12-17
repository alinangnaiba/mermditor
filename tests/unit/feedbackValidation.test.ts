import { describe, expect, it } from 'vitest'
import { validateFeedback } from '../../server/utils/validator'

const folder = 'a'.repeat(64)
const validFeedback = {
  type: 'Bug Report',
  title: 'Preview broke',
  description: 'The preview stopped updating',
}

describe('validateFeedback attachment metadata', () => {
  it('accepts session-scoped attachment URLs', () => {
    const { valid, errors } = validateFeedback({
      ...validFeedback,
      attachments: [
        {
          filename: 'screenshot.png',
          url: `https://store.public.blob.vercel-storage.com/feedback/${folder}/screenshot.png`,
          contentType: 'image/png',
          size: 10 * 1024 * 1024,
        },
      ],
    })

    expect(valid).toBe(true)
    expect(errors).toEqual([])
  })

  it.each([
    'https://example.org/a.png',
    'http://store.public.blob.vercel-storage.com/a',
    'https://store.public.blob.vercel-storage.com/outside/upload.png',
  ])('rejects unrelated URLs %s', (url) => {
    expect(
      validateFeedback({
        ...validFeedback,
        attachments: [{ filename: 'test.png', contentType: 'image/png', size: 20, url }],
      }).valid
    ).toBe(false)
  })

  it('rejects more than 10 attachment URL records', () => {
    const { valid, errors } = validateFeedback({
      ...validFeedback,
      attachments: Array.from({ length: 11 }, (_, index) => ({
        filename: `screenshot-${index}.png`,
        url: `https://store.public.blob.vercel-storage.com/feedback/${folder}/screenshot-${index}.png`,
        contentType: 'image/png',
        size: 100,
      })),
    })

    expect(valid).toBe(false)
    expect(errors).toContain('Attachments must include 10 files or fewer')
  })

  it('rejects attachment metadata above 10 MB per file', () => {
    const { valid, errors } = validateFeedback({
      ...validFeedback,
      attachments: [
        {
          filename: 'large.png',
          url: `https://store.public.blob.vercel-storage.com/feedback/${folder}/large.png`,
          contentType: 'image/png',
          size: 10 * 1024 * 1024 + 1,
        },
      ],
    })

    expect(valid).toBe(false)
    expect(errors).toContain('Each attachment must be 10 MB or less')
  })
})

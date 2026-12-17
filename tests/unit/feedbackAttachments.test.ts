import { describe, expect, it, vi } from 'vitest'
import { head } from '@vercel/blob'
import { feedbackFolder, verifyAttachments } from '../../server/utils/feedbackAttachments'

vi.mock('@vercel/blob', () => ({ head: vi.fn() }))

describe('attachment ownership', () => {
  it('accepts only recent files matching the session, store and metadata', async () => {
    vi.stubGlobal('createError', (error: unknown) => error)
    const path = 'feedback/' + feedbackFolder('session') + '/image-123.png'
    const file = {
      filename: 'image.png',
      size: 100,
      contentType: 'image/png',
      url: 'https://store.public.blob.vercel-storage.com/' + path,
    }
    vi.mocked(head).mockResolvedValue({ ...file, uploadedAt: new Date() } as Awaited<
      ReturnType<typeof head>
    >)
    await expect(verifyAttachments([file], 'other')).rejects.toMatchObject({ statusCode: 400 })
    expect(head).not.toHaveBeenCalled()
    await expect(verifyAttachments([file], 'session')).resolves.toEqual([file])
    expect(head).toHaveBeenCalledWith(path)
    await expect(verifyAttachments([{ ...file, size: 2 }], 'session')).rejects.toMatchObject({
      statusCode: 400,
    })
    await expect(
      verifyAttachments([{ ...file, url: file.url.replace('store.', 'other.') }], 'session')
    ).rejects.toMatchObject({ statusCode: 400 })
    vi.unstubAllGlobals()
  })
})

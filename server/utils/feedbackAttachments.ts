import { createHash } from 'node:crypto'
import { head } from '@vercel/blob'

export interface FeedbackAttachment {
  filename: string
  url: string
  contentType: string
  size: number
}

export const MAX_FEEDBACK_ATTACHMENTS = 10
export const MAX_FEEDBACK_ATTACHMENT_BYTES = 10 * 1024 * 1024

export const ALLOWED_FEEDBACK_ATTACHMENT_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/markdown',
  'application/json',
  'text/csv',
])

export const sanitizeAttachmentFilename = (filename: string): string => {
  const safeName = filename
    .replace(/[\\/]/g, '-')
    .replace(/[^a-zA-Z0-9._ -]/g, '')
    .trim()
    .slice(0, 120)

  return safeName && !/^\.+$/.test(safeName) ? safeName : 'attachment'
}

export const feedbackFolder = (token?: string): string => {
  if (!token) throw createError({ statusCode: 403, statusMessage: 'Missing upload session' })
  return createHash('sha256').update(token).digest('hex')
}

export const attachmentPath = (value: string): string | null => {
  if (
    value.length > 512 ||
    !/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/feedback\/[a-f0-9]{64}\/(?:[a-zA-Z0-9._-]|%20){1,160}$/.test(
      value
    )
  )
    return null
  return decodeURIComponent(new URL(value).pathname.slice(1))
}

export const verifyAttachments = async (attachments: FeedbackAttachment[], token?: string) =>
  Promise.all(
    attachments.map(async ({ filename, url, size, contentType }) => {
      const path = attachmentPath(url)
      const invalid = () => createError({ statusCode: 400, statusMessage: 'Invalid attachment' })
      if (!path?.startsWith(`feedback/${feedbackFolder(token)}/`)) throw invalid()
      // Look up a pathname in our own store. Never fetch a user-supplied URL.
      const blob = await head(path).catch(() => null)
      if (
        !blob ||
        blob.url !== url ||
        blob.size !== size ||
        blob.contentType.split(';')[0] !== contentType ||
        Date.now() - blob.uploadedAt.getTime() > 30 * 60 * 1000
      )
        throw invalid()
      return { filename: sanitizeAttachmentFilename(filename), url: blob.url, size, contentType }
    })
  )

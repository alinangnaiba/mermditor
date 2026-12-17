import { parseRequestJson, readLimitedBody } from '../../utils/requestBody'
import { handleUpload } from '@vercel/blob/client'
import {
  ALLOWED_FEEDBACK_ATTACHMENT_TYPES,
  feedbackFolder,
  MAX_FEEDBACK_ATTACHMENT_BYTES,
} from '../../utils/feedbackAttachments'

type BlobUploadEvent = Parameters<typeof readBody>[0]

export default defineEventHandler(async (event: BlobUploadEvent) => {
  const body = parseRequestJson(await readLimitedBody(event, 8 * 1024))

  if (body?.type !== 'blob.generate-client-token') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid attachment request' })
  }
  try {
    return await handleUpload({
      body,
      request: event.node.req,
      onBeforeGenerateToken: async (pathname, _clientPayload, multipart) => {
        const folder = feedbackFolder(getCookie(event, 'csrf-token'))
        if (
          multipart ||
          !pathname.startsWith(`feedback/${folder}/`) ||
          !/^feedback\/[a-f0-9]{64}\/[a-zA-Z0-9._ -]{1,120}$/.test(pathname)
        ) {
          throw createError({
            statusCode: 400,
            statusMessage: 'Invalid attachment upload request',
          })
        }

        return {
          allowedContentTypes: [...ALLOWED_FEEDBACK_ATTACHMENT_TYPES],
          maximumSizeInBytes: MAX_FEEDBACK_ATTACHMENT_BYTES,
          addRandomSuffix: true,
          validUntil: Date.now() + 5 * 60 * 1000,
        }
      },
    })
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'statusCode' in error) {
      throw error
    }

    throw createError({
      statusCode: 400,
      statusMessage: 'Failed to prepare attachment upload',
    })
  }
})

import { feedbackFolder } from '../utils/feedbackAttachments'

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  return { ok: true, uploadFolder: feedbackFolder(event.context.csrfToken) }
})

import { isIP } from 'node:net'
import { createHash } from 'node:crypto'
import { consumeQuota } from '../utils/feedbackState'

export default defineEventHandler(async (event) => {
  const path = event.path.split('?')[0]!.toLowerCase()
  // Signed worker deliveries use signature validation and a separate body budget.
  if (path === '/api/jobs/process-feedback') return

  const api = path.startsWith('/api/')
  const page =
    event.method === 'GET' && /^\/(?:editor|guide|feedback|print-preview)?\/?$/.test(path)
  if (!api && !page) return

  const forwarded =
    process.env.VERCEL === '1' ? getHeader(event, 'x-vercel-forwarded-for')?.trim() : undefined
  const ip =
    forwarded && isIP(forwarded) ? forwarded : event.node.req.socket.remoteAddress || 'unknown'
  const bucket = page ? 'page' : path.startsWith('/api/feedback-attachments/') ? 'upload' : 'api'
  const limit = page ? 120 : bucket === 'upload' ? 25 : 10
  const key = bucket + ':' + createHash('sha256').update(ip).digest('hex')
  if (!(await consumeQuota(key, limit))) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too many requests. Please try again later.',
    })
  }
})

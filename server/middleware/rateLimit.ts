const rateLimitMap = new Map<string, { count: number; resetTime: number }>()

type RateLimitEvent = {
  path?: string
  method?: string
  node: {
    req: {
      headers: Record<string, string | string[] | undefined>
      socket: {
        remoteAddress?: string | null
      }
    }
  }
}

export default defineEventHandler((event: RateLimitEvent) => {
  // QStash worker routes are authenticated by signature and may legitimately
  // burst on retries; don't apply IP-based rate limiting to them.
  if (event.path?.startsWith('/api/jobs/')) {
    return
  }

  const xForwardedFor = event.node.req.headers['x-forwarded-for']
  const ip =
    typeof xForwardedFor === 'string'
      ? xForwardedFor.split(',')[0]?.trim() || 'unknown'
      : Array.isArray(xForwardedFor)
        ? xForwardedFor[0]?.trim() || 'unknown'
        : event.node.req.socket.remoteAddress || 'unknown'

  const now = Date.now()
  const isAttachmentUpload = event.path?.startsWith('/api/feedback-attachments/upload')
  // Reading public pages, including reloading an editor, must not consume the API quota.
  const isPage =
    event.method === 'GET' &&
    /^\/(?:editor|guide|feedback|print-preview)?\/?(?:\?|$)/.test(event.path ?? '')
  const limit = isPage ? 120 : isAttachmentUpload ? 25 : 10
  const window = 60000 // 1 minute
  const bucket = isPage ? 'page' : isAttachmentUpload ? 'feedback-attachments' : 'default'
  const key = `${bucket}:${ip}`

  const record = rateLimitMap.get(key)

  if (!record || now > record.resetTime) {
    rateLimitMap.set(key, { count: 1, resetTime: now + window })
  } else {
    record.count++
    if (record.count > limit) {
      throw createError({
        statusCode: 429,
        statusMessage: 'Too many requests. Please try again later.',
      })
    }
  }
})

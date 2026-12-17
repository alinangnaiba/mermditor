import { defineEventHandler, getCookie, setCookie } from 'h3'
import { randomBytes } from 'crypto'

/**
 * CSRF Protection Middleware
 *
 * Generates CSRF tokens for GET requests and validates them for state-changing requests.
 * While the application has no user authentication, this provides defense-in-depth protection.
 */
export default defineEventHandler((event) => {
  // Skip CSRF for non-API routes
  const path = event.path.split('?')[0]!.toLowerCase()
  if (!path.startsWith('/api/')) {
    return
  }

  // Skip CSRF for QStash worker routes. These are called server-to-server by
  // QStash (not a browser) and are authenticated via the QStash signature.
  if (path === '/api/jobs/process-feedback') {
    return
  }

  // Generate token for GET requests
  if (event.method === 'GET') {
    const existing = getCookie(event, 'csrf-token')
    const token =
      existing && /^[a-f0-9]{64}$/.test(existing) ? existing : randomBytes(32).toString('hex')
    event.context.csrfToken = token
    setCookie(event, 'csrf-token', token, {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 60 * 60 * 24, // 24 hours
    })
    return
  }

  // Validate token for state-changing requests
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(event.method || '')) {
    const cookieToken = getCookie(event, 'csrf-token')
    const headerToken = event.node.req.headers['x-csrf-token'] as string | undefined

    if (!cookieToken || !/^[a-f0-9]{64}$/.test(cookieToken) || cookieToken !== headerToken) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Invalid CSRF token. Please refresh the page and try again.',
      })
    }
  }
})

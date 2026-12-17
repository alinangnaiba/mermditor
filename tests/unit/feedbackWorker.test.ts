import { Readable } from 'node:stream'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { verify, send, publishJSON } = vi.hoisted(() => ({
  verify: vi.fn(),
  send: vi.fn(),
  publishJSON: vi.fn(),
}))

vi.mock('@upstash/qstash', () => ({
  Receiver: class {
    verify = verify
  },
  Client: class {
    publishJSON = publishJSON
  },
}))
vi.mock('resend', () => ({
  Resend: class {
    emails = { send }
  },
}))

function request(body: string) {
  const req = Object.assign(Readable.from([Buffer.from(body)]), { headers: {} })
  return { node: { req } } as Parameters<typeof readBody>[0]
}

beforeEach(() => {
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
  vi.stubGlobal('createError', (value: unknown) => value)
  vi.stubGlobal('setResponseStatus', vi.fn())
  vi.stubGlobal('getCookie', () => 'session')
  vi.stubGlobal('getHeader', () => 'signature')
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json({ number: 7, html_url: 'https://example.org/7' }))
  )
  for (const name of [
    'QSTASH_CURRENT_SIGNING_KEY',
    'QSTASH_NEXT_SIGNING_KEY',
    'QSTASH_TOKEN',
    'GITHUB_OWNER',
    'GITHUB_REPO',
    'RESEND_API_KEY',
    'FEEDBACK_EMAIL_FROM',
    'FEEDBACK_EMAIL_TO',
  ]) {
    vi.stubEnv(name, 'test')
  }
  vi.stubEnv('GITHUB_TOKEN', 'ghp_' + 'a'.repeat(40))
  vi.stubEnv('APP_ORIGIN', 'https://example.invalid/')
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')
  verify.mockResolvedValue(true)
  send.mockResolvedValue({ error: null })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('keeps failures out of queued data and publishes user details as literal text without contact information', async () => {
  const { default: submit } = await import('../../server/api/suggestions.post')
  const { default: processJob } = await import('../../server/api/jobs/process-feedback.post')
  const feedback = {
    type: 'Bug Report',
    title: 'Example',
    description: '@someone\n[example](https://example.invalid)',
    email: 'contact@example.org',
    attachmentUploadFailures: [{ filename: 'private.txt', error: 'confidential diagnostic' }],
  }
  await submit(request(JSON.stringify(feedback)))
  const { body, url } = publishJSON.mock.calls[0][0]
  const raw = JSON.stringify(body)
  expect(raw).not.toContain('private.txt')
  expect(raw).not.toContain('confidential')
  expect(url).toBe('https://example.invalid/api/jobs/process-feedback')
  await processJob(request(raw))
  expect(verify).toHaveBeenCalledWith({ signature: 'signature', url, body: raw })
  const issue = JSON.parse(vi.mocked(fetch).mock.calls[0]![1]!.body as string)
  expect(issue.body).toContain('\n\n    @someone\n    [example]')
  expect(issue.body).not.toContain(feedback.email)
  expect(send.mock.calls[0][0].replyTo).toBe(feedback.email)
  await processJob(request(raw))
  expect(fetch).toHaveBeenCalledOnce()
})

it('rejects invalid signatures and malformed signed jobs before side effects', async () => {
  const { default: processJob } = await import('../../server/api/jobs/process-feedback.post')
  verify.mockResolvedValueOnce(false)
  await expect(processJob(request('{}'))).rejects.toMatchObject({ statusCode: 401 })
  await expect(processJob(request('{}'))).rejects.toMatchObject({ statusCode: 400 })
  expect(fetch).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
})

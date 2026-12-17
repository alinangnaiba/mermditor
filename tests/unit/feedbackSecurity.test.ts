import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { consumeQuota, issueForFeedback } from '../../server/utils/feedbackState'
import { readLimitedBody } from '../../server/utils/requestBody'

const request = (chunks: string[], headers = {}) =>
  ({
    node: {
      req: Object.assign(Readable.from(chunks.map((item) => Buffer.from(item))), { headers }),
    },
  }) as Parameters<typeof readLimitedBody>[0]

describe('feedback safety controls', () => {
  beforeEach(() => {
    vi.stubGlobal('createError', (error: unknown) => error)
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('limits declared and streamed bytes without changing signed UTF-8 content', async () => {
    await expect(readLimitedBody(request(['é', 'a']), 3)).resolves.toBe('éa')
    await expect(readLimitedBody(request(['é', 'é']), 3)).rejects.toMatchObject({ statusCode: 413 })
    await expect(readLimitedBody(request([], { 'content-length': '4' }), 3)).rejects.toMatchObject({
      statusCode: 413,
    })
  })

  it('resets counters and separates upload and submission quotas', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    expect(await consumeQuota('api:1', 1)).toBe(true)
    expect(await consumeQuota('api:1', 1)).toBe(false)
    expect(await consumeQuota('upload:1', 1)).toBe(true)
    vi.advanceTimersByTime(60000)
    expect(await consumeQuota('api:1', 1)).toBe(true)
  })

  it('reuses an issue for concurrent deliveries and email retries', async () => {
    const create = vi.fn(async () => ({ htmlUrl: 'https://example.org/1', number: 1 }))
    await Promise.all([issueForFeedback('job', create), issueForFeedback('job', create)])
    expect((await issueForFeedback('job', create)).number).toBe(1)
    expect(create).toHaveBeenCalledOnce()
  })

  it('uses shared quotas and retrieves previously created issues across workers', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.invalid')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ result: 11 }))
      .mockResolvedValueOnce(Response.json({ result: null }))
      .mockResolvedValueOnce(
        Response.json({ result: JSON.stringify({ number: 42, htmlUrl: 'https://example.org/42' }) })
      )
    vi.stubGlobal('fetch', fetchMock)
    expect(await consumeQuota('api:1', 10)).toBe(false)
    const create = vi.fn()
    expect((await issueForFeedback('delivered', create)).number).toBe(42)
    expect(create).not.toHaveBeenCalled()
  })
})

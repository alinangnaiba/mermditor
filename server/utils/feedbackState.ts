import type { CreatedIssue } from './github'

// A single process can use local state. Serverless deployments should share Redis.
const remote = () => process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_REST_TOKEN

async function command(args: (string | number)[]) {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url?.startsWith('https://') || !token) throw new Error('Missing Redis configuration')
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
  })
  if (!response.ok) throw new Error('Feedback state unavailable')
  const data = await response.json()
  if (data.error || !('result' in data)) throw new Error('Feedback state unavailable')
  return data.result
}

const counters = new Map<string, number>()
let minute = 0
export async function consumeQuota(bucket: string, limit: number) {
  const now = Math.floor(Date.now() / 60000)
  if (!bucket.startsWith('page:') && remote()) {
    const count = await command([
      'EVAL',
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],65) end; return n",
      1,
      'mermditor:limit:' + now + ':' + bucket,
    ])
    return Number.isInteger(count) && count <= limit
  }
  if (minute !== now) {
    counters.clear()
    minute = now
  }
  if (counters.size >= 10000 && !counters.has(bucket)) return false
  const count = (counters.get(bucket) ?? 0) + 1
  counters.set(bucket, count)
  return count <= limit
}

const issues = new Map<string, Promise<CreatedIssue>>()

// Preserve the issue across retries when the subsequent email step fails.
export async function issueForFeedback(id: string, create: () => Promise<CreatedIssue>) {
  if (remote()) {
    const key = 'mermditor:issue:' + id
    if (!(await command(['SET', key, 'pending', 'EX', 90, 'NX']))) {
      const stored = await command(['GET', key])
      if (!stored || stored === 'pending')
        throw createError({ statusCode: 503, statusMessage: 'Feedback is processing' })
      return JSON.parse(stored) as CreatedIssue
    }
    const issue = await create()
    await command(['SET', key, JSON.stringify(issue), 'EX', 604800])
    return issue
  }

  const existing = issues.get(id)
  if (existing) return existing
  if (issues.size >= 1000) issues.delete(issues.keys().next().value!)
  const created = create().catch((error) => {
    issues.delete(id)
    throw error
  })
  issues.set(id, created)
  return created
}

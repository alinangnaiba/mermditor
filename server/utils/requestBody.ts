type RequestEvent = Parameters<typeof readBody>[0]

const tooLarge = () => createError({ statusCode: 413, statusMessage: 'Request too large' })

// Count bytes before parsing JSON, including requests without a Content-Length.
export async function readLimitedBody(event: RequestEvent, limit: number): Promise<string> {
  const req = event.node.req
  if (Number(req.headers['content-length']) > limit) throw tooLarge()

  // Nitro adapters may already have buffered the request.
  if ('rawBody' in req || 'body' in req || '__unenv__' in req) {
    const body = await readRawBody(event, false)
    if (body && body.length > limit) throw tooLarge()
    return body?.toString('utf8') ?? ''
  }

  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) {
      req.resume()
      throw tooLarge()
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export function parseRequestJson(raw: string) {
  try {
    return JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON' })
  }
}

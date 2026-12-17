import { createHash } from 'node:crypto'
import { baseCsp } from '../utils/contentSecurity'

// Only trust Nuxt-generated scripts in head and bodyAppend. Never hash rendered page content.
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('render:html', (html, { event }) => {
    const hashes = new Set<string>()
    for (const chunk of [...html.head, ...html.bodyAppend]) {
      for (const [, attributes, content] of chunk.matchAll(
        /<script\b([^>]*)>([\s\S]*?)<\/script>/gi
      )) {
        if (!content || /\bsrc=|application\/json/i.test(attributes!)) continue
        const hash = createHash('sha256').update(content.replace(/\r\n?/g, '\n')).digest('base64')
        hashes.add(`'sha256-${hash}'`)
      }
    }
    setResponseHeader(
      event,
      'Content-Security-Policy',
      baseCsp.replace('script-src ', 'script-src ' + [...hashes].join(' ') + ' ')
    )
  })
})

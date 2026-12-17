import DOMPurify from 'dompurify'

// Use a separate purifier so Markdown rules do not mutate Mermaid's DOMPurify instance.
const htmlPurifier = typeof window === 'undefined' ? null : DOMPurify(window)
htmlPurifier?.addHook('uponSanitizeAttribute', (node, attr) => {
  if (attr.attrName === 'src') {
    const value = attr.attrValue.trim()
    // Only bundled static images and embedded raster data can load automatically.
    attr.keepAttr =
      node.nodeName === 'IMG' &&
      (/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(value) ||
        (/^\/(?:favicon\.ico|[a-zA-Z0-9_/-]+\.(?:png|jpe?g|webp|gif))$/i.test(value) &&
          !value.startsWith('//')))
  }
  if (attr.attrName === 'style') {
    // KaTeX needs measured layout properties, never arbitrary author CSS.
    if (!(node instanceof Element) || !node.closest('.katex')) {
      attr.keepAttr = false
      return
    }
    attr.attrValue = attr.attrValue
      .split(';')
      .filter((rule) =>
        /^\s*(?:(?:height|width|min-width|top|left|vertical-align|margin-(?:left|right|top)|padding-left|border-(?:bottom|right)-width|font-size):\s*-?[0-9.]+(?:em|ex|px|%)?|color:\s*(?:#[a-f0-9]{3,8}|[a-z]+))\s*$/i.test(
          rule
        )
      )
      .join(';')
    attr.keepAttr = !!attr.attrValue
  }
})

const sanitizeOnClient = <T extends string>(
  content: string,
  sanitizer: (nextContent: string) => T
): T => {
  // Avoid emitting unsanitized HTML during SSR. Client-side hydration will render
  // the sanitized markup once a DOM is available.
  if (typeof window === 'undefined') {
    return '' as T
  }

  return sanitizer(content)
}

export const sanitizeHtml = (html: string): string => {
  return sanitizeOnClient(html, (nextHtml) =>
    htmlPurifier!.sanitize(nextHtml, {
      // prettier-ignore
      ALLOWED_TAGS: [
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'p', 'br', 'strong', 'em', 'u', 's',
        'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
        'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
        'div', 'span', 'svg', 'path', 'g', 'rect', 'circle',
        'line', 'polyline', 'polygon', 'text', 'tspan',
        'defs', 'marker', 'use', 'symbol', 'clipPath',
        'linearGradient', 'radialGradient', 'stop', 'pattern',
        'foreignObject', 'switch', 'desc', 'title', 'metadata',
        'sub', 'sup', 'mark', 'del', 'ins', 'small', 'kbd',
        'dl', 'dt', 'dd', 'hr', 'input', 'label',
        'button', 'details', 'summary', 'figure', 'figcaption',
        // MathML elements for KaTeX rendering
        'math', 'semantics', 'mrow', 'mi', 'mo', 'mn', 'ms', 'mtext',
        'mspace', 'msqrt', 'mroot', 'mfrac', 'msub', 'msup', 'msubsup',
        'munder', 'mover', 'munderover', 'mtable', 'mtr', 'mtd',
        'menclose', 'mphantom', 'mpadded', 'mglyph', 'annotation',
        'annotation-xml',
      ],
      // prettier-ignore
      ALLOWED_ATTR: [
        'href', 'src', 'alt', 'title', 'class', 'id', 'name',
        'width', 'height', 'style', 'viewBox', 'd', 'fill',
        'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
        'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity',
        'fill-opacity', 'opacity', 'transform', 'transform-origin',
        'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2',
        'points', 'dx', 'dy', 'text-anchor', 'dominant-baseline',
        'font-size', 'font-family', 'font-weight', 'font-style',
        'marker-start', 'marker-mid', 'marker-end', 'markerWidth', 'markerHeight',
        'refX', 'refY', 'orient', 'preserveAspectRatio', 'xmlns',
        'xlink:href', 'clip-path', 'mask', 'filter',
        'data-processed', 'data-content', 'type', 'checked', 'disabled',
        'target', 'rel', 'colspan', 'rowspan', 'open', 'aria-label', 'role',
        // MathML and KaTeX attributes
        'aria-hidden', 'encoding', 'mathvariant', 'stretchy', 'fence',
        'separator', 'accent', 'accentunder', 'lspace', 'rspace',
        'linethickness', 'scriptlevel', 'displaystyle', 'largeop',
        'movablelimits', 'symmetric', 'maxsize', 'minsize', 'voffset',
        'xmlns:xlink',
      ],
      ALLOW_DATA_ATTR: true,
    })
  )
}

export const sanitizeSvg = (svg: string): string => {
  return sanitizeOnClient(svg, (nextSvg) =>
    DOMPurify.sanitize(nextSvg, {
      USE_PROFILES: { html: true, svg: true, svgFilters: true },
      ADD_TAGS: ['foreignObject'],
      ADD_ATTR: ['target'],
      HTML_INTEGRATION_POINTS: { foreignobject: true },
    })
  )
}

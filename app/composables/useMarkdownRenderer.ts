import { renderMarkdown } from '../utils/markdownItRenderer'
import {
  createMermaidPreviewHtml,
  processMermaidInMarkdown,
  renderMermaidDiagrams,
  renderMermaidExample,
  clearMermaidCache,
  initMermaid,
} from '../utils/markdownItMermaid'
import { processLatex, renderLatexExample } from '../utils/markdownItKatex'
import { highlightSyntax } from '../utils/syntaxHighlighter'
import { sanitizeHtml } from '../utils/sanitizer'
import { logError } from '../../utils/logging'

export const MAX_PREVIEW_CHARS = 500_000

export const useMarkdownRenderer = () => {
  const renderMarkdownFragment = async (content: string): Promise<string> => {
    if (!content) return ''

    try {
      let html = await renderMarkdown(content)
      html = await processLatex(html)
      return sanitizeHtml(html)
    } catch (error) {
      logError('markdown.renderFragment', error, {
        contentPreview: content.slice(0, 160),
      })
      return '<p class="render-error">Error rendering markdown</p>'
    }
  }

  const renderMarkdownContent = async (content: string): Promise<string> => {
    if (!content) return ''

    try {
      if (content.length > MAX_PREVIEW_CHARS)
        return '<p>Document exceeds the 500,000 character preview limit.</p>'
      // Step 1: Render basic markdown with plugins
      let html = await renderMarkdown(content)

      // Step 2: Process Mermaid diagrams
      html = processMermaidInMarkdown(html)

      // Step 3: Process LaTeX math expressions
      html = await processLatex(html)

      // Step 4: Sanitize final HTML
      return sanitizeHtml(html)
    } catch (error) {
      logError('markdown.render', error, {
        contentPreview: content.slice(0, 160),
      })
      return '<p class="render-error">Error rendering markdown</p>'
    }
  }

  // Standalone renderers for tool guide examples
  const renderMarkdownExample = async (content: string): Promise<string> => {
    if (!content) return ''

    try {
      const html = await renderMarkdown(content)
      return sanitizeHtml(html)
    } catch (error) {
      logError('markdown.renderExample', error, {
        contentPreview: content.slice(0, 160),
      })
      return '<p class="render-error">Error rendering example</p>'
    }
  }

  return {
    renderMarkdown: renderMarkdownContent,
    renderMarkdownFragment,
    createMermaidPreviewHtml,
    renderMermaidDiagrams,
    initMermaid,
    clearMermaidCache,
    highlightSyntax,
    renderMarkdownExample,
    renderLatexExample,
    renderMermaidExample,
  }
}

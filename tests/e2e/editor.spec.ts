import { expect, test } from '@playwright/test'

test.describe('merMDitor smoke coverage', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.clear()
      sessionStorage.clear()
    })
  })

  test('allows Nuxt startup without permitting arbitrary inline scripts', async ({ page }) => {
    const response = await page.goto('/editor')
    const policy = response?.headers()['content-security-policy'] ?? ''
    const scripts = policy.split(';').find((rule) => rule.trim().startsWith('script-src '))
    expect(scripts).toContain("'self'")
    expect(scripts).not.toContain("'unsafe-inline'")
    expect(policy).toContain("script-src-attr 'none'")
    await expect(page.locator('.cm-content')).toBeVisible()
  })

  test('checks feedback authorization and rejects invalid requests before queueing', async ({
    request,
  }) => {
    expect((await request.post('/api/jobs/process-feedback', { data: {} })).status()).toBe(401)
    expect((await request.post('/api/suggestions', { data: {} })).status()).toBe(403)
    const response = await request.get('/api/csrf')
    expect((await response.json()).uploadFolder).toMatch(/^[a-f0-9]{64}$/)
    const cookie = response.headers()['set-cookie']!.split(';')[0]!
    const headers = { cookie, 'x-csrf-token': cookie.split('=')[1]! }
    expect((await request.post('/api/suggestions', { headers, data: {} })).status()).toBe(400)
    expect(
      (
        await request.post('/api/suggestions', {
          headers,
          data: { description: 'a'.repeat(65536) },
        })
      ).status()
    ).toBe(413)
  })

  test('marketing routes render key content', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /write markdown/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /open editor/i }).first()).toBeVisible()

    await page.goto('/guide')
    await expect(page.getByRole('heading', { name: /markdown reference/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /flowcharts/i })).toBeVisible()

    await page.goto('/feedback')
    await expect(page.getByRole('heading', { name: /help improve mermditor/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /send feedback/i })).toBeVisible()
  })

  test('editor updates preview and toggles theme', async ({ page }) => {
    await page.goto('/editor')
    await expect(page.locator('.workspace-pane-title')).toBeVisible()

    await page.locator('.cm-content').click()
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A')
    await page.keyboard.type('# Smoke Heading\n\nPreview body text')

    await expect(page.locator('.editor-preview-inner')).toContainText('Smoke Heading')
    await expect(page.locator('.editor-preview-inner')).toContainText('Preview body')

    const themeToggle = page.getByRole('button', {
      name: /switch to light mode|switch to dark mode/i,
    })
    await themeToggle.click()
    await expect(page.locator('html')).toHaveAttribute('data-editor-theme', /light|dark/)
  })

  test('display math lines are not parsed as markdown', async ({ page }) => {
    await page.goto('/editor')
    await expect(page.locator('.workspace-pane-title')).toBeVisible()

    await page.locator('.cm-content').click()
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A')
    await page.keyboard.insertText('Some text\n\n$$\n2\n=\n1\n$$\n\nSome more text')

    const preview = page.locator('.editor-preview-inner')
    await expect(preview.locator('.katex')).toHaveCount(1)
    await expect(preview.locator('h1, h2, h3, h4, h5, h6')).toHaveCount(0)
    await expect(preview.locator('p', { hasText: 'Some more text' })).toBeVisible()
  })

  test('workspace actions and emoji insertion work', async ({ page }) => {
    await page.goto('/editor')

    await page.getByTitle('New Folder').click()
    await page.locator('.workspace-inline-input').fill('Project Notes')
    await page.locator('.workspace-inline-input').press('Enter')
    await expect(page.getByRole('button', { name: /project notes/i })).toBeVisible()

    await page.getByTitle('New File').click()
    await page.locator('.workspace-inline-input').fill('todo')
    await page.locator('.workspace-inline-input').press('Enter')
    await expect(page.locator('.workspace-tree-row', { hasText: 'todo.md' }).first()).toBeVisible()

    await page.getByTitle('Insert Emoji').click()
    await page.getByPlaceholder('Search emojis...').fill('rocket')
    await page.getByRole('button', { name: 'rocket' }).first().click()
    await expect(page.locator('.cm-content')).toContainText(':rocket:')
  })

  test('inline rename cancels when clicking another file in the explorer', async ({ page }) => {
    await page.goto('/editor')

    await page.getByTitle('New File').click()
    await page.locator('.workspace-inline-input').fill('alpha')
    await page.locator('.workspace-inline-input').press('Enter')

    await page.getByTitle('New File').click()
    await page.locator('.workspace-inline-input').fill('beta')
    await page.locator('.workspace-inline-input').press('Enter')

    const alphaRow = page.locator('.workspace-tree-row', { hasText: 'alpha.md' }).first()
    const betaRow = page.locator('.workspace-tree-row', { hasText: 'beta.md' }).first()

    await alphaRow.dblclick()
    await expect(page.locator('.workspace-inline-input')).toHaveValue('alpha.md')

    await betaRow.click()

    await expect(page.locator('.workspace-inline-input')).toHaveCount(0)
    await expect(betaRow).toHaveClass(/active/)

    await alphaRow.dblclick()
    await expect(page.locator('.workspace-inline-input')).toHaveValue('alpha.md')

    await page.getByPlaceholder('Search files and headings').click()

    await expect(page.locator('.workspace-inline-input')).toHaveCount(0)
  })

  test('direct print preview cannot reopen a legacy stored document', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('mermditor-print-content', 'private'))
    await page.goto('/print-preview')
    await expect(page).toHaveURL(/\/editor$/)
    expect(await page.evaluate(() => localStorage.getItem('mermditor-print-content'))).toBeNull()
  })

  test('export transfers the document once and renders math without persistent storage', async ({
    page,
  }) => {
    await page.goto('/editor')
    await page.locator('.cm-content').click()
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.insertText('# Printable Title\n\nPDF body\n\n$x = \\frac{3}{2}$')
    await page.getByTitle('Export', { exact: true }).click()
    const popup = page.waitForEvent('popup')
    await page.getByText('Export to PDF', { exact: true }).click()
    const preview = await popup
    await expect(preview.locator('#print-content')).toContainText('Printable Title')
    await expect(preview.locator('#print-content')).toContainText('PDF body')
    expect(await page.evaluate(() => localStorage.getItem('mermditor-print-content'))).toBeNull()
    const pagedMath = preview.locator('.preview-container .katex').first()
    await expect(pagedMath).toBeAttached()

    // Without katex.min.css the accessibility MathML copy renders alongside the HTML copy
    // and fraction stacks collapse inline.
    await expect(pagedMath.locator('.katex-mathml')).toHaveCSS('position', 'absolute')
    await expect(pagedMath.locator('.katex-html .vlist-t').first()).toHaveCSS(
      'display',
      'inline-table'
    )
  })
})

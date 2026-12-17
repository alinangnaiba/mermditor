import { test, expect, type Page } from '@playwright/test'

const editor = (page: Page) => page.locator('.cm-content')
async function start(page: Page) {
  await page.goto('/editor')
  await expect(editor(page)).toBeVisible()
  await editor(page).click()
}
async function enableAutosave(page: Page) {
  await page.getByRole('button', { name: /autosave off/i }).click()
  await page.getByRole('button', { name: 'Enable autosave', exact: true }).click()
}

test('Ctrl+S downloads a draft without enabling storage and Save As asks for a filename', async ({
  page,
}) => {
  await start(page)
  await page.keyboard.insertText('Local draft')
  const download = page.waitForEvent('download', { timeout: 3000 })
  await page.keyboard.press('Control+s')
  expect((await download).suggestedFilename()).toBe('untitled.md')
  expect(await page.evaluate(() => localStorage.getItem('mermditor-workspace'))).toBeNull()
  await page.keyboard.press('Control+Shift+s')
  await expect(page.getByPlaceholder('Enter filename')).toHaveValue('untitled')
  await page.keyboard.press('Escape')
  await expect(editor(page)).toBeFocused()
})

test('autosave flushes the latest edit before reload and navigation', async ({ page }) => {
  await start(page)
  await enableAutosave(page)
  await editor(page).click()
  await page.keyboard.insertText('First')
  await expect(page.getByText('Saving…', { exact: true })).toBeVisible()
  await page.reload()
  await expect(editor(page)).toHaveText('First')
  await editor(page).focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText(' draft')
  await page.getByRole('link', { name: 'Guide', exact: true }).click()
  await page.waitForURL('**/guide')
  await page.goBack()
  await expect(editor(page)).toHaveText('First draft')
})

test('unsaved work is protected on route changes and Escape cancels', async ({ page }) => {
  await start(page)
  await page.keyboard.insertText('draft')
  await page.getByRole('link', { name: 'Guide', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Leave')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(editor(page)).toHaveText('draft')
})

test('Undo and Redo stay in their own document after switching files', async ({ page }) => {
  await start(page)
  await page.keyboard.insertText('Alpha')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.getByTitle('New File', { exact: true }).click()
  await page.locator('.workspace-inline-input').fill('second')
  await page.locator('.workspace-inline-input').press('Enter')
  await editor(page).focus()
  await page.keyboard.insertText('Beta')
  await page.locator('.workspace-tab').first().click()
  await expect(page.locator('.editor-status')).toContainText('Col 2')
  await editor(page).focus()
  await page.keyboard.press('Control+z')
  await expect(editor(page)).toHaveText('')
  await page.keyboard.press('Control+y')
  await expect(editor(page)).toHaveText('Alpha')
  await page.locator('.workspace-tab').last().click()
  await expect(editor(page)).toHaveText('Beta')
})

test('search shortcuts leave content alone and links keep the selection as label', async ({
  page,
}) => {
  await start(page)
  await page.keyboard.insertText('Project notes')
  await page.locator('.workspace-search-input').fill('test')
  await page.keyboard.press('Control+b')
  await expect(editor(page)).toHaveText('Project notes')
  await editor(page).focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+k')
  await page.keyboard.insertText('https://example.org')
  await expect(editor(page)).toHaveText('[Project notes](https://example.org)')
})

test('preview checkboxes update the right source line and render formatting once', async ({
  page,
}) => {
  await start(page)
  const source =
    '```txt\n- [ ] fake\n```\n\n- [ ] Review **draft** today\n- [ ] Review **draft** today'
  await page.keyboard.insertText(source)
  const tasks = page.locator('.editor-preview-inner .md-task-list-item')
  await expect(tasks.first()).toHaveText('Review draft today')
  await tasks.last().getByRole('checkbox').click()
  await expect(editor(page)).toContainText('[x] Review')
  await expect(tasks.first().getByRole('checkbox')).not.toBeChecked()
  await expect(tasks.last().getByRole('checkbox')).toBeChecked()
  await editor(page).focus()
  await page.keyboard.press('Control+z')
  await expect(tasks.last().getByRole('checkbox')).not.toBeChecked()
})

test('phone and tablet have a usable workspace drawer and pinned view controls', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  for (const width of [390, 639, 640, 768]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(page.locator('.workspace-pane')).not.toBeVisible()
    await expect(page.getByRole('button', { name: 'Preview', exact: true })).toBeInViewport()
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
    await expect(editor(page)).toBeHidden()
    await page.getByRole('button', { name: 'Write', exact: true }).click()
    await expect(editor(page)).toBeVisible()
    await page.getByRole('button', { name: 'Show files' }).click()
    await expect(page.getByTitle('New File', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.workspace-pane')).not.toBeVisible()
  }
  expect(errors).toEqual([])
})

test('example opens separately with diagram and math and the sidebar collapses', async ({
  page,
}) => {
  await start(page)
  await page.getByRole('button', { name: 'Try an example' }).click()
  await expect(page.locator('.workspace-tab')).toHaveCount(2)
  await expect(page.locator('.editor-preview-inner .katex')).toHaveCount(2)
  await expect(page.locator('.editor-preview-inner svg .node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Toggle workspace' }).click()
  await expect(page.getByRole('button', { name: 'Show workspace' })).toBeInViewport()
  await expect(page.locator('.workspace-pane')).toBeHidden()
  await page.locator('.workspace-tab').first().click()
  await expect(editor(page)).toHaveText('')
})

test('palette opens focus mode and restores the layout on Escape', async ({ page }) => {
  await start(page)
  await page.keyboard.press('Control+Shift+k')
  const search = page.getByPlaceholder('Search commands')
  await search.fill('focus')
  await search.press('Enter')
  await expect(page.locator('.workspace-pane')).toBeHidden()
  await expect(page.getByTestId('preview-pane')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('.workspace-pane')).toBeVisible()
  await expect(page.getByTestId('preview-pane')).toBeVisible()
  await editor(page).focus()
  await page.keyboard.press('Control+Shift+p')
  await expect(page.getByTestId('preview-pane')).toBeHidden()
  await page.keyboard.press('Control+Shift+e')
  await expect(page.getByTestId('preview-pane')).toBeVisible()
  await expect(editor(page)).toBeHidden()
})

test('failed autosave stays visible after downloading a backup', async ({ page }) => {
  await start(page)
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'mermditor-workspace') throw new DOMException('Full', 'QuotaExceededError')
      return write.call(this, key, value)
    }
  })
  await page.keyboard.insertText('Keep this')
  await enableAutosave(page)
  const alert = page.getByRole('alert').filter({ hasText: 'save in this browser' })
  await expect(alert).toBeVisible()
  const download = page.waitForEvent('download')
  await alert.getByRole('button', { name: 'Download Markdown' }).click()
  expect((await download).suggestedFilename()).toBe('untitled.md')
  await expect(alert).toBeVisible()
})

test('drawer has a keyboard-accessible close control and returns focus', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/editor')
  await expect(editor(page)).toBeVisible()
  const files = page.getByRole('button', { name: 'Show files' })
  await files.click()
  await page.getByRole('button', { name: 'Close files' }).click({ timeout: 2000 })
  await expect(files).toBeFocused()
})

test.describe('touch input', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('mobile welcome actions open the example and render the preview', async ({ page }) => {
    await page.goto('/editor')
    await expect(editor(page)).toBeVisible()
    await page.getByRole('button', { name: 'Try an example' }).tap()
    await expect(editor(page)).toContainText('Project notes')
    await page.getByRole('button', { name: 'Preview', exact: true }).tap()
    await expect(page.locator('.editor-preview-inner svg .node').first()).toBeVisible()
  })
})

test('only the tab row takes space above the panes when toggling the workspace', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1878, height: 950 })
  await start(page)
  const checkLayout = async () => {
    await expect(page.locator('.workspace-tab.active')).toBeVisible()
    const shell = await page.locator('.editor-content-shell').boundingBox()
    for (const id of ['editor-pane', 'preview-pane']) {
      const pane = await page.getByTestId(id).boundingBox()
      expect.soft(pane!.y - shell!.y, id).toBeLessThanOrEqual(40)
      expect.soft(pane!.y + pane!.height, id).toBeCloseTo(shell!.y + shell!.height, 0)
    }
  }
  await checkLayout()
  await page.getByRole('button', { name: 'Collapse workspace' }).click()
  await checkLayout()
  await page.locator('#workspace-reopen').click()
  await checkLayout()
})

test('workspace collapses from the pane, reopens on the same tab and remembers visibility', async ({
  page,
}) => {
  await start(page)
  const pane = page.locator('.workspace-pane')
  const editorPane = page.getByTestId('editor-pane')
  const originalWidth = await editorPane.evaluate((el) => el.clientWidth)
  await pane.getByRole('button', { name: 'Outline' }).click()
  const collapse = pane.getByRole('button', { name: 'Collapse workspace' })
  const origin = await collapse.evaluate((button) => {
    const rect = button.getBoundingClientRect()
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  })
  await collapse.click()
  await expect(pane).toBeHidden()
  expect(await editorPane.evaluate((el) => el.clientWidth)).toBeGreaterThan(originalWidth)
  const reopen = page.getByRole('button', { name: 'Show workspace' })
  await expect(reopen).toBeFocused()
  await expect(reopen).toHaveText('Show workspace')
  // A second click in the same spot should reverse the collapse.
  expect(
    await reopen.evaluate(
      (button, point) => button.contains(document.elementFromPoint(point.x, point.y)),
      origin
    )
  ).toBe(true)
  await reopen.press('Enter')
  await expect(collapse).toBeFocused()
  await expect(pane.locator('.outline-scroll')).toBeVisible()
  await pane.getByRole('button', { name: 'Collapse workspace' }).click()
  await page.reload()
  await expect(editor(page)).toBeVisible()
  await expect(reopen).toBeVisible()
  await reopen.click()
  await expect(pane).toBeVisible()
})

test('workspace expands by keyboard or dragging and keeps its width after reloading', async ({
  page,
}) => {
  await start(page)
  const divider = page.getByRole('separator', { name: 'Resize workspace' })
  await expect(divider).toBeVisible()
  const width = () => page.locator('.workspace-pane').evaluate((el) => el.clientWidth)
  const initial = await width()
  await divider.press('ArrowRight')
  const wider = await width()
  expect(wider).toBeGreaterThan(initial)
  const bounds = await divider.boundingBox()
  if (!bounds) throw new Error('Workspace divider is missing')
  const x = bounds.x + bounds.width / 2
  await page.mouse.move(x, bounds.y + 50)
  await page.mouse.down()
  await page.mouse.move(x + 60, bounds.y + 50)
  await page.mouse.up()
  expect(await width()).toBe(wider + 60)
  await page.reload()
  await expect(divider).toBeVisible()
  expect(await width()).toBe(wider + 60)
  await divider.press('ArrowLeft')
  expect(await width()).toBe(initial + 60)
})

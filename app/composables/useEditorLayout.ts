import { nextTick, ref } from 'vue'
import { logError } from '../../utils/logging'

const EDITOR_WIDTH_STORAGE_KEY = 'mermditor-editor-width'
const PREVIEW_WIDTH_STORAGE_KEY = 'mermditor-preview-width'
const WORKSPACE_HIDDEN_STORAGE_KEY = 'mermditor-workspace-hidden'
const WORKSPACE_WIDTH_STORAGE_KEY = 'mermditor-workspace-width'

const MOBILE_BREAKPOINT = 960
const DEFAULT_WORKSPACE_WIDTH = 258
const WORKSPACE_WIDTH_MIN = 160
const WORKSPACE_WIDTH_MAX = 480
const PANE_WIDTH_MIN_PERCENT = 20
const PANE_WIDTH_MAX_PERCENT = 80

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max)

const parseFiniteNumber = (value: string | null): number | null => {
  if (!value) return null

  const parsedValue = Number.parseFloat(value)
  return Number.isFinite(parsedValue) ? parsedValue : null
}

const normalizeStoredPaneWidths = (
  editorWidth: string | null,
  previewWidth: string | null
): { editor: number; preview: number } | null => {
  const storedEditor = parseFiniteNumber(editorWidth)
  const storedPreview = parseFiniteNumber(previewWidth)

  if (storedEditor !== null) {
    const editor = clamp(storedEditor, PANE_WIDTH_MIN_PERCENT, PANE_WIDTH_MAX_PERCENT)
    return { editor, preview: 100 - editor }
  }

  if (storedPreview !== null) {
    const preview = clamp(storedPreview, PANE_WIDTH_MIN_PERCENT, PANE_WIDTH_MAX_PERCENT)
    return { editor: 100 - preview, preview }
  }

  return null
}

export const useEditorLayout = () => {
  const isMobile = ref(false)
  const showEditor = ref(true)
  const showPreview = ref(true)
  const customEditorWidth = ref<number | null>(null)
  const customPreviewWidth = ref<number | null>(null)
  const sidebarHidden = ref(false)
  const customWorkspaceWidth = ref(DEFAULT_WORKSPACE_WIDTH)
  let cleanupPaneResize: (() => void) | null = null
  let cleanupWorkspaceResize: (() => void) | null = null

  const checkMobile = (): void => {
    if (!import.meta.client) return

    const compact = window.innerWidth < MOBILE_BREAKPOINT
    if (compact === isMobile.value) return
    isMobile.value = compact
    setMode(compact ? 'write' : 'split')
  }

  const applyPaneWidths = (): void => {
    if (!import.meta.client) return

    const editorPane = document.querySelector('.editor-pane') as HTMLElement | null
    const previewPane = document.querySelector('.preview-pane') as HTMLElement | null

    if (
      showEditor.value &&
      showPreview.value &&
      customEditorWidth.value !== null &&
      customPreviewWidth.value !== null
    ) {
      if (editorPane) {
        editorPane.style.width = `${customEditorWidth.value}%`
      }
      if (previewPane) {
        previewPane.style.width = `${customPreviewWidth.value}%`
      }
      return
    }

    if (editorPane) {
      editorPane.style.width = ''
    }
    if (previewPane) {
      previewPane.style.width = ''
    }
  }

  const savePaneWidths = (): void => {
    try {
      if (customEditorWidth.value !== null && customPreviewWidth.value !== null) {
        localStorage.setItem(EDITOR_WIDTH_STORAGE_KEY, customEditorWidth.value.toString())
        localStorage.setItem(PREVIEW_WIDTH_STORAGE_KEY, customPreviewWidth.value.toString())
      }
    } catch (error) {
      logError('layout.savePaneWidths', error)
    }
  }

  const loadPaneWidths = (): void => {
    try {
      const savedEditorWidth = localStorage.getItem(EDITOR_WIDTH_STORAGE_KEY)
      const savedPreviewWidth = localStorage.getItem(PREVIEW_WIDTH_STORAGE_KEY)
      const storedPaneWidths = normalizeStoredPaneWidths(savedEditorWidth, savedPreviewWidth)

      if (storedPaneWidths) {
        customEditorWidth.value = storedPaneWidths.editor
        customPreviewWidth.value = storedPaneWidths.preview
      }
    } catch (error) {
      logError('layout.loadPaneWidths', error)
    }
  }

  const toggleDesktopSidebar = (): void => {
    sidebarHidden.value = !sidebarHidden.value
    try {
      localStorage.setItem(WORKSPACE_HIDDEN_STORAGE_KEY, String(sidebarHidden.value))
    } catch (error) {
      logError('layout.toggleDesktopSidebar', error)
    }
  }

  const loadWorkspaceLayout = (): void => {
    try {
      sidebarHidden.value = localStorage.getItem(WORKSPACE_HIDDEN_STORAGE_KEY) === 'true'
      const savedWorkspaceWidth = localStorage.getItem(WORKSPACE_WIDTH_STORAGE_KEY)
      const storedWidth = parseFiniteNumber(savedWorkspaceWidth)

      if (storedWidth !== null) {
        customWorkspaceWidth.value = clamp(storedWidth, WORKSPACE_WIDTH_MIN, WORKSPACE_WIDTH_MAX)
      }
    } catch (error) {
      logError('layout.loadWorkspaceLayout', error)
    }
  }

  const setMode = (mode: 'write' | 'split' | 'preview'): void => {
    showEditor.value = mode !== 'preview'
    showPreview.value = mode === 'preview' || (mode === 'split' && !isMobile.value)
    nextTick(applyPaneWidths)
  }

  const togglePreview = () =>
    setMode(showPreview.value ? 'write' : isMobile.value ? 'preview' : 'split')
  const toggleEditor = () =>
    setMode(showEditor.value ? 'preview' : isMobile.value ? 'write' : 'split')

  const startResize = (event: MouseEvent): void => {
    event.preventDefault()
    cleanupPaneResize?.()

    const startX = event.clientX
    const editorPane = document.querySelector('.editor-pane') as HTMLElement | null
    const previewPane = document.querySelector('.preview-pane') as HTMLElement | null

    if (!editorPane || !previewPane || !editorPane.parentElement) return

    const startEditorWidth = editorPane.offsetWidth
    const containerWidth = editorPane.parentElement.offsetWidth

    const handleMouseMove = (nextEvent: MouseEvent): void => {
      const deltaX = nextEvent.clientX - startX
      const newEditorWidth = startEditorWidth + deltaX
      const newEditorPercent = (newEditorWidth / containerWidth) * 100

      if (
        newEditorPercent >= PANE_WIDTH_MIN_PERCENT &&
        newEditorPercent <= PANE_WIDTH_MAX_PERCENT
      ) {
        editorPane.style.width = `${newEditorPercent}%`
        previewPane.style.width = `${100 - newEditorPercent}%`
      }
    }

    const handleMouseUp = (): void => {
      cleanupPaneResize?.()
      const editorPercent = (editorPane.offsetWidth / containerWidth) * 100
      customEditorWidth.value = clamp(editorPercent, PANE_WIDTH_MIN_PERCENT, PANE_WIDTH_MAX_PERCENT)
      customPreviewWidth.value = 100 - customEditorWidth.value
      savePaneWidths()
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
    cleanupPaneResize = () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
      cleanupPaneResize = null
    }
  }

  const saveWorkspaceWidth = (): void => {
    try {
      localStorage.setItem(WORKSPACE_WIDTH_STORAGE_KEY, String(customWorkspaceWidth.value))
    } catch (error) {
      logError('layout.saveWorkspaceWidth', error)
    }
  }

  const resizeWorkspace = (width: number): void => {
    customWorkspaceWidth.value = clamp(width, WORKSPACE_WIDTH_MIN, WORKSPACE_WIDTH_MAX)
    saveWorkspaceWidth()
  }

  const startWorkspaceResize = (event: PointerEvent): void => {
    if (!event.isPrimary || event.button !== 0) return
    cleanupWorkspaceResize?.()
    const handle = event.currentTarget as HTMLElement
    const startWidth = customWorkspaceWidth.value
    handle.setPointerCapture(event.pointerId)

    const move = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId) return
      customWorkspaceWidth.value = clamp(
        startWidth + next.clientX - event.clientX,
        WORKSPACE_WIDTH_MIN,
        WORKSPACE_WIDTH_MAX
      )
    }
    const finish = () => {
      cleanupWorkspaceResize?.()
      saveWorkspaceWidth()
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('lostpointercapture', finish)
    cleanupWorkspaceResize = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('lostpointercapture', finish)
      cleanupWorkspaceResize = null
    }
  }

  const clearStoredLayout = (): void => {
    try {
      localStorage.removeItem(EDITOR_WIDTH_STORAGE_KEY)
      localStorage.removeItem(PREVIEW_WIDTH_STORAGE_KEY)
      localStorage.removeItem(WORKSPACE_WIDTH_STORAGE_KEY)
      localStorage.removeItem(WORKSPACE_HIDDEN_STORAGE_KEY)
    } catch {
      /* ignore storage errors */
    }
  }

  const resetLayoutState = (): void => {
    showEditor.value = true
    showPreview.value = !isMobile.value
    customEditorWidth.value = null
    customPreviewWidth.value = null
    sidebarHidden.value = false
    customWorkspaceWidth.value = DEFAULT_WORKSPACE_WIDTH
    nextTick(() => applyPaneWidths())
  }

  const cleanup = (): void => {
    cleanupPaneResize?.()
    cleanupWorkspaceResize?.()
  }

  return {
    isMobile,
    showEditor,
    showPreview,
    customEditorWidth,
    customPreviewWidth,
    customWorkspaceWidth,
    checkMobile,
    applyPaneWidths,
    loadPaneWidths,
    loadWorkspaceLayout,
    sidebarHidden,
    toggleDesktopSidebar,
    resizeWorkspace,
    workspaceMinWidth: WORKSPACE_WIDTH_MIN,
    workspaceMaxWidth: WORKSPACE_WIDTH_MAX,
    setMode,
    togglePreview,
    toggleEditor,
    startResize,
    startWorkspaceResize,
    clearStoredLayout,
    resetLayoutState,
    cleanup,
  }
}

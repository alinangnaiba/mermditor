<template>
  <div
    :data-theme="editorTheme"
    :inert="isLoading"
    class="editor-page relative flex flex-col overflow-hidden"
    :class="{ focused: focusMode }"
    @keydown.esc="escapeLayout"
  >
    <LoadingScreen
      :show="isLoading"
      :step="loadingStep"
      :theme="editorTheme"
      class="absolute inset-0 z-50"
      @loading-complete="onLoadingComplete"
    />
    <EditorPageHeader
      v-if="!focusMode"
      :sidebar="sidebarVisible"
      :compact="isMobile"
      :filename="activeFile?.name ?? 'untitled.md'"
      :autosave="autosave"
      :dirty="dirtyFiles.size > 0"
      :save-error="saveError"
      :theme="editorTheme"
      @sidebar="toggleSidebar"
      @autosave="onAutosaveToggle(!autosave)"
      @theme="toggleTheme"
      @commands="toolbar?.open('Commands')"
      @export="toolbar?.open('Export')"
    />
    <EditorToolbar
      v-if="!focusMode"
      ref="toolbar"
      :actions="actions"
      :autosave="autosave"
      :show-preview="showPreview"
      :show-editor="showEditor"
      :compact="isMobile"
      @mode="setMode"
      @focus="toggleFocus"
      @help="openHelp"
      @sidebar="toggleSidebar"
      @save-as="showFilenameModal = true"
      @theme="toggleTheme"
      @autosave="onAutosaveToggle(!autosave)"
      @clear="onClearStorageClick"
    />
    <button v-else class="tool exit-focus" @click="toggleFocus">
      Exit focus
      <kbd>Esc</kbd>
    </button>
    <div v-if="saveError" class="bg-[var(--danger-soft)] px-4 py-2 text-sm" role="alert">
      Couldn’t save in this browser.
      <button class="underline" @click="actions.exportMarkdownFile">Download Markdown</button>
      or
      <button class="underline" @click="saveWorkspace">retry</button>
    </div>
    <div class="editor-workspace-shell flex flex-1 overflow-hidden">
      <div v-if="drawerOpen && isMobile" class="work-overlay" @click="drawerOpen = false" />
      <WorkspaceSidebar
        v-if="!isLoading && (!isMobile || drawerOpen)"
        v-show="sidebarVisible"
        :key="String(isMobile)"
        :drawer="isMobile"
        :class="{ drawer: isMobile }"
        :custom-workspace-width="customWorkspaceWidth"
        :workspace="workspace"
        :search-query="searchQuery"
        :workspace-search-results="workspaceSearchResults"
        :display-tree-rows="displayTreeRows"
        :expanded-folder-ids="expandedFolderIds"
        :open-file-ids="openFileIds"
        :context-menu="contextMenu"
        :context-menu-actions="contextMenuActions"
        :drag-state="dragState"
        :inline-edit="inlineEdit"
        :active-headings="activeHeadings"
        :active-file-id="workspace.activeFileId"
        @close="toggleWorkspaceAtEdge"
        @update:search-query="setSearchQuery"
        @update:inline-edit-value="updateInlineEditValue"
        @start-inline-new-item="startInlineNewItem($event.type, $event.parentFolderId)"
        @open-file="openResult"
        @workspace-row-click="openRow"
        @start-inline-rename="startInlineRename"
        @open-context-menu="openContextMenu($event.targetType, $event.targetId, $event.x, $event.y)"
        @root-drag-over="handleRootDragOver"
        @root-drop="handleRootDrop"
        @drag-start="handleDragStart($event.event, $event.item)"
        @item-drag-over="handleItemDragOver($event.event, $event.item)"
        @item-drop="handleItemDrop($event.event, $event.item)"
        @drag-end="handleDragEnd"
        @run-context-menu-action="runContextMenuAction"
        @commit-inline-edit="commitInlineEdit"
        @cancel-inline-edit="cancelInlineEdit"
      />

      <div
        v-if="sidebarVisible && !isMobile"
        class="workspace-resize-handle"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        aria-label="Resize workspace"
        aria-controls="workspace-pane"
        :aria-valuenow="customWorkspaceWidth"
        :aria-valuemin="workspaceMinWidth"
        :aria-valuemax="workspaceMaxWidth"
        :aria-valuetext="`${customWorkspaceWidth} pixels`"
        title="Drag or use the arrow keys to resize the workspace"
        @pointerdown="startWorkspaceResize"
        @keydown.left.prevent="resizeWorkspace(customWorkspaceWidth - 24)"
        @keydown.right.prevent="resizeWorkspace(customWorkspaceWidth + 24)"
        @keydown.home.prevent="resizeWorkspace(workspaceMinWidth)"
        @keydown.end.prevent="resizeWorkspace(workspaceMaxWidth)"
        @keydown.enter.prevent="toggleWorkspaceAtEdge"
      />

      <div class="editor-content-shell flex flex-1 flex-col overflow-hidden">
        <WorkspaceRecoveryBanner
          v-if="workspaceRecovery"
          :recovery="workspaceRecovery"
          @download="downloadWorkspaceRecovery"
          @dismiss="dismissWorkspaceRecovery"
        />

        <div v-if="!focusMode && !isMobile" class="workspace-tabs">
          <button
            v-if="sidebarHidden"
            id="workspace-reopen"
            class="workspace-reopen"
            aria-expanded="false"
            aria-controls="workspace-pane"
            @click="toggleWorkspaceAtEdge"
          >
            <PhCaretDoubleRight :size="15" weight="bold" aria-hidden="true" />
            Show workspace
          </button>
          <WorkspaceTabs
            :dirty-files="dirtyFiles"
            :open-file-ids="openFileIds"
            :active-file-id="workspace.activeFileId"
            :get-file-name="getFileName"
            :open-file="openFile"
            :close-tab="closeTab"
          />
        </div>

        <EditorSplitPane
          :is-mobile="isMobile"
          :show-editor="showEditor"
          :show-preview="showPreview"
          :preview-prose-class="previewProseClass"
          :on-start-resize="startResize"
          :on-open-help="openHelp"
          @mount="handleSplitPaneMount"
        >
          <div v-if="!content && !focusMode && (showPreview || isMobile)" class="welcome">
            <PhNotebook :size="34" class="mx-auto text-[var(--accent)]" />
            <h2>Start a document</h2>
            <p>Write Markdown and see it rendered here.</p>
            <button class="tool start" @click="startWriting">Start writing</button>
            <div class="choices">
              <button class="tool" @click="actions.importMarkdownFile">Open Markdown</button>
              <button class="tool" @click="openExample">Try an example</button>
            </div>
            <small>
              {{
                autosave
                  ? 'Autosave keeps your files in this browser.'
                  : 'Autosave is off. Download your work or enable local saving above.'
              }}
            </small>
          </div>
        </EditorSplitPane>
      </div>
    </div>

    <EditorStatusBar
      v-if="!focusMode"
      :last-saved="dirtyFiles.size ? '' : lastSaved"
      :word-count="wordCount"
      :char-count="charCount"
      :active-file-path="activeFilePath"
      :cursor-info="cursorInfo"
    />

    <FilenameModal
      :is-open="showFilenameModal"
      :default-filename="activeFile?.name.replace(/\.md$/i, '')"
      @save="saveAs"
      @cancel="showFilenameModal = false"
    />
    <ConfirmModal
      :is-open="!!leavePrompt"
      title="Leave with unsaved changes?"
      message="Changes in this workspace may be lost. Stay to download your work or enable autosave."
      confirm-text="Leave"
      cancel-text="Stay"
      @confirm="resolveLeave(true)"
      @cancel="resolveLeave(false)"
    />
    <EditorDialogs
      :show-help-modal="showHelpModal"
      :move-modal="moveModal"
      :move-destination-options="moveDestinationOptions"
      :confirm-autosave-on="confirmAutosaveOn"
      :confirm-autosave-off="confirmAutosaveOff"
      :confirm-clear-data="confirmClearData"
      :delete-item-modal="deleteItemModal"
      :close-help="closeHelp"
      :submit-move-modal="submitMoveModal"
      :close-move-modal="closeMoveModal"
      :confirm-enable-autosave="confirmEnableAutosaveNow"
      :confirm-disable-autosave="disableAutosave"
      :cancel-autosave-change="cancelAutosaveChange"
      :confirm-clear-data-now="confirmClearDataNow"
      :cancel-clear-data="cancelClearData"
      :confirm-delete-workspace-item="confirmDeleteWorkspaceItem"
      :close-delete-item-modal="closeDeleteItemModal"
    />
  </div>
</template>

<script setup lang="ts">
  import { onBeforeRouteLeave } from 'vue-router'
  import { PhCaretDoubleRight, PhNotebook } from '@phosphor-icons/vue'
  import { collectFileIds } from '../composables/workspace/workspaceHelpers'
  import { computed, shallowRef, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
  import type { Ref } from 'vue'
  import type { Compartment, EditorState as EditorStateType } from '@codemirror/state'
  import type { EditorView as EditorViewType } from '@codemirror/view'
  import EditorDialogs from '../components/EditorDialogs.vue'
  import EditorPageHeader from '../components/EditorPageHeader.vue'
  import EditorSplitPane from '../components/EditorSplitPane.vue'
  import EditorStatusBar from '../components/EditorStatusBar.vue'
  import EditorToolbar from '../components/EditorToolbar.vue'
  import LoadingScreen from '../components/LoadingScreen.vue'
  import WorkspaceRecoveryBanner from '../components/WorkspaceRecoveryBanner.vue'
  import WorkspaceSidebar from '../components/WorkspaceSidebar.vue'
  import WorkspaceTabs from '../components/WorkspaceTabs.vue'
  import { useEditorActions } from '../composables/useEditorActions'
  import { useEditorLayout } from '../composables/useEditorLayout'
  import { useEditorPersistence } from '../composables/useEditorPersistence'
  import type { WorkspaceRecovery } from '../composables/useEditorPersistence'
  import { useEditorPreview } from '../composables/useEditorPreview'
  import { useEditorTheme } from '../composables/useEditorTheme'
  import { useKeyboardShortcuts } from '../composables/useKeyboardShortcuts'
  import { useWorkspaceController } from '../composables/useWorkspaceController'
  import { extractMarkdownHeadings, findWorkspaceFile } from '../utils/workspace'

  useHead({
    bodyAttrs: {
      class: 'overflow-hidden',
    },
  })

  const isLoading = ref(true)
  const loadingStep = ref('Initializing...')
  const content = ref('')
  const editorViewRef: Ref<EditorViewType | null> = shallowRef(null)
  const editorContainer = ref<HTMLElement | null>(null)
  const previewContainer = ref<HTMLElement | null>(null)
  const previewContentRoot = ref<HTMLElement | null>(null)
  const showHelpModal = ref(false)
  const workspaceRecovery = ref<WorkspaceRecovery | null>(null)
  const cursorLine = ref(1)
  const cursorCol = ref(1)
  const cursorInfo = computed(() => `Ln ${cursorLine.value}, Col ${cursorCol.value}`)
  const trimmedContent = computed(() => content.value.trim())
  const wordCount = computed(() =>
    trimmedContent.value ? trimmedContent.value.split(/\s+/).length : 0
  )
  const charCount = computed(() => content.value.length)
  const activeHeadings = computed(() => extractMarkdownHeadings(content.value))

  const {
    editorTheme,
    loadInitialEditorTheme,
    applyDocumentTheme,
    clearDocumentTheme,
    persistEditorTheme,
    setEditorThemeRuntime,
    buildEditorThemeExtension,
    applyThemeToEditor,
    toggleTheme,
  } = useEditorTheme()

  const {
    isMobile,
    showEditor,
    showPreview,
    customWorkspaceWidth,
    checkMobile,
    applyPaneWidths,
    loadPaneWidths,
    loadWorkspaceLayout,
    sidebarHidden,
    toggleDesktopSidebar,
    resizeWorkspace,
    workspaceMinWidth,
    workspaceMaxWidth,
    setMode,
    togglePreview,
    toggleEditor,
    startResize,
    startWorkspaceResize,
    clearStoredLayout,
    resetLayoutState,
    cleanup: cleanupLayout,
  } = useEditorLayout()

  const {
    autosave,
    dirtyFiles,
    saveError,
    lastSaved,
    confirmAutosaveOn,
    confirmAutosaveOff,
    confirmClearData,
    loadWorkspaceSnapshot,
    downloadWorkspaceBackup,
    loadSettings,
    persistWorkspace,
    persistWorkspaceIfEnabled,
    scheduleAutosave,
    onAutosaveToggle,
    cancelAutosaveChange,
    confirmEnableAutosave,
    confirmDisableAutosave,
    onClearStorageClick,
    confirmClearDataNow: confirmClearDataNowBase,
    cleanup: cleanupPersistence,
  } = useEditorPersistence()

  // A document switch is not a text edit. Keep CodeMirror history and selection per file.
  const documents = new Map<string, { state: EditorStateType; scrollTop: number }>()
  let mountedId = ''
  // eslint-disable-next-line no-unused-vars
  let createState: (source: string) => EditorStateType
  const replaceEditorContent = (nextContent: string, lineNumber?: number): void => {
    content.value = nextContent
    const view = editorViewRef.value
    if (!view) return
    const id = workspace.value.activeFileId
    if (mountedId !== id) {
      documents.set(mountedId, { state: view.state, scrollTop: view.scrollDOM.scrollTop })
      mountedId = id
      const cached = documents.get(id)
      view.setState(cached?.state ?? createState(nextContent))
      documents.delete(id)
      applyThemeToEditor(view, editorTheme.value)
      view.scrollDOM.scrollTop = cached?.scrollTop ?? 0
      content.value = view.state.doc.toString()
      syncActiveFileContent(content.value)
    }
    if (lineNumber) {
      const target = view.state.doc.line(Math.min(lineNumber, view.state.doc.lines))
      view.dispatch({ selection: { anchor: target.from }, scrollIntoView: true })
    }
  }

  const {
    workspace,
    searchQuery,
    expandedFolderIds,
    activeFile,
    activeFilePath,
    openFileIds,
    displayTreeRows,
    workspaceSearchResults,
    contextMenu,
    contextMenuActions,
    moveModal,
    moveDestinationOptions,
    deleteItemModal,
    dragState,
    inlineEdit,
    hydrateWorkspace,
    syncActiveFileContent,
    setSearchQuery,
    updateInlineEditValue,
    openContextMenu,
    closeContextMenu,
    openFile,
    closeTab,
    getFileName,
    handleWorkspaceRowClick,
    startInlineNewItem,
    startInlineRename,
    runContextMenuAction,
    handleRootDragOver,
    handleRootDrop,
    handleDragStart,
    handleItemDragOver,
    handleItemDrop,
    handleDragEnd,
    commitInlineEdit,
    cancelInlineEdit,
    submitMoveModal,
    closeMoveModal,
    confirmDeleteWorkspaceItem,
    closeDeleteItemModal,
    importMarkdownIntoWorkspace,
    resetWorkspace,
  } = useWorkspaceController({
    content,
    replaceEditorContent,
    persistWorkspaceIfEnabled,
  })

  const {
    previewProseClass,
    refreshPreview,
    schedulePreviewRefresh,
    setupScrollSync,
    attachPreviewInteractions,
    handleThemeChange,
    cleanup: cleanupPreview,
  } = useEditorPreview({
    editorViewRef,
    previewContainer,
    previewContentRoot,
    editorTheme,
  })

  const toolbar = ref<InstanceType<typeof EditorToolbar> | null>(null)
  const showFilenameModal = ref(false)
  const drawerOpen = ref(false)
  const focusMode = ref(false)
  const sidebarVisible = computed(
    () => !focusMode.value && (isMobile.value ? drawerOpen.value : !sidebarHidden.value)
  )
  watch(sidebarVisible, (visible) => {
    if (!visible) {
      cancelInlineEdit()
      closeContextMenu()
    }
  })
  const openResult = (result: { fileId: string; lineNumber?: number }) => {
    openFile(result.fileId, result.lineNumber)
    drawerOpen.value = false
  }
  const openRow = (item: Parameters<typeof handleWorkspaceRowClick>[0]) => {
    handleWorkspaceRowClick(item)
    if (item.type === 'file') drawerOpen.value = false
  }
  const toggleSidebar = () => {
    if (isMobile.value) drawerOpen.value = !drawerOpen.value
    else toggleDesktopSidebar()
  }
  const toggleWorkspaceAtEdge = async () => {
    toggleSidebar()
    await nextTick()
    const target = isMobile.value
      ? 'workspace-toggle'
      : sidebarHidden.value
        ? 'workspace-reopen'
        : 'workspace-collapse'
    document.getElementById(target)?.focus({ preventScroll: true })
  }
  watch(isMobile, () => {
    drawerOpen.value = false
    if (focusMode.value) setMode('write')
  })
  let previousMode: 'write' | 'preview' | 'split' = 'split'
  const startWriting = async () => {
    if (!showEditor.value) setMode('write')
    await nextTick()
    editorViewRef.value?.focus()
  }
  const toggleFocus = () => {
    if (!focusMode.value) {
      previousMode = showEditor.value ? (showPreview.value ? 'split' : 'write') : 'preview'
      setMode('write')
      void startWriting()
    } else setMode(previousMode)
    focusMode.value = !focusMode.value
  }
  const escapeLayout = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return
    if (drawerOpen.value) drawerOpen.value = false
    else if (focusMode.value) toggleFocus()
  }
  const openExample = () => {
    importMarkdownIntoWorkspace(
      'project-notes.md',
      [
        '# Project notes',
        '',
        'A **Markdown** example you can edit.',
        '',
        '- [x] Outline the idea',
        '- [ ] Review the draft',
        '',
        '## Workflow',
        '',
        '```mermaid',
        'flowchart LR',
        '  Write --> Review --> Publish',
        '```',
        '',
        '## Equations',
        '',
        'For a circle of radius $r$, the area is',
        '',
        '$$',
        'A = \\pi r^2',
        '$$',
      ].join('\n')
    )
    if (!isMobile.value) setMode('split')
  }

  const saveWorkspace = () => persistWorkspace(workspace.value, content.value)
  const flushPending = () => {
    if (autosave.value && (dirtyFiles.value.size || saveError.value)) saveWorkspace()
  }
  const hasUnsavedChanges = () => {
    flushPending()
    return dirtyFiles.value.size > 0 || saveError.value
  }
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (!hasUnsavedChanges()) return
    e.preventDefault()
    e.returnValue = true
  }
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') flushPending()
  }
  // eslint-disable-next-line no-unused-vars
  const leavePrompt = shallowRef<((allow: boolean) => void) | null>(null)
  const resolveLeave = (allow: boolean) => {
    leavePrompt.value?.(allow)
    leavePrompt.value = null
  }
  onBeforeRouteLeave(() => {
    if (!hasUnsavedChanges()) return true
    resolveLeave(false)
    return new Promise<boolean>((resolve) => {
      leavePrompt.value = resolve
    })
  })
  const disableAutosave = () => {
    confirmDisableAutosave()
    for (const id of collectFileIds(workspace.value.root)) {
      if (findWorkspaceFile(workspace.value.root, id)?.content) dirtyFiles.value.add(id)
    }
  }
  const actions = useEditorActions(editorViewRef, content, {
    getFilename: () => activeFile.value?.name ?? 'untitled.md',
    onImportMarkdownFile: ({ filename, content: source }) => {
      importMarkdownIntoWorkspace(filename, source)
      void startWriting()
    },
    onSaveContent: () => (autosave.value ? saveWorkspace() : actions.exportMarkdownFile()),
    onDownload: () => {
      if (!autosave.value) dirtyFiles.value.delete(workspace.value.activeFileId)
    },
  })
  const saveAs = (filename: string) => {
    actions.saveAsMarkdownFile(filename)
    showFilenameModal.value = false
  }
  useKeyboardShortcuts(actions, {
    saveAs: () => {
      showFilenameModal.value = true
    },
    toggleEditor: () => {
      if (!focusMode.value) toggleEditor()
    },
    togglePreview: () => {
      if (!focusMode.value) togglePreview()
    },
    commands: () => toolbar.value?.open('Commands'),
  })
  watch(content, (source) => schedulePreviewRefresh(source))
  watch(
    () => workspace.value.activeFileId,
    () => {
      drawerOpen.value = false
    }
  )
  watch(
    () => collectFileIds(workspace.value.root),
    (ids) => {
      for (const id of documents.keys()) if (!ids.includes(id)) documents.delete(id)
      for (const id of dirtyFiles.value) if (!ids.includes(id)) dirtyFiles.value.delete(id)
    }
  )

  watch(editorTheme, async (theme) => {
    applyDocumentTheme(theme)
    persistEditorTheme(theme)
    applyThemeToEditor(editorViewRef.value, theme)
    await handleThemeChange(content.value)
  })

  const handleSplitPaneMount = ({
    editorContainer: nextEditorContainer,
    previewContainer: nextPreviewContainer,
    previewContentRoot: nextPreviewContentRoot,
  }: {
    editorContainer: HTMLElement | null
    previewContainer: HTMLElement | null
    previewContentRoot: HTMLElement | null
  }): void => {
    editorContainer.value = nextEditorContainer
    previewContainer.value = nextPreviewContainer
    previewContentRoot.value = nextPreviewContentRoot
  }

  const initEditor = async (): Promise<void> => {
    if (!editorContainer.value) return

    const [
      { EditorView, keymap },
      { basicSetup },
      { Compartment, EditorState },
      { indentWithTab },
      { markdown },
      { oneDark },
      { displayMathSyntax },
    ] = await Promise.all([
      import('@codemirror/view'),
      import('codemirror'),
      import('@codemirror/state'),
      import('@codemirror/commands'),
      import('@codemirror/lang-markdown'),
      import('@codemirror/theme-one-dark'),
      import('../utils/editorMathSyntax'),
    ])

    const editorThemeCompartment = new Compartment() as Compartment
    setEditorThemeRuntime({ EditorView, oneDark }, editorThemeCompartment)

    createState = (source) =>
      EditorState.create({
        doc: source,
        extensions: [
          basicSetup,
          markdown({ extensions: displayMathSyntax }),
          EditorView.lineWrapping,
          editorThemeCompartment.of(buildEditorThemeExtension(editorTheme.value)),
          keymap.of([indentWithTab]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              content.value = update.state.doc.toString()
              syncActiveFileContent(content.value)
              dirtyFiles.value.add(mountedId)
              scheduleAutosave(saveWorkspace)
            }

            const selection = update.state.selection.main
            const line = update.state.doc.lineAt(selection.head)
            cursorLine.value = line.number
            cursorCol.value = selection.head - line.from + 1
          }),
        ],
      })

    mountedId = workspace.value.activeFileId
    editorViewRef.value = new EditorView({
      state: createState(content.value),
      parent: editorContainer.value,
    })
  }

  const onLoadingComplete = (): void => {
    isLoading.value = false
  }

  const openHelp = (): void => {
    showHelpModal.value = true
  }

  const closeHelp = (): void => {
    showHelpModal.value = false
  }

  const confirmEnableAutosaveNow = (): void => {
    confirmEnableAutosave(actions.saveContent)
  }

  const cancelClearData = (): void => {
    confirmClearData.value = false
  }

  const confirmClearDataNow = (): void => {
    confirmClearDataNowBase(() => {
      clearStoredLayout()
      resetLayoutState()
      resetWorkspace()
    })
  }

  const handleDocumentClick = (): void => {
    closeContextMenu()
  }

  const downloadWorkspaceRecovery = (): void => {
    if (!workspaceRecovery.value?.backupKey) return
    downloadWorkspaceBackup(workspaceRecovery.value.backupKey)
  }

  const dismissWorkspaceRecovery = (): void => {
    workspaceRecovery.value = null
  }

  onMounted(async () => {
    editorTheme.value = loadInitialEditorTheme()
    checkMobile()
    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('pagehide', flushPending)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('resize', checkMobile)
    document.addEventListener('click', handleDocumentClick)

    loadingStep.value = 'Loading saved content...'
    const snapshot = loadWorkspaceSnapshot()
    workspaceRecovery.value = snapshot.recovery
    hydrateWorkspace(snapshot.workspace, snapshot.legacyContent)
    loadSettings()
    loadPaneWidths()
    loadWorkspaceLayout()
    applyDocumentTheme(editorTheme.value)

    await nextTick()

    loadingStep.value = 'Initializing editor...'
    await initEditor()

    await nextTick()
    setupScrollSync()
    attachPreviewInteractions()
    applyPaneWidths()

    loadingStep.value = 'Rendering preview...'
    await refreshPreview(content.value)

    requestAnimationFrame(() => {
      isLoading.value = false
    })
  })

  onUnmounted(() => {
    window.removeEventListener('beforeunload', onBeforeUnload)
    window.removeEventListener('pagehide', flushPending)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('resize', checkMobile)
    document.removeEventListener('click', handleDocumentClick)
    clearDocumentTheme()
    cleanupLayout()
    cleanupPersistence()
    cleanupPreview()
    editorViewRef.value?.destroy()
  })
</script>

<template>
  <aside
    id="workspace-pane"
    ref="workspacePaneRef"
    v-dialog-focus="drawer"
    :role="drawer ? 'dialog' : undefined"
    :aria-modal="drawer || undefined"
    aria-label="Workspace"
    class="workspace-pane"
    :style="{ width: `${customWorkspaceWidth}px` }"
  >
    <div
      class="workspace-pane-header"
      :class="{ 'drop-target': dragState.targetFolderId === workspace.root.id }"
      @contextmenu.prevent="openRootContextMenu"
      @dragover.prevent="handleRootDragOver"
      @drop.prevent="handleRootDrop"
    >
      <span v-if="drawer" class="workspace-pane-title">Workspace</span>
      <button
        v-else
        id="workspace-collapse"
        aria-expanded="true"
        class="workspace-pane-title collapse-workspace"
        title="Collapse workspace"
        aria-label="Collapse workspace"
        @click="emit('close')"
      >
        <PhCaretDoubleLeft :size="15" weight="bold" />
        Workspace
      </button>
      <div class="workspace-pane-actions">
        <button
          class="workspace-pane-action-btn"
          title="New File"
          @click.stop="startInlineNewItem('new-file', workspace.root.id)"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="12" y1="11" x2="12" y2="17" />
            <line x1="9" y1="14" x2="15" y2="14" />
          </svg>
        </button>
        <button
          class="workspace-pane-action-btn"
          title="New Folder"
          @click.stop="startInlineNewItem('new-folder', workspace.root.id)"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            <line x1="12" y1="11" x2="12" y2="17" />
            <line x1="9" y1="14" x2="15" y2="14" />
          </svg>
        </button>
        <button v-if="drawer" class="tool" aria-label="Close files" @click="emit('close')">
          <PhX :size="18" />
        </button>
      </div>
    </div>

    <div class="sidebar-tabs">
      <button
        class="sidebar-tab"
        :class="{ active: activeTab === 'explorer' }"
        @click="activeTab = 'explorer'"
      >
        Files
      </button>
      <button
        class="sidebar-tab"
        :class="{ active: activeTab === 'outline' }"
        @click="activeTab = 'outline'"
      >
        Outline
      </button>
    </div>

    <template v-if="activeTab === 'explorer'">
      <div class="workspace-search-wrap">
        <input
          :value="searchQuery"
          type="text"
          class="workspace-search-input"
          placeholder="Search files and headings"
          @click="cancelInlineEdit"
          @input="onSearchQueryInput"
        />
        <div class="workspace-search-meta">Search is limited to this workspace.</div>
      </div>

      <div
        class="workspace-scroll"
        @contextmenu.prevent.self="openRootContextMenu"
        @dragover.prevent.self="handleRootDragOver"
        @drop.prevent.self="handleRootDrop"
      >
        <template v-if="searchQuery.trim()">
          <div class="workspace-section-title">Search Results</div>

          <div v-if="workspaceSearchResults.files.length > 0" class="workspace-result-group">
            <div class="workspace-result-heading">Files</div>
            <button
              v-for="file in workspaceSearchResults.files"
              :key="`file-result-${file.id}`"
              class="workspace-result-item"
              @click="openFile(file.id)"
            >
              <span class="workspace-item-icon">
                <svg viewBox="0 0 24 24">
                  <path d="M7 3.5h7l4 4v13H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
                  <path d="M14 3.5v4h4" />
                </svg>
              </span>
              <span class="workspace-result-text">{{ file.name }}</span>
            </button>
          </div>

          <div v-if="workspaceSearchResults.headings.length > 0" class="workspace-result-group">
            <div class="workspace-result-heading">Headings</div>
            <button
              v-for="heading in workspaceSearchResults.headings"
              :key="`heading-result-${heading.fileId}-${heading.line}`"
              class="workspace-result-item heading-result"
              @click="openFile(heading.fileId, heading.line)"
            >
              <span class="workspace-heading-badge">#</span>
              <span class="workspace-result-body">
                <span class="workspace-result-text">{{ heading.heading }}</span>
                <span class="workspace-result-meta">{{ heading.fileName }}</span>
              </span>
            </button>
          </div>

          <div
            v-if="
              workspaceSearchResults.files.length === 0 &&
              workspaceSearchResults.headings.length === 0
            "
            class="workspace-empty-state"
          >
            No files or headings match "{{ searchQuery }}".
          </div>
        </template>

        <template v-else>
          <div class="workspace-section-title">Explorer</div>

          <template v-for="row in displayTreeRows" :key="row.item.id">
            <div
              v-if="inlineEdit.itemId === row.item.id"
              ref="inlineEditRowRef"
              class="workspace-tree-row"
              :class="{ folder: row.item.type === 'folder' }"
              :style="{ paddingLeft: `${12 + row.depth * 18}px` }"
            >
              <span class="workspace-tree-caret">
                {{ row.item.type === 'folder' ? '▸' : '' }}
              </span>
              <span class="workspace-item-icon">
                <svg v-if="row.item.type === 'folder'" viewBox="0 0 24 24">
                  <path
                    d="M3 7.5A1.5 1.5 0 0 1 4.5 6H10l2 2h7.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"
                  />
                </svg>
                <svg v-else viewBox="0 0 24 24">
                  <path d="M7 3.5h7l4 4v13H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
                  <path d="M14 3.5v4h4" />
                </svg>
              </span>
              <input
                ref="inlineInputRef"
                :value="inlineEdit.value"
                class="workspace-inline-input"
                @input="onInlineInput"
                @keydown.enter.prevent="commitInlineEdit"
                @keydown.escape.prevent="cancelInlineEdit"
                @blur="handleInlineBlur"
                @click.stop
                @mousedown.stop
                @dblclick.stop
              />
            </div>

            <button
              v-else
              class="workspace-tree-row"
              :class="{
                folder: row.item.type === 'folder',
                active: row.item.type === 'file' && row.item.id === workspace.activeFileId,
                selected: contextMenu.visible && contextMenu.targetId === row.item.id,
                'drop-target':
                  row.item.type === 'folder' && dragState.targetFolderId === row.item.id,
                dragging: dragState.draggedItemId === row.item.id,
              }"
              :style="{ paddingLeft: `${12 + row.depth * 18}px` }"
              draggable="true"
              @click="handleWorkspaceRowClick(row.item)"
              @dblclick.stop="startInlineRename(row.item)"
              @contextmenu.prevent.stop="openItemContextMenu($event, row.item)"
              @dragstart="handleDragStart($event, row.item)"
              @dragover.prevent="handleItemDragOver($event, row.item)"
              @drop.prevent="handleItemDrop($event, row.item)"
              @dragend="handleDragEnd"
            >
              <span class="workspace-tree-caret">
                {{
                  row.item.type === 'folder'
                    ? expandedFolderIds.includes(row.item.id)
                      ? '▾'
                      : '▸'
                    : ''
                }}
              </span>
              <span class="workspace-item-icon">
                <svg v-if="row.item.type === 'folder'" viewBox="0 0 24 24">
                  <path
                    d="M3 7.5A1.5 1.5 0 0 1 4.5 6H10l2 2h7.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"
                  />
                </svg>
                <svg v-else viewBox="0 0 24 24">
                  <path d="M7 3.5h7l4 4v13H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
                  <path d="M14 3.5v4h4" />
                </svg>
              </span>
              <span class="workspace-tree-name">{{ row.item.name }}</span>
              <span
                v-if="row.item.type === 'file' && openFileIds.includes(row.item.id)"
                class="workspace-tree-badge"
              >
                open
              </span>
            </button>
          </template>
        </template>
      </div>

      <div
        v-if="contextMenu.visible"
        class="workspace-context-menu"
        :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
      >
        <button
          v-for="action in contextMenuActions"
          :key="action.id"
          class="workspace-context-item"
          @click="runContextMenuAction(action.id)"
        >
          <span class="workspace-item-icon">
            <svg v-if="action.id === 'new-file'" viewBox="0 0 24 24">
              <path d="M12 5v14" />
              <path d="M5 12h14" />
            </svg>
            <svg v-else-if="action.id === 'new-folder'" viewBox="0 0 24 24">
              <path d="M4 8h6l2 2h8" />
              <path d="M12 5v14" />
              <path d="M5 12h14" />
            </svg>
            <svg v-else-if="action.id === 'rename'" viewBox="0 0 24 24">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <svg v-else-if="action.id === 'move'" viewBox="0 0 24 24">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
            <svg v-else-if="action.id === 'duplicate'" viewBox="0 0 24 24">
              <rect x="9" y="9" width="11" height="11" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <svg v-else viewBox="0 0 24 24">
              <path d="M3 6h18" />
              <path d="M8 6V4h8v2" />
              <path d="M19 6l-1 14H6L5 6" />
              <path d="M10 10v6" />
              <path d="M14 10v6" />
            </svg>
          </span>
          <span>{{ action.label }}</span>
        </button>
      </div>
    </template>

    <template v-else-if="activeTab === 'outline'">
      <div class="workspace-scroll outline-scroll">
        <div v-if="!activeHeadings?.length" class="workspace-empty-state">No headings found.</div>
        <button
          v-for="(heading, index) in activeHeadings"
          v-else
          :key="`outline-${heading.line}-${index}`"
          class="workspace-tree-row outline-item"
          :class="{ active: activeOutlineIndex === index }"
          :style="{ paddingLeft: `${(heading.level - 1) * 12 + 12}px` }"
          @click="handleOutlineClick(index)"
          @keydown.down.prevent="navigateOutline(index, 1)"
          @keydown.up.prevent="navigateOutline(index, -1)"
        >
          <span
            class="workspace-heading-badge"
            style="margin-right: 6px; width: auto; min-width: 14px"
          >
            {{ '#'.repeat(heading.level) }}
          </span>
          <span class="workspace-tree-name">{{ heading.heading }}</span>
        </button>
      </div>
    </template>
  </aside>
</template>

<script setup lang="ts">
  import { vDialogFocus } from '../utils/dialogFocus'
  import { PhCaretDoubleLeft, PhX } from '@phosphor-icons/vue'
  import { nextTick, onUnmounted, ref, watch } from 'vue'
  import type {
    ContextMenuActionId,
    ContextMenuState,
    DragState,
    InlineEditState,
  } from '../composables/editorTypes'
  import type {
    WorkspaceData,
    WorkspaceItem,
    WorkspaceSearchResults,
    WorkspaceTreeRow,
  } from '../utils/workspace'

  interface Props {
    drawer: boolean
    customWorkspaceWidth: number
    workspace: WorkspaceData
    searchQuery: string
    workspaceSearchResults: WorkspaceSearchResults
    displayTreeRows: WorkspaceTreeRow[]
    expandedFolderIds: string[]
    openFileIds: string[]
    contextMenu: ContextMenuState
    contextMenuActions: Array<{ id: ContextMenuActionId; label: string }>
    dragState: DragState
    inlineEdit: InlineEditState
    activeHeadings?: Array<{ heading: string; line: number; level: number }>
    activeFileId?: string
  }

  const props = defineProps<Props>()
  const emit = defineEmits<{
    close: []
    'update:search-query': [value: string]
    'update:inline-edit-value': [value: string]
    'start-inline-new-item': [payload: { type: 'new-file' | 'new-folder'; parentFolderId: string }]
    'open-file': [payload: { fileId: string; lineNumber?: number }]
    'workspace-row-click': [item: WorkspaceItem]
    'start-inline-rename': [item: WorkspaceItem]
    'open-context-menu': [
      payload: {
        targetType: 'root' | 'folder' | 'file' | null
        targetId: string
        x: number
        y: number
      },
    ]
    'root-drag-over': [event: DragEvent]
    'root-drop': []
    'drag-start': [payload: { event: DragEvent; item: WorkspaceItem }]
    'item-drag-over': [payload: { event: DragEvent; item: WorkspaceItem }]
    'item-drop': [payload: { event: DragEvent; item: WorkspaceItem }]
    'drag-end': []
    'run-context-menu-action': [actionId: ContextMenuActionId]
    'commit-inline-edit': []
    'cancel-inline-edit': []
  }>()

  type TemplateRefValue<T extends Element> = T | T[] | null

  const workspacePaneRef = ref<HTMLElement | null>(null)
  const inlineInputRef = ref<TemplateRefValue<HTMLInputElement>>(null)
  const inlineEditRowRef = ref<TemplateRefValue<HTMLElement>>(null)
  const activeTab = ref<'explorer' | 'outline'>('explorer')
  const activeOutlineIndex = ref<number | null>(null)

  watch(
    () => props.activeFileId,
    () => {
      activeOutlineIndex.value = null
    }
  )

  const getTemplateRefElement = <T extends Element>(value: TemplateRefValue<T>): T | null => {
    return Array.isArray(value) ? (value[0] ?? null) : value
  }

  const isInlineEditTarget = (target: EventTarget | null): boolean => {
    const node = target instanceof Node ? target : null
    const rowElement = getTemplateRefElement(inlineEditRowRef.value)
    return !!node && !!rowElement?.contains(node)
  }

  const dismissInlineEdit = ({
    target = null,
    nextItemId = null,
  }: {
    target?: EventTarget | null
    nextItemId?: string | null
  } = {}): void => {
    if (!props.inlineEdit.itemId) {
      return
    }

    if (nextItemId === props.inlineEdit.itemId || isInlineEditTarget(target)) {
      return
    }

    emit('cancel-inline-edit')
  }

  const handleInlineBlur = (event: FocusEvent): void => {
    dismissInlineEdit({ target: event.relatedTarget })
  }

  const handleOutsideDocumentClick = (event: MouseEvent): void => {
    dismissInlineEdit({ target: event.target })
  }

  const handleOutsideFocusIn = (event: FocusEvent): void => {
    dismissInlineEdit({ target: event.target })
  }

  let inlineEditGuardsAttached = false

  const attachInlineEditGuards = (): void => {
    if (inlineEditGuardsAttached) return
    document.addEventListener('click', handleOutsideDocumentClick, true)
    document.addEventListener('focusin', handleOutsideFocusIn, true)
    inlineEditGuardsAttached = true
  }

  const detachInlineEditGuards = (): void => {
    if (!inlineEditGuardsAttached) return
    document.removeEventListener('click', handleOutsideDocumentClick, true)
    document.removeEventListener('focusin', handleOutsideFocusIn, true)
    inlineEditGuardsAttached = false
  }

  watch(
    () => props.inlineEdit.itemId,
    async (itemId) => {
      detachInlineEditGuards()

      if (!itemId) return

      await nextTick()
      const inlineInputElement = getTemplateRefElement(inlineInputRef.value)
      inlineInputElement?.focus()
      if (props.inlineEdit.type === 'rename') {
        inlineInputElement?.select()
      }

      attachInlineEditGuards()
    }
  )

  onUnmounted(() => {
    detachInlineEditGuards()
  })

  const resolveContextMenuPosition = (
    event: MouseEvent,
    targetType: 'root' | 'folder' | 'file'
  ) => {
    const pane = workspacePaneRef.value
    if (!pane) {
      return null
    }

    const bounds = pane.getBoundingClientRect()
    const itemCounts: Record<'root' | 'folder' | 'file', number> = {
      root: 2,
      folder: 5,
      file: 4,
    }
    const estimatedMenuHeight = itemCounts[targetType] * 30 + 2
    const clickY = event.clientY - bounds.top
    const y =
      bounds.height - clickY < estimatedMenuHeight + 8
        ? Math.max(8, clickY - estimatedMenuHeight)
        : Math.max(8, clickY)

    return {
      x: Math.max(8, Math.min(event.clientX - bounds.left, bounds.width - 190)),
      y,
    }
  }

  const openRootContextMenu = (event: MouseEvent): void => {
    const position = resolveContextMenuPosition(event, 'root')
    if (!position) return

    emit('open-context-menu', {
      targetType: 'root',
      targetId: props.workspace.root.id,
      x: position.x,
      y: position.y,
    })
  }

  const openItemContextMenu = (event: MouseEvent, item: WorkspaceItem): void => {
    const position = resolveContextMenuPosition(event, item.type)
    if (!position) return

    emit('open-context-menu', {
      targetType: item.type,
      targetId: item.id,
      x: position.x,
      y: position.y,
    })
  }

  const onSearchQueryInput = (event: Event): void => {
    emit('update:search-query', (event.target as HTMLInputElement).value)
  }

  const onInlineInput = (event: Event): void => {
    emit('update:inline-edit-value', (event.target as HTMLInputElement).value)
  }

  const startInlineNewItem = (type: 'new-file' | 'new-folder', parentFolderId: string): void => {
    emit('start-inline-new-item', { type, parentFolderId })
  }

  const openFile = (fileId: string, lineNumber?: number): void => {
    emit('open-file', { fileId, lineNumber })
  }

  const handleRootDragOver = (event: DragEvent): void => {
    emit('root-drag-over', event)
  }

  const handleRootDrop = (): void => {
    emit('root-drop')
  }

  const handleWorkspaceRowClick = (item: WorkspaceItem): void => {
    dismissInlineEdit({ nextItemId: item.id })

    emit('workspace-row-click', item)
  }

  const handleOutlineClick = (index: number): void => {
    activeOutlineIndex.value = index
    const heading = props.activeHeadings?.[index]
    if (heading && props.activeFileId) {
      openFile(props.activeFileId, heading.line)
    }
  }

  const navigateOutline = (currentIndex: number, direction: 1 | -1): void => {
    if (!props.activeHeadings?.length) return

    let newIndex = currentIndex + direction
    if (newIndex < 0) newIndex = 0
    if (newIndex >= props.activeHeadings.length) newIndex = props.activeHeadings.length - 1

    handleOutlineClick(newIndex)

    nextTick(() => {
      const buttons = workspacePaneRef.value
        ? Array.from(workspacePaneRef.value.querySelectorAll<HTMLButtonElement>('.outline-item'))
        : []
      const targetButton = buttons?.[newIndex]
      if (targetButton) {
        targetButton.focus()
      }
    })
  }

  const startInlineRename = (item: WorkspaceItem): void => {
    emit('start-inline-rename', item)
  }

  const handleDragStart = (event: DragEvent, item: WorkspaceItem): void => {
    emit('drag-start', { event, item })
  }

  const handleItemDragOver = (event: DragEvent, item: WorkspaceItem): void => {
    emit('item-drag-over', { event, item })
  }

  const handleItemDrop = (event: DragEvent, item: WorkspaceItem): void => {
    emit('item-drop', { event, item })
  }

  const handleDragEnd = (): void => {
    emit('drag-end')
  }

  const runContextMenuAction = (actionId: ContextMenuActionId): void => {
    emit('run-context-menu-action', actionId)
  }

  const commitInlineEdit = (): void => {
    emit('commit-inline-edit')
  }

  const cancelInlineEdit = (): void => {
    emit('cancel-inline-edit')
  }
</script>

<style scoped>
  .sidebar-tabs {
    display: flex;
    height: 30px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    padding: 0 8px;
  }

  .sidebar-tab {
    flex: 1;
    border: none;
    background: transparent;
    color: var(--muted);
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
    border-bottom: 2px solid transparent;
    transition:
      color 0.15s,
      border-color 0.15s;
  }

  .sidebar-tab:hover {
    color: var(--text);
  }

  .sidebar-tab.active {
    color: var(--text);
    border-bottom-color: var(--accent);
  }

  .outline-scroll {
    padding-top: 8px;
  }

  .outline-item {
    min-height: 24px;
    margin-bottom: 1px;
  }
</style>

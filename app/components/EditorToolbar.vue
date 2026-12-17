<template>
  <div class="tb-bar">
    <div v-if="showEditor" class="tools">
      <button class="tool wide" title="Open file (Ctrl+O)" @click="actions.importMarkdownFile">
        <PhFolderOpen :size="18" />
      </button>
      <button class="tool wide" title="Save (Ctrl+S)" @click="actions.saveContent">
        <PhFloppyDisk :size="18" />
      </button>
      <span class="divider wide" />
      <HeadingPicker class="optional" :actions="actions" />
      <button class="tool" title="Bold (Ctrl+B)" @click="actions.insertFormat('**', '**')">
        <PhTextB :size="17" weight="bold" />
      </button>
      <button class="tool" title="Italic (Ctrl+I)" @click="actions.insertFormat('*', '*')">
        <PhTextItalic :size="17" />
      </button>
      <button class="tool optional" title="Strikethrough" @click="actions.insertFormat('~~', '~~')">
        <PhTextStrikethrough :size="17" />
      </button>
      <button class="tool" title="Link (Ctrl+K)" @click="actions.insertLink">
        <PhLink :size="17" />
      </button>
      <span class="divider optional" />
      <button class="tool list" title="Bullet list" @click="actions.insertList('-')">
        <PhListBullets :size="18" />
      </button>
      <button class="tool wide" title="Numbered list" @click="actions.insertList('1.')">
        <PhListNumbers :size="18" />
      </button>
      <button
        class="tool optional"
        title="Task list (Ctrl+Shift+L)"
        @click="actions.insertTaskList"
      >
        <PhListChecks :size="18" />
      </button>
      <button class="tool wide" title="Inline code" @click="actions.insertFormat('`', '`')">
        <PhCode :size="18" />
      </button>
      <EmojiPicker class="emoji" :actions="actions" />
      <span class="divider optional" />
      <button class="tool insert" @click="open('Insert')">
        <PhPlus :size="15" />
        Insert
      </button>
    </div>
    <button v-else class="tool" @click="emit('help')">
      <PhQuestion :size="17" />
      Reference
    </button>
    <div class="modes" role="group" aria-label="View">
      <button
        v-for="mode in modes"
        :key="mode"
        :aria-pressed="currentMode === mode"
        @click="emit('mode', mode)"
      >
        {{ mode.charAt(0).toUpperCase() + mode.slice(1) }}
      </button>
    </div>
    <button class="tool optional" title="Focus mode" @click="emit('focus')">
      <PhCornersOut :size="18" />
    </button>
  </div>

  <div
    v-if="panel"
    v-dialog-focus
    class="palette-overlay"
    role="dialog"
    :aria-label="panel"
    aria-modal="true"
    @click.self="close"
    @keydown.esc.stop.prevent="close"
  >
    <div class="palette">
      <div class="panel-title">
        {{ panel }}
        <button aria-label="Close" class="tool" @click="close"><PhX :size="16" /></button>
      </div>
      <div v-if="panel === 'Commands'" class="command-query">
        <PhMagnifyingGlass :size="18" />
        <input
          v-model="query"
          placeholder="Search commands"
          aria-label="Search commands"
          @input="selected = 0"
          @keydown.down.prevent="move(1)"
          @keydown.up.prevent="move(-1)"
          @keydown.enter.prevent="run(selected)"
        />
      </div>
      <div ref="results" class="command-list">
        <button
          v-for="(cmd, i) in filtered"
          :key="cmd.label"
          :class="{ chosen: i === selected && panel === 'Commands', danger: cmd.danger }"
          @click="run(i)"
        >
          <component :is="cmd.icon" :size="18" />
          {{ cmd.label }}
          <kbd v-if="cmd.key">{{ cmd.key }}</kbd>
        </button>
        <p v-if="!filtered.length" class="p-4 text-sm">No matching commands</p>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
  import { computed, ref, nextTick, type Component } from 'vue'
  import {
    PhFolderOpen,
    PhFloppyDisk,
    PhTextB,
    PhTextItalic,
    PhTextStrikethrough,
    PhLink,
    PhListBullets,
    PhListNumbers,
    PhListChecks,
    PhCode,
    PhPlus,
    PhCornersOut,
    PhQuestion,
    PhX,
    PhMagnifyingGlass,
    PhGraph,
    PhSigma,
    PhTable,
    PhImage,
    PhQuotes,
    PhMinus,
    PhTextSuperscript,
    PhTextSubscript,
    PhHighlighter,
    PhAsterisk,
    PhDownloadSimple,
    PhPrinter,
    PhTrash,
    PhMoon,
    PhSidebarSimple,
    PhTextH,
  } from '@phosphor-icons/vue'
  import type { EditorActions } from '../composables/useEditorActions'
  import { vDialogFocus } from '../utils/dialogFocus'
  type Mode = 'write' | 'split' | 'preview'
  type Panel = 'Commands' | 'Export' | 'Insert'
  interface Command {
    label: string
    icon: Component
    run: () => void
    key?: string
    danger?: boolean
  }
  const props = defineProps<{
    actions: EditorActions
    showEditor: boolean
    showPreview: boolean
    compact: boolean
    autosave: boolean
  }>()
  const emit = defineEmits<{
    mode: [value: Mode]
    focus: []
    help: []
    saveAs: []
    clear: []
    theme: []
    autosave: []
    sidebar: []
  }>()
  const a = props.actions
  const modes = computed<Mode[]>(() =>
    props.compact ? ['write', 'preview'] : ['write', 'split', 'preview']
  )
  const currentMode = computed(() =>
    props.showEditor ? (props.showPreview ? 'split' : 'write') : 'preview'
  )
  const panel = ref<Panel | null>(null)
  const results = ref<HTMLElement | null>(null)
  const query = ref('')
  const selected = ref(0)
  const open = (value: Panel) => {
    query.value = ''
    selected.value = 0
    panel.value = value
  }
  const close = () => {
    panel.value = null
  }
  defineExpose({ open, close })
  const insert: Command[] = [
    {
      label: 'Mermaid diagram',
      icon: PhGraph,
      run: () => a.insertFormat('\n```mermaid\n', '\n```\n'),
    },
    { label: 'LaTeX math', icon: PhSigma, run: () => a.insertFormat('\n$$\n', '\n$$\n') },
    {
      label: 'Table',
      icon: PhTable,
      run: () => a.insertFormat('\n| Column 1 | Column 2 |\n| --- | --- |\n| ', ' |  |\n'),
    },
    { label: 'Image', icon: PhImage, key: 'Ctrl+Shift+M', run: () => a.insertFormat('![](', ')') },
    { label: 'Code block', icon: PhCode, run: a.insertCodeBlock },
    { label: 'Blockquote', icon: PhQuotes, run: a.insertBlockquote },
    { label: 'Task list', icon: PhListChecks, run: a.insertTaskList },
    { label: 'Numbered list', icon: PhListNumbers, run: () => a.insertList('1.') },
    { label: 'Horizontal rule', icon: PhMinus, run: () => a.insertFormat('\n\n---\n\n', '') },
    { label: 'Footnote', icon: PhAsterisk, run: a.insertFootnote },
    { label: 'Highlight', icon: PhHighlighter, run: a.insertHighlight },
    { label: 'Subscript', icon: PhTextSubscript, run: a.insertSubscript },
    { label: 'Superscript', icon: PhTextSuperscript, run: a.insertSuperscript },
    { label: 'Strikethrough', icon: PhTextStrikethrough, run: () => a.insertFormat('~~', '~~') },
    { label: 'Heading', icon: PhTextH, run: () => a.insertHeading(2) },
  ]
  const downloads: Command[] = [
    { label: 'Download Markdown', icon: PhDownloadSimple, run: a.exportMarkdownFile },
    { label: 'Save As…', icon: PhFloppyDisk, key: 'Ctrl+Shift+S', run: () => emit('saveAs') },
    { label: 'Export to PDF', icon: PhPrinter, run: a.exportPdf },
  ]
  const filtered = computed(() => {
    if (panel.value === 'Insert') return insert
    if (panel.value === 'Export') return downloads
    const commands: Command[] = [
      { label: 'Open Markdown', icon: PhFolderOpen, key: 'Ctrl+O', run: a.importMarkdownFile },
      { label: 'Save', icon: PhFloppyDisk, key: 'Ctrl+S', run: a.saveContent },
      { label: 'Focus mode', icon: PhCornersOut, run: () => emit('focus') },
      { label: 'Toggle workspace', icon: PhSidebarSimple, run: () => emit('sidebar') },
      { label: 'Switch theme', icon: PhMoon, run: () => emit('theme') },
      {
        label: props.autosave ? 'Disable autosave' : 'Enable autosave',
        icon: PhFloppyDisk,
        run: () => emit('autosave'),
      },
      { label: 'Quick reference', icon: PhQuestion, run: () => emit('help') },
      ...downloads,
      ...insert,
      { label: 'Clear workspace data', icon: PhTrash, danger: true, run: () => emit('clear') },
    ]
    return commands.filter((c) => c.label.toLowerCase().includes(query.value.trim().toLowerCase()))
  })
  function move(step: number) {
    const count = filtered.value.length
    if (!count) return
    selected.value = (selected.value + step + count) % count
    results.value?.children[selected.value]?.scrollIntoView({ block: 'nearest' })
  }
  async function run(index: number) {
    const cmd = filtered.value[index]
    if (!cmd) return
    close()
    if (insert.includes(cmd) && !props.showEditor) emit('mode', 'write')
    await nextTick()
    cmd.run()
  }
</script>
<style scoped>
  .tb-bar,
  .tools,
  .modes,
  .panel-title,
  .command-query,
  .command-list button {
    display: flex;
    align-items: center;
  }
  .tb-bar {
    height: 46px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    padding: 0 12px;
    gap: 8px;
    flex-shrink: 0;
  }
  .tools {
    gap: 2px;
  }
  .divider {
    height: 17px;
    border-left: 1px solid var(--border);
    margin: 0 6px;
  }
  .modes {
    margin-left: auto;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 2px;
    gap: 2px;
  }
  .modes button {
    font-size: 12px;
    line-height: 25px;
    color: var(--dim);
    padding: 0 12px;
    border-radius: 5px;
    text-transform: capitalize;
    font-weight: 600;
  }
  .modes button[aria-pressed='true'] {
    color: var(--accent);
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 1px var(--accent-strong);
  }
  .palette-overlay {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: var(--overlay-bg);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: clamp(12px, 12dvh, 120px) 12px 12px;
  }
  .palette {
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: 0 18px 60px #0004;
    border-radius: 12px;
    width: min(460px, 100%);
    max-height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .panel-title {
    justify-content: space-between;
    padding: 10px 10px 10px 18px;
    font-weight: 600;
    border-bottom: 1px solid var(--border);
  }
  .command-query {
    margin: 12px 12px 0;
    gap: 8px;
    padding: 8px 12px;
    border: 1px solid var(--accent);
    border-radius: 6px;
    background: var(--bg);
  }
  .command-query input {
    flex: 1;
    min-width: 0;
    background: transparent;
    outline: none;
  }
  .command-list {
    overflow: auto;
    padding: 8px;
  }
  .command-list button {
    width: 100%;
    padding: 10px 12px;
    text-align: left;
    gap: 12px;
    font-size: 14px;
    border-radius: 6px;
  }
  .chosen,
  .command-list button:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .command-list kbd {
    margin-left: auto;
    color: var(--dim);
    font-size: 12px;
  }
  .danger {
    color: var(--danger);
  }
  @media (max-width: 850px) {
    .wide {
      display: none;
    }
    .divider {
      margin: 0 2px;
    }
  }
  @media (max-width: 640px) {
    .optional {
      display: none;
    }
    .tools {
      gap: 0;
    }
    .tb-bar {
      padding: 0 6px;
      gap: 0;
    }
    .modes button {
      padding: 0 7px;
      line-height: 29px;
    }
    .tool {
      padding: 0 7px;
    }
    .insert {
      gap: 2px;
    }
  }
  @media (max-width: 379px) {
    .emoji {
      display: none;
    }
  }
  @media (max-width: 365px) {
    .list {
      display: none;
    }
  }
</style>

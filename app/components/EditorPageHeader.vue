<template>
  <header class="editor-header" :data-theme="theme">
    <NuxtLink to="/" class="editor-logo" aria-label="MerMDitor home">
      <img src="../assets/images/logo.png" alt="" />
      <span>merMDitor</span>
    </NuxtLink>
    <div class="editor-header-sep" />
    <button
      id="workspace-toggle"
      class="tool"
      :aria-expanded="sidebar"
      :aria-controls="sidebar ? 'workspace-pane' : undefined"
      :aria-label="workspaceLabel"
      :title="workspaceLabel"
      @click="$emit('sidebar')"
    >
      <PhSidebarSimple :size="19" />
    </button>
    <strong class="file-name" :title="filename">{{ filename }}</strong>
    <button
      class="save-state tool"
      :class="{ failed: saveError }"
      :title="autosave ? 'Disable autosave' : 'Enable autosave in this browser'"
      :aria-label="autosave ? 'Autosave on' : 'Autosave off'"
      @click="$emit('autosave')"
    >
      <span
        class="editor-file-dot"
        :class="{ saved: autosave && !dirty && !saveError, pending: dirty || saveError }"
      />
      <span role="status">
        {{
          saveError
            ? 'Save failed'
            : dirty
              ? autosave
                ? 'Saving…'
                : 'Unsaved'
              : autosave
                ? 'Saved locally'
                : 'Autosave off'
        }}
      </span>
    </button>
    <div class="editor-header-spacer" />
    <nav class="editor-header-nav">
      <NuxtLink to="/guide">Guide</NuxtLink>
      <NuxtLink to="/feedback">Feedback</NuxtLink>
    </nav>
    <button
      class="tool theme"
      :title="theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
      @click="$emit('theme')"
    >
      <PhSun v-if="theme === 'dark'" :size="18" />
      <PhMoon v-else :size="18" />
    </button>
    <button class="tool export" title="Export" @click="$emit('export')">
      <PhDownloadSimple :size="17" />
      <span>Export</span>
      <PhCaretDown :size="12" />
    </button>
    <button class="tool" title="Commands and settings (Ctrl+Shift+K)" @click="$emit('commands')">
      <PhDotsThree :size="22" weight="bold" />
    </button>
  </header>
</template>
<script setup lang="ts">
  import {
    PhSidebarSimple,
    PhMoon,
    PhSun,
    PhDownloadSimple,
    PhCaretDown,
    PhDotsThree,
  } from '@phosphor-icons/vue'
  const props = defineProps<{
    compact: boolean
    sidebar: boolean
    filename: string
    autosave: boolean
    dirty: boolean
    saveError: boolean
    theme: string
  }>()
  const workspaceLabel = computed(() => {
    if (props.compact) return props.sidebar ? 'Hide files' : 'Show files'
    return 'Toggle workspace'
  })
  defineEmits(['sidebar', 'autosave', 'theme', 'export', 'commands'])
</script>
<style scoped>
  .editor-header {
    gap: 8px;
  }
  .file-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
    font-weight: 600;
  }
  .save-state {
    font-size: 12px;
    white-space: nowrap;
    gap: 6px;
    color: var(--dim);
  }
  .pending {
    background: var(--orange);
  }
  .failed {
    color: var(--danger);
  }
  .export {
    background: var(--accent);
    color: var(--bg);
    font-weight: 600;
    padding: 0 12px;
  }
  .export:hover {
    background: var(--accent);
    filter: brightness(1.1);
  }
  .editor-header[data-theme='light'] .export {
    color: white;
  }
  @media (max-width: 850px) {
    .editor-header-nav,
    .editor-header-sep,
    .editor-logo span {
      display: none;
    }
  }
  @media (max-width: 620px) {
    .editor-header {
      padding: 0 8px;
      gap: 2px;
    }
    .editor-logo,
    .theme,
    .export span,
    .export > svg:last-child {
      display: none;
    }
    .export {
      padding: 0 9px;
    }
    .save-state {
      font-size: 11px;
      padding: 0 5px;
    }
  }
</style>

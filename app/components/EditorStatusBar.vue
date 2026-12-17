<template>
  <div class="editor-status">
    <span class="editor-status-item truncate" :title="activeFilePath">{{ activeFilePath }}</span>
    <div class="editor-status-group">
      <span v-if="lastSaved" class="editor-status-saved">Saved {{ lastSaved }}</span>
      <span class="editor-status-item">{{ cursorInfo }}</span>
      <span class="editor-status-item">
        {{ wordCount }} {{ wordCount === 1 ? 'word' : 'words' }}
        <span class="hidden sm:inline">· {{ charCount }} chars</span>
      </span>
    </div>
  </div>
</template>
<script setup lang="ts">
  defineProps<{
    lastSaved: string
    wordCount: number
    charCount: number
    activeFilePath: string
    cursorInfo: string
  }>()
</script>
<style scoped>
  .editor-status {
    gap: 14px;
    height: 28px;
  }
  .editor-status-group {
    white-space: nowrap;
  }
  @media (max-width: 620px) {
    .editor-status {
      padding: 0 8px;
    }
    .editor-status-saved {
      display: none;
    }
    .editor-status-group {
      gap: 8px;
    }
  }
</style>

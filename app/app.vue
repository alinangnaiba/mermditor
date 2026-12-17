<template>
  <Analytics />
  <SpeedInsights />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
  import { SpeedInsights } from '@vercel/speed-insights/vue'
  import { Analytics } from '@vercel/analytics/nuxt'

  onMounted(() => {
    // Remove previews left by older releases, including when autosave was off.
    try {
      localStorage.removeItem('mermditor-print-content')
    } catch {
      // Storage can be disabled.
    }
  })
</script>

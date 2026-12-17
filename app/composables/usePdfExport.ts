import { useRouter } from 'vue-router'

export const usePdfExport = () => {
  const router = useRouter()

  const exportToPdf = (markdown: string) => {
    if (!import.meta.client) return
    const preview = window.open(router.resolve('/print-preview').href, '_blank')
    if (!preview) {
      alert('Allow pop-ups to open print preview.')
      return
    }

    // Each preview receives its own document once, without writing it to browser storage.
    const send = (event: MessageEvent) => {
      if (
        event.origin !== location.origin ||
        event.source !== preview ||
        event.data !== 'print-ready'
      )
        return
      cleanup()
      preview.postMessage({ type: 'print-document', markdown }, location.origin)
    }
    const cleanup = () => {
      window.removeEventListener('message', send)
      clearTimeout(timer)
    }
    const timer = setTimeout(cleanup, 60000)
    window.addEventListener('message', send)
  }

  return { exportToPdf }
}

import { ref } from 'vue'
import type { WorkspaceData } from '../utils/workspace'
import { salvageWorkspaceData } from '../utils/storageParsers'
import { logError } from '../../utils/logging'

export const WORKSPACE_STORAGE_KEY = 'mermditor-workspace'
export const WORKSPACE_BACKUP_PREFIX = 'mermditor-workspace-corrupt-'
export const LEGACY_CONTENT_STORAGE_KEY = 'mermditor-content'
export const AUTOSAVE_STORAGE_KEY = 'mermditor-autosave'
export const RECENT_EMOJIS_STORAGE_KEY = 'mermditor-recent-emojis'
export const AUTOSAVE_INTERVAL_MS = 750

export interface WorkspaceRecovery {
  status: 'salvaged' | 'unrecoverable'
  droppedItems: string[]
  backupKey: string | null
}

interface WorkspaceSnapshot {
  workspace: WorkspaceData | null
  legacyContent: string
  recovery: WorkspaceRecovery | null
}

export const useEditorPersistence = () => {
  const autosave = ref(false)
  const dirtyFiles = ref(new Set<string>())
  const saveError = ref(false)
  const lastSaved = ref('')
  const pendingAutosaveValue = ref<boolean | null>(null)
  const confirmAutosaveOn = ref(false)
  const confirmAutosaveOff = ref(false)
  const confirmClearData = ref(false)

  let saveTimeout: ReturnType<typeof setTimeout> | null = null

  const listWorkspaceBackups = (): string[] => {
    try {
      return Object.keys(localStorage)
        .filter((key) => key.startsWith(WORKSPACE_BACKUP_PREFIX))
        .sort()
        .reverse()
    } catch (error) {
      logError('persistence.listWorkspaceBackups', error)
      return []
    }
  }

  const pruneWorkspaceBackups = (): void => {
    try {
      listWorkspaceBackups()
        .slice(3)
        .forEach((key) => localStorage.removeItem(key))
    } catch (error) {
      logError('persistence.pruneWorkspaceBackups', error)
    }
  }

  const backupCorruptWorkspace = (rawValue: string): string | null => {
    const backupKey = `${WORKSPACE_BACKUP_PREFIX}${Date.now()}`

    try {
      localStorage.setItem(backupKey, rawValue)
    } catch (error) {
      logError('persistence.backupCorruptWorkspace', error)
      return null
    }

    pruneWorkspaceBackups()
    return backupKey
  }

  const downloadWorkspaceBackup = (key: string): void => {
    try {
      const backup = localStorage.getItem(key)
      if (backup === null) return

      const timestamp = key.replace(WORKSPACE_BACKUP_PREFIX, '') || Date.now().toString()
      const blob = new Blob([backup], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)

      const link = document.createElement('a')
      link.href = url
      link.download = `mermditor-workspace-backup-${timestamp}.json`
      link.click()

      URL.revokeObjectURL(url)
    } catch (error) {
      logError('persistence.downloadWorkspaceBackup', error, { key })
    }
  }

  const loadWorkspaceSnapshot = (): WorkspaceSnapshot => {
    let legacyContent = ''
    try {
      legacyContent = localStorage.getItem(LEGACY_CONTENT_STORAGE_KEY) ?? ''
      const savedWorkspace = localStorage.getItem(WORKSPACE_STORAGE_KEY)
      if (!savedWorkspace) {
        return {
          workspace: null,
          legacyContent,
          recovery: null,
        }
      }

      const salvageResult = salvageWorkspaceData(savedWorkspace)

      if (salvageResult.status === 'ok') {
        return {
          workspace: salvageResult.workspace,
          legacyContent,
          recovery: null,
        }
      }

      const backupKey = backupCorruptWorkspace(savedWorkspace)

      if (salvageResult.status === 'unrecoverable' && backupKey !== null) {
        localStorage.removeItem(WORKSPACE_STORAGE_KEY)
      }

      if (salvageResult.status === 'salvaged' && backupKey !== null && salvageResult.workspace) {
        try {
          localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(salvageResult.workspace))
        } catch (error) {
          logError('persistence.writeSalvagedWorkspace', error)
        }
      }

      return {
        workspace: salvageResult.workspace,
        legacyContent,
        recovery: {
          status: salvageResult.status,
          droppedItems: salvageResult.droppedItems,
          backupKey,
        },
      }
    } catch (error) {
      logError('persistence.loadWorkspaceSnapshot', error)
      return { workspace: null, legacyContent, recovery: null }
    }
  }

  const loadSettings = (): void => {
    try {
      const savedAutosave = localStorage.getItem(AUTOSAVE_STORAGE_KEY)
      if (savedAutosave !== null) {
        autosave.value = savedAutosave === 'true'
      }
    } catch (error) {
      logError('persistence.loadSettings', error)
    }
  }

  const persistWorkspace = (workspace: WorkspaceData, content: string): void => {
    try {
      if (!autosave.value) return

      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace))
      localStorage.setItem(LEGACY_CONTENT_STORAGE_KEY, content)
      localStorage.setItem(AUTOSAVE_STORAGE_KEY, autosave.value.toString())
      dirtyFiles.value.clear()
      saveError.value = false
      cleanup()
      lastSaved.value = new Date().toLocaleTimeString()
    } catch (error) {
      saveError.value = true
      lastSaved.value = ''
      logError('persistence.persistWorkspace', error, {
        activeFileId: workspace.activeFileId,
      })
    }
  }

  const persistWorkspaceIfEnabled = (workspace: WorkspaceData, content: string): void => {
    if (autosave.value) {
      persistWorkspace(workspace, content)
    }
  }

  const scheduleAutosave = (onSave: () => void): void => {
    if (!autosave.value) return

    // Bound the delay even while the user types continuously.
    if (saveTimeout) return
    saveTimeout = setTimeout(() => {
      saveTimeout = null
      onSave()
    }, AUTOSAVE_INTERVAL_MS)
  }

  const removeSavedDocuments = (): void => {
    localStorage.removeItem(WORKSPACE_STORAGE_KEY)
    localStorage.removeItem(LEGACY_CONTENT_STORAGE_KEY)
    localStorage.removeItem('mermditor-print-content')
    for (const key of listWorkspaceBackups()) localStorage.removeItem(key)
  }

  const clearWorkspaceStorage = (): void => {
    try {
      removeSavedDocuments()
      localStorage.removeItem(AUTOSAVE_STORAGE_KEY)
      localStorage.removeItem(RECENT_EMOJIS_STORAGE_KEY)
    } catch {
      /* ignore storage errors */
    }
  }

  const onAutosaveToggle = (checked: boolean): void => {
    pendingAutosaveValue.value = checked
    if (checked) {
      confirmAutosaveOn.value = true
      return
    }

    confirmAutosaveOff.value = true
  }

  const cancelAutosaveChange = (): void => {
    confirmAutosaveOn.value = false
    confirmAutosaveOff.value = false
    pendingAutosaveValue.value = null
  }

  const confirmEnableAutosave = (onSave: () => void): void => {
    autosave.value = true
    confirmAutosaveOn.value = false
    pendingAutosaveValue.value = null

    try {
      localStorage.setItem(AUTOSAVE_STORAGE_KEY, 'true')
    } catch {
      /* ignore storage errors */
    }

    onSave()
  }

  const confirmDisableAutosave = (): void => {
    cleanup()
    lastSaved.value = ''
    saveError.value = false
    autosave.value = false
    confirmAutosaveOff.value = false
    pendingAutosaveValue.value = null

    try {
      localStorage.setItem(AUTOSAVE_STORAGE_KEY, 'false')
      removeSavedDocuments()
    } catch {
      /* ignore storage errors */
    }
  }

  const onClearStorageClick = (): void => {
    confirmClearData.value = true
  }

  const confirmClearDataNow = (resetState: () => void): void => {
    cleanup()
    dirtyFiles.value.clear()
    saveError.value = false
    lastSaved.value = ''
    clearWorkspaceStorage()
    autosave.value = false
    resetState()
    confirmClearData.value = false
  }

  const cleanup = (): void => {
    if (saveTimeout) {
      clearTimeout(saveTimeout)
      saveTimeout = null
    }
  }

  return {
    autosave,
    dirtyFiles,
    saveError,
    lastSaved,
    pendingAutosaveValue,
    confirmAutosaveOn,
    confirmAutosaveOff,
    confirmClearData,
    loadWorkspaceSnapshot,
    listWorkspaceBackups,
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
    confirmClearDataNow,
    cleanup,
  }
}

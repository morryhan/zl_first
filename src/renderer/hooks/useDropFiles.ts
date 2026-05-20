import { useCallback } from 'react'
import { useAppStore } from '../stores/appStore'
import type { PendingFile } from '../types'

export function useDropFiles() {
  const { addPendingFiles } = useAppStore()

  const handleDrop = useCallback(
    async (e: React.DragEvent): Promise<PendingFile[]> => {
      const paths = getDropPaths(e)
      console.log('[Drop] Detected paths:', paths)

      if (paths.length === 0) {
        console.warn('[Drop] No file paths found in drop event. files.length=',
          e.dataTransfer.files.length,
          'items.length=', e.dataTransfer.items.length)
        return []
      }

      try {
        const scanned = await window.electronAPI.scanFiles(paths)
        console.log('[Drop] Scanned files:', scanned)

        if (scanned.length === 0) {
          console.warn('[Drop] No supported files found. Supported: jpg, png, bmp, webp, pdf, doc, docx, xls, xlsx')
        }

        const newPendingFiles: PendingFile[] = scanned.map((f) => ({
          ...f,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          ocrResult: null,
          status: 'pending' as const,
          assignedStudentId: null,
        }))

        addPendingFiles(newPendingFiles)
        return newPendingFiles
      } catch (err) {
        console.error('[Drop] scanFiles IPC failed:', err)
        return []
      }
    },
    [addPendingFiles]
  )

  return { handleDrop }
}

function getDropPaths(e: React.DragEvent): string[] {
  const paths: string[] = []

  for (const file of Array.from(e.dataTransfer.files)) {
    // Primary: webUtils.getPathForFile via preload (Electron 32+ recommended)
    try {
      const p = window.electronAPI.getFilePath(file)
      if (p) {
        paths.push(p)
        continue
      }
    } catch {
      // preload may not have exposed this yet
    }

    // Fallback: File.path (works in non-sandboxed renderers)
    const legacyPath = (file as any).path as string | undefined
    if (legacyPath) {
      paths.push(legacyPath)
    }
  }

  return paths
}

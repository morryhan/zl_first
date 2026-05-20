import { useCallback } from 'react'
import { useAppStore } from '../stores/appStore'
import type { Student, DocumentFile } from '../types'

export function useStudent() {
  const { students, setStudents, studentFiles, setStudentFiles, batchDate } = useAppStore()

  const loadStudents = useCallback(async () => {
    try {
      const list = await window.electronAPI.getStudents(batchDate)
      setStudents(
        list.map((s) => ({
          id: s.id,
          name: s.name,
          batchDate: s.batch_date,
          folderPath: s.folder_path,
          createdAt: s.created_at,
        }))
      )
    } catch {
      // ignore
    }
  }, [batchDate, setStudents])

  const loadStudentFiles = useCallback(
    async (studentId: number) => {
      try {
        const list = await window.electronAPI.getStudentFiles(studentId)
        setStudentFiles(
          studentId,
          list.map((f) => ({
            id: f.id,
            studentId: f.student_id,
            originalName: f.original_name,
            normalizedName: f.normalized_name,
            docType: f.doc_type,
            filePath: f.file_path,
            recognizedBy: f.recognized_by as 'ocr' | 'manual',
            ocrConfidence: f.ocr_confidence,
            createdAt: f.created_at,
          }))
        )
      } catch {
        // ignore
      }
    },
    [setStudentFiles]
  )

  return { loadStudents, loadStudentFiles }
}

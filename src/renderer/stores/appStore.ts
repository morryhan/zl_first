import { create } from 'zustand'
import type { PendingFile, Student, DocumentFile, BatchInfo } from '../types'

interface AppState {
  // Archive base path
  archiveBasePath: string

  // Current batch date
  batchDate: string

  // Pending files (dragged in, not yet archived)
  pendingFiles: PendingFile[]

  // Students in current batch
  students: Student[]

  // Files per student (keyed by studentId)
  studentFiles: Record<number, DocumentFile[]>

  // Batch overview
  batchInfo: BatchInfo | null

  // OCR processing status
  isOcrProcessing: boolean

  // Multi-select for merge
  selectedFileIds: Set<string>

  // Actions
  setArchiveBasePath: (path: string) => void
  setBatchDate: (date: string) => void
  setPendingFiles: (files: PendingFile[]) => void
  addPendingFiles: (files: PendingFile[]) => void
  updatePendingFile: (id: string, updates: Partial<PendingFile>) => void
  removePendingFile: (id: string) => void
  setStudents: (students: Student[]) => void
  addStudent: (student: Student) => void
  setStudentFiles: (studentId: number, files: DocumentFile[]) => void
  addStudentFile: (studentId: number, file: DocumentFile) => void
  setBatchInfo: (info: BatchInfo | null) => void
  setOcrProcessing: (v: boolean) => void
  toggleFileSelection: (id: string) => void
  clearSelection: () => void
}

export const useAppStore = create<AppState>((set) => ({
  archiveBasePath: '',
  batchDate: new Date().toISOString().slice(0, 10).replace(/-/g, ''),
  pendingFiles: [],
  students: [],
  studentFiles: {},
  batchInfo: null,
  isOcrProcessing: false,
  selectedFileIds: new Set<string>(),

  setArchiveBasePath: (path) => set({ archiveBasePath: path }),
  setBatchDate: (date) => set({ batchDate: date }),
  setPendingFiles: (files) => set({ pendingFiles: files }),
  addPendingFiles: (files) =>
    set((state) => ({ pendingFiles: [...state.pendingFiles, ...files] })),
  updatePendingFile: (id, updates) =>
    set((state) => ({
      pendingFiles: state.pendingFiles.map((f) =>
        f.id === id ? { ...f, ...updates } : f
      ),
    })),
  removePendingFile: (id) =>
    set((state) => ({
      pendingFiles: state.pendingFiles.filter((f) => f.id !== id),
    })),
  setStudents: (students) => set({ students }),
  addStudent: (student) =>
    set((state) => ({ students: [...state.students, student] })),
  setStudentFiles: (studentId, files) =>
    set((state) => ({
      studentFiles: { ...state.studentFiles, [studentId]: files },
    })),
  addStudentFile: (studentId, file) =>
    set((state) => ({
      studentFiles: {
        ...state.studentFiles,
        [studentId]: [...(state.studentFiles[studentId] || []), file],
      },
    })),
  setBatchInfo: (info) => set({ batchInfo: info }),
  setOcrProcessing: (v) => set({ isOcrProcessing: v }),
  toggleFileSelection: (id) =>
    set((state) => {
      const next = new Set(state.selectedFileIds)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return { selectedFileIds: next }
    }),
  clearSelection: () => set({ selectedFileIds: new Set() }),
}))

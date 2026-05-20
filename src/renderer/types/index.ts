export interface FileInfo {
  originalPath: string
  originalName: string
  size: number
  ext: string
}

export interface Student {
  id: number
  name: string
  batchDate: string
  folderPath: string
  createdAt: string
}

export interface DocumentFile {
  id: number
  studentId: number
  originalName: string
  normalizedName: string
  docType: string
  filePath: string
  recognizedBy: 'ocr' | 'manual'
  ocrConfidence: number
  createdAt: string
}

export interface ArchiveProgress {
  current: number
  total: number
  fileName: string
  status: 'processing' | 'done' | 'error'
}

export interface OcrResult {
  studentName: string | null
  docType: string | null
  confidence: number
  rawText: string
}

export interface PendingFile extends FileInfo {
  id: string
  ocrResult: OcrResult | null
  status: 'pending' | 'recognized' | 'archived' | 'error'
  assignedStudentId: number | null
}

export interface BatchInfo {
  date: string
  studentCount: number
  totalFiles: number
  archivePath: string
}

declare global {
  interface Window {
    electronAPI: {
      getFilePath: (file: File) => string
      connectDatabase: (archivePath: string) => Promise<string>
      scanFiles: (paths: string[]) => Promise<FileInfo[]>
      archiveFile: (file: FileInfo, student: Student, docType?: string) => Promise<DocumentFile>
      createStudent: (name: string, batchDate: string) => Promise<Student>
      getStudents: (batchDate: string) => Promise<Student[]>
      getStudentFiles: (studentId: number) => Promise<DocumentFile[]>
      updateDocumentType: (fileId: number, docType: string) => Promise<DocumentFile>
      readFileAsBase64: (path: string) => Promise<string>
      saveTempFile: (base64Data: string, fileName: string) => Promise<string>
      getArchiveBasePath: () => Promise<string>
      setArchiveBasePath: (path: string) => Promise<void>
      selectDirectory: () => Promise<string | null>
      onArchiveProgress: (callback: (progress: ArchiveProgress) => void) => () => void
    }
  }
}

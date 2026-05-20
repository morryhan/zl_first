import { contextBridge, ipcRenderer, webUtils } from 'electron'

const api = {
  getFilePath: (file: File): string => {
    try {
      return webUtils.getPathForFile(file)
    } catch {
      return (file as any).path || ''
    }
  },

  connectDatabase: (archivePath: string) =>
    ipcRenderer.invoke('db:connect', archivePath),

  scanFiles: (paths: string[]) =>
    ipcRenderer.invoke('file:scan', paths),

  archiveFile: (file: FileInfo, student: Student, docType?: string) =>
    ipcRenderer.invoke('file:archive', file, student, docType),

  createStudent: (name: string, batchDate: string) =>
    ipcRenderer.invoke('db:createStudent', name, batchDate),

  getStudents: (batchDate: string) =>
    ipcRenderer.invoke('db:getStudents', batchDate),

  getStudentFiles: (studentId: number) =>
    ipcRenderer.invoke('db:getStudentFiles', studentId),

  updateDocumentType: (fileId: number, docType: string) =>
    ipcRenderer.invoke('db:updateDocumentType', fileId, docType),

  readFileAsBase64: (path: string) =>
    ipcRenderer.invoke('file:readAsBase64', path),

  saveTempFile: (base64Data: string, fileName: string) =>
    ipcRenderer.invoke('file:saveTempFile', base64Data, fileName),

  getArchiveBasePath: () =>
    ipcRenderer.invoke('config:getArchiveBasePath'),

  setArchiveBasePath: (path: string) =>
    ipcRenderer.invoke('config:setArchiveBasePath', path),

  selectDirectory: () =>
    ipcRenderer.invoke('dialog:selectDirectory'),
}

contextBridge.exposeInMainWorld('electronAPI', api)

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

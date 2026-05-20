import { ipcMain, dialog, BrowserWindow } from 'electron'
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import { scanFiles, ScannedFile } from '../utils/scanner'
import { normalizeFileName, buildArchivePath } from '../utils/namer'
import { connectDatabase, isConnected, closeDatabase } from '../db/connection'
import {
  createStudent,
  getStudentsByBatch,
  getDocumentsByStudent,
  insertDocument,
  updateDocumentType,
  getConfig,
  setConfig,
  DocumentRow,
  StudentRow,
} from '../db/repository'

function toCamelDocument(row: DocumentRow) {
  return {
    id: row.id,
    studentId: row.student_id,
    originalName: row.original_name,
    normalizedName: row.normalized_name,
    docType: row.doc_type,
    filePath: row.file_path,
    recognizedBy: row.recognized_by,
    ocrConfidence: row.ocr_confidence,
    createdAt: row.created_at,
  }
}

function toCamelStudent(row: StudentRow) {
  return {
    id: row.id,
    name: row.name,
    batchDate: row.batch_date,
    folderPath: row.folder_path,
    createdAt: row.created_at,
  }
}

export function registerFileHandlers(): void {
  ipcMain.handle('db:connect', async (_event, archivePath: string) => {
    closeDatabase()
    await connectDatabase(archivePath)
    setConfig('archiveBasePath', archivePath)
    return archivePath
  })

  ipcMain.handle('file:scan', (_event, paths: string[]) => {
    return scanFiles(paths)
  })

  ipcMain.handle(
    'file:archive',
    (
      _event,
      file: ScannedFile,
      student: { id: number; name: string; batchDate: string },
      docType?: string
    ) => {
      const basePath = getConfig('archiveBasePath') || ''
      if (!basePath) throw new Error('请先设置归档目录')

      const resolvedDocType = docType || '其他'
      const archivePath = buildArchivePath(basePath, student.batchDate, student.name)
      if (!existsSync(archivePath)) {
        mkdirSync(archivePath, { recursive: true })
      }

      const normalizedName = normalizeFileName(student.name, resolvedDocType, file.ext)
      const destPath = join(archivePath, normalizedName)

      copyFileSync(file.originalPath, destPath)
      console.log('[Archive] Copied:', file.originalPath, '→', destPath)

      const row = insertDocument({
        studentId: student.id,
        originalName: file.originalName,
        normalizedName,
        docType: resolvedDocType,
        filePath: destPath,
        recognizedBy: 'manual',
        ocrConfidence: 0,
      })
      return toCamelDocument(row)
    }
  )

  ipcMain.handle('file:readAsBase64', (_event, path: string) => {
    const { readFileSync } = require('fs')
    const buf = readFileSync(path)
    return buf.toString('base64')
  })

  ipcMain.handle('file:saveTempFile', (_event, base64Data: string, fileName: string) => {
    const basePath = getConfig('archiveBasePath') || ''
    if (!basePath) throw new Error('请先设置归档目录')
    const tempDir = join(basePath, '.temp')
    if (!existsSync(tempDir)) {
      mkdirSync(tempDir, { recursive: true })
    }
    const tempPath = join(tempDir, `merged_${Date.now()}_${fileName}`)
    const buffer = Buffer.from(base64Data, 'base64')
    writeFileSync(tempPath, buffer)
    return tempPath
  })

  ipcMain.handle('db:createStudent', (_event, name: string, batchDate: string) => {
    const basePath = getConfig('archiveBasePath') || ''
    const folderPath = buildArchivePath(basePath, batchDate, name)
    const row = createStudent(name, batchDate, folderPath)
    return toCamelStudent(row)
  })

  ipcMain.handle('db:getStudents', (_event, batchDate: string) => {
    const rows = getStudentsByBatch(batchDate)
    return rows.map(toCamelStudent)
  })

  ipcMain.handle('db:getStudentFiles', (_event, studentId: number) => {
    const rows = getDocumentsByStudent(studentId)
    return rows.map(toCamelDocument)
  })

  ipcMain.handle('db:updateDocumentType', (_event, fileId: number, docType: string) => {
    const row = updateDocumentType(fileId, docType)
    return toCamelDocument(row)
  })

  ipcMain.handle('config:getArchiveBasePath', () => {
    return getConfig('archiveBasePath') || ''
  })

  ipcMain.handle('config:setArchiveBasePath', async (_event, path: string) => {
    closeDatabase()
    await connectDatabase(path)
    setConfig('archiveBasePath', path)
  })

  ipcMain.handle('dialog:selectDirectory', async () => {
    const win = BrowserWindow.getFocusedWindow()
    if (!win) return null
    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })
}

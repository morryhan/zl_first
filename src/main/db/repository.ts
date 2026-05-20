import { getDb, persist, isConnected } from './connection'

export interface StudentRow {
  id: number
  name: string
  batch_date: string
  folder_path: string
  created_at: string
}

export interface DocumentRow {
  id: number
  student_id: number
  original_name: string
  normalized_name: string
  doc_type: string
  file_path: string
  recognized_by: string
  ocr_confidence: number
  created_at: string
}

function queryOne<T>(sql: string, params: any[] = []): T | undefined {
  if (!isConnected()) return undefined
  const db = getDb()
  const stmt = db.prepare(sql)
  stmt.bind(params)
  if (stmt.step()) {
    const cols = stmt.getColumnNames()
    const vals = stmt.get()
    stmt.free()
    const row: any = {}
    cols.forEach((col, i) => {
      row[col] = vals[i]
    })
    return row as T
  }
  stmt.free()
  return undefined
}

function queryAll<T>(sql: string, params: any[] = []): T[] {
  if (!isConnected()) return []
  const db = getDb()
  const stmt = db.prepare(sql)
  stmt.bind(params)
  const results: T[] = []
  const cols = stmt.getColumnNames()
  while (stmt.step()) {
    const vals = stmt.get()
    const row: any = {}
    cols.forEach((col, i) => {
      row[col] = vals[i]
    })
    results.push(row as T)
  }
  stmt.free()
  return results
}

function execute(sql: string, params: any[] = []): number {
  if (!isConnected()) return 0
  const db = getDb()
  db.run(sql, params)
  // Get last inserted row id
  const result = db.exec('SELECT last_insert_rowid() as id')
  const id = result[0]?.values[0][0] as number
  persist()
  return id
}

export function createStudent(name: string, batchDate: string, folderPath: string): StudentRow {
  const id = execute(
    'INSERT INTO students (name, batch_date, folder_path) VALUES (?, ?, ?)',
    [name, batchDate, folderPath]
  )
  return queryOne<StudentRow>('SELECT * FROM students WHERE id = ?', [id])!
}

export function getStudentsByBatch(batchDate: string): StudentRow[] {
  return queryAll<StudentRow>(
    'SELECT * FROM students WHERE batch_date = ? ORDER BY id DESC',
    [batchDate]
  )
}

export function getAllStudents(): StudentRow[] {
  return queryAll<StudentRow>('SELECT * FROM students ORDER BY batch_date DESC, name')
}

export function insertDocument(doc: {
  studentId: number
  originalName: string
  normalizedName: string
  docType: string
  filePath: string
  recognizedBy: string
  ocrConfidence: number
}): DocumentRow {
  const id = execute(
    `INSERT INTO documents (student_id, original_name, normalized_name, doc_type, file_path, recognized_by, ocr_confidence)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      doc.studentId,
      doc.originalName,
      doc.normalizedName,
      doc.docType,
      doc.filePath,
      doc.recognizedBy,
      doc.ocrConfidence,
    ]
  )
  return queryOne<DocumentRow>('SELECT * FROM documents WHERE id = ?', [id])!
}

export function getDocumentsByStudent(studentId: number): DocumentRow[] {
  return queryAll<DocumentRow>(
    'SELECT * FROM documents WHERE student_id = ? ORDER BY doc_type',
    [studentId]
  )
}

export function updateDocumentType(id: number, docType: string): DocumentRow {
  execute('UPDATE documents SET doc_type = ? WHERE id = ?', [docType, id])
  return queryOne<DocumentRow>('SELECT * FROM documents WHERE id = ?', [id])!
}

export function getConfig(key: string): string | undefined {
  const row = queryOne<{ value: string }>('SELECT value FROM config WHERE key = ?', [key])
  return row?.value
}

export function setConfig(key: string, value: string): void {
  execute('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)', [key, value])
}

export function getBatchStats(batchDate: string): { studentCount: number; totalFiles: number } {
  const db = getDb()
  const studentCount = queryOne<{ count: number }>(
    'SELECT COUNT(*) as count FROM students WHERE batch_date = ?',
    [batchDate]
  )?.count || 0

  const totalFiles = queryOne<{ count: number }>(
    `SELECT COUNT(*) as count FROM documents d
     JOIN students s ON d.student_id = s.id
     WHERE s.batch_date = ?`,
    [batchDate]
  )?.count || 0

  return { studentCount, totalFiles }
}

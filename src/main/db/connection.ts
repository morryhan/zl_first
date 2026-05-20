import initSqlJs, { Database as SqlJsDatabase } from 'sql.js'
import { join } from 'path'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'

let db: SqlJsDatabase
let dbPath: string
let SQL: any = null

export async function initSql(): Promise<void> {
  if (!SQL) {
    SQL = await initSqlJs()
  }
}

export async function connectDatabase(archiveBasePath: string): Promise<void> {
  await initSql()

  if (!archiveBasePath) {
    throw new Error('Archive base path is required')
  }

  if (!existsSync(archiveBasePath)) {
    mkdirSync(archiveBasePath, { recursive: true })
  }

  dbPath = join(archiveBasePath, '.drone-manager.db')

  if (existsSync(dbPath)) {
    const buffer = readFileSync(dbPath)
    db = new SQL.Database(buffer)
  } else {
    db = new SQL.Database()
  }

  db.run('PRAGMA foreign_keys = ON')

  db.run(`
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      batch_date TEXT NOT NULL,
      folder_path TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      original_name TEXT NOT NULL,
      normalized_name TEXT NOT NULL,
      doc_type TEXT DEFAULT '',
      file_path TEXT NOT NULL,
      recognized_by TEXT DEFAULT 'manual',
      ocr_confidence REAL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `)

  db.run("INSERT OR IGNORE INTO config (key, value) VALUES ('archiveBasePath', ?)", [archiveBasePath])

  persist()
}

export function getDb(): SqlJsDatabase {
  if (!db) throw new Error('Database not connected. Set archive path first.')
  return db
}

export function isConnected(): boolean {
  return !!db
}

export function persist(): void {
  if (!db || !dbPath) return
  const data = db.export()
  const buffer = Buffer.from(data)
  writeFileSync(dbPath, buffer)
}

export function closeDatabase(): void {
  if (db) {
    persist()
    db.close()
    db = null!
  }
}

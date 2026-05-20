import { statSync } from 'fs'
import { basename, extname } from 'path'

export interface ScannedFile {
  originalPath: string
  originalName: string
  size: number
  ext: string
}

const SUPPORTED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.bmp', '.tiff', '.webp',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx',
])

export function scanFiles(paths: string[]): ScannedFile[] {
  const results: ScannedFile[] = []

  for (const filePath of paths) {
    try {
      const stats = statSync(filePath)
      if (!stats.isFile()) continue

      const ext = extname(filePath).toLowerCase()
      if (!SUPPORTED_EXTENSIONS.has(ext)) continue

      results.push({
        originalPath: filePath,
        originalName: basename(filePath),
        size: stats.size,
        ext,
      })
    } catch {
      // Skip files that can't be accessed
    }
  }

  return results
}

export function isImageFile(ext: string): boolean {
  return ['.jpg', '.jpeg', '.png', '.bmp', '.tiff', '.webp'].includes(ext)
}

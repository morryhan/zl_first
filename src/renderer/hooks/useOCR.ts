import { useCallback } from 'react'
import { createWorker } from 'tesseract.js'
import { useAppStore } from '../stores/appStore'
import type { PendingFile, OcrResult } from '../types'

let worker: any = null
let workerLoading = false
let workerError: string | null = null

async function getWorker(): Promise<any> {
  if (worker) return worker
  if (workerLoading) {
    // Wait for in-progress initialization
    let attempts = 0
    while (workerLoading && attempts < 50) {
      await new Promise((r) => setTimeout(r, 200))
      attempts++
    }
    if (worker) return worker
    if (workerError) throw new Error(workerError)
  }

  workerLoading = true
  try {
    console.log('[OCR] Starting Tesseract worker download (chi_sim+eng)...')
    worker = await createWorker('chi_sim+eng', undefined, {
      logger: (m) => {
        if (m.status === 'downloading') {
          console.log(`[OCR] Downloading language data... ${Math.round(m.progress * 100)}%`)
        } else if (m.status === 'loading') {
          console.log('[OCR] Loading language data...')
        } else if (m.status === 'recognizing text') {
          console.log(`[OCR] Recognizing... ${Math.round(m.progress * 100)}%`)
        }
      },
    })
    console.log('[OCR] Worker ready')
    workerLoading = false
    return worker
  } catch (err: any) {
    workerLoading = false
    workerError = err.message || 'Unknown OCR init error'
    console.error('[OCR] Worker creation failed:', workerError)
    throw err
  }
}

function extractName(text: string): { name: string | null; confidence: number } {
  // Match "姓名：张三" pattern (most common on ID cards)
  // Also handles "姓名（签章）：张三" table form style
  const labelMatch = text.match(/姓\s*名[\s：:（(]*[签章]*[\s）)]*[\s：:]*\s*([一-鿿]{2,4})/)
  if (labelMatch) {
    return { name: labelMatch[1], confidence: 0.9 }
  }

  // Match name followed by gender/birth info (ID card style)
  const chineseNamePattern = /([一-鿿]{2,4})(?:性别|民族|出生|住址|公民|签发|身份证)/
  const match = text.match(chineseNamePattern)
  if (match && match[1]) {
    const nonNames = new Set(['居民', '公民', '身份证', '签发', '机关', '公安局', '有效期', '共和国'])
    if (!nonNames.has(match[1])) {
      return { name: match[1], confidence: 0.75 }
    }
  }

  // Try "申请人" pattern for forms
  const applicantPattern = /(?:申请|报考)人[：:]\s*([一-鿿]{2,4})/
  const applicantMatch = text.match(applicantPattern)
  if (applicantMatch) {
    return { name: applicantMatch[1], confidence: 0.8 }
  }

  // Match "学员姓名：张三" or "学生姓名：张三" (enrollment/registration forms)
  const studentNameMatch = text.match(/学[生员]\s*姓\s*名[\s：:]*\s*([一-鿿]{2,4})/)
  if (studentNameMatch) {
    return { name: studentNameMatch[1], confidence: 0.85 }
  }

  // Match "本人 张三" in declaration forms (无犯罪记录声明, 身体情况说明)
  const selfMatch = text.match(/[本][\s人][\s：:]*\s*([一-鿿]{2,4})/)
  if (selfMatch) {
    const nonSelf = new Set(['人', '声明', '说明', '情况', '身体', '无犯', '犯罪'])
    if (!nonSelf.has(selfMatch[1])) {
      return { name: selfMatch[1], confidence: 0.75 }
    }
  }

  return { name: null, confidence: 0 }
}

type DocClassifier = {
  identity: string[]  // 唯一标识词：出现一个就锁定文档类型
  support: string[]   // 辅助确认词：需要达到最小匹配数
  minSupport: number
  supportConfidence: number
}

const DOC_CLASSIFIERS: Record<string, DocClassifier> = {
  '身份证正反面': {
    identity: ['公民身份号码', '居民身份证', '签发机关', '身份证号码'],
    support: ['住址', '性别', '民族', '出生', '有效期', '中华人民共和国'],
    minSupport: 2,
    supportConfidence: 0.6,
  },
  '无犯罪记录声明': {
    identity: ['无犯罪记录', '无违法犯罪', '犯罪记录证明'],
    support: ['无犯罪', '违法', '派出所', '刑事处罚', '不良记录', '治安', '声明'],
    minSupport: 2,
    supportConfidence: 0.6,
  },
  '身体情况说明': {
    identity: ['身体情况', '体格检查', '既往病史', '无重大疾病', '健康状况'],
    support: ['体检', '血压', '心率', '身高', '体重', '病史', '健康'],
    minSupport: 2,
    supportConfidence: 0.5,
  },
}

function inferDocType(text: string): { docType: string | null; confidence: number } {
  let bestDocType: string | null = null
  let bestScore = 0

  for (const [docType, clf] of Object.entries(DOC_CLASSIFIERS)) {
    const identityMatch = clf.identity.filter((kw) => text.includes(kw)).length
    const supportMatch = clf.support.filter((kw) => text.includes(kw)).length
    const totalMatch = identityMatch + supportMatch

    if (totalMatch === 0) continue

    let confidence = 0
    if (identityMatch >= 1) {
      // 有唯一标识词：高置信度，匹配越多分越高
      confidence = Math.min(0.8 + supportMatch * 0.05, 1.0)
    } else if (supportMatch >= clf.minSupport) {
      // 没有唯一标识词，但辅助词数量达标
      confidence = Math.min(
        clf.supportConfidence + (supportMatch - clf.minSupport) * 0.1,
        0.8
      )
    }

    if (confidence > bestScore) {
      bestScore = confidence
      bestDocType = docType
    }
  }

  if (bestScore < 0.3) return { docType: null, confidence: 0 }
  return { docType: bestDocType, confidence: Math.round(bestScore * 100) / 100 }
}

export function useOCR() {
  const { updatePendingFile, addStudent, students, batchDate, addStudentFile, removePendingFile } =
    useAppStore()

  const recognizeFile = useCallback(
    async (file: PendingFile, currentBatchDate: string, onStudentsChange?: () => void) => {
      const imageExts = ['.jpg', '.jpeg', '.png', '.bmp', '.webp']
      if (!imageExts.includes(file.ext)) {
        updatePendingFile(file.id, {
          status: 'pending',
          ocrResult: { studentName: null, docType: null, confidence: 0, rawText: '' },
        })
        return
      }

      updatePendingFile(file.id, { status: 'pending' })

      try {
        console.log('[OCR] Reading file:', file.originalPath)
        const base64 = await window.electronAPI.readFileAsBase64(file.originalPath)
        const ext = file.ext.slice(1) // jpg, png, etc.
        const dataUrl = `data:image/${ext};base64,${base64}`

        const w = await getWorker()
        const { data } = await w.recognize(dataUrl)
        const text = data.text || ''
        console.log('[OCR] Raw text length:', text.length, 'Text sample:', text.slice(0, 100))

        const nameResult = extractName(text)
        const typeResult = inferDocType(text)

        console.log('[OCR] Name result:', nameResult, 'Type result:', typeResult)

        const ocrResult: OcrResult = {
          studentName: nameResult.name,
          docType: typeResult.docType,
          confidence: Math.max(nameResult.confidence, typeResult.confidence),
          rawText: text,
        }

        const isRecognized =
          ocrResult.studentName && ocrResult.docType && ocrResult.confidence > 0.5

        updatePendingFile(file.id, {
          ocrResult,
          status: isRecognized ? 'recognized' : 'pending',
        })

        if (isRecognized && ocrResult.studentName) {
          await autoArchive(file, ocrResult, currentBatchDate, onStudentsChange)
        }
      } catch (err: any) {
        console.error('[OCR] Recognition failed for', file.originalName, ':', err.message || err)
        updatePendingFile(file.id, {
          status: 'error',
          ocrResult: {
            studentName: null,
            docType: null,
            confidence: 0,
            rawText: `识别失败: ${err.message || '未知错误'}`,
          },
        })
      }
    },
    [updatePendingFile, addStudent, students, batchDate, addStudentFile, removePendingFile]
  )

  return { recognizeFile }
}

async function autoArchive(
  file: PendingFile,
  ocrResult: OcrResult,
  batchDate: string,
  onStudentsChange?: () => void
) {
  const store = useAppStore.getState()
  const { students, addStudent, addStudentFile, removePendingFile } = store

  const studentName = ocrResult.studentName!
  let student = students.find((s) => s.name === studentName)

  if (!student) {
    try {
      console.log('[AutoArchive] Creating new student:', studentName)
      const created = await window.electronAPI.createStudent(studentName, batchDate)
      student = {
        id: created.id,
        name: created.name,
        batchDate: created.batchDate,
        folderPath: created.folderPath,
        createdAt: created.createdAt,
      }
      addStudent(student)
      onStudentsChange?.()
    } catch (err) {
      console.error('[AutoArchive] Failed to create student:', err)
      return
    }
  }

  try {
    const docType = ocrResult.docType || '其他'
    console.log('[AutoArchive] Archiving file to student:', studentName, 'as', docType)

    const archived = await window.electronAPI.archiveFile(
      {
        originalPath: file.originalPath,
        originalName: file.originalName,
        size: file.size,
        ext: file.ext,
      },
      {
        id: student!.id,
        name: student!.name,
        batchDate: student!.batchDate,
        folderPath: student!.folderPath,
        createdAt: student!.createdAt,
      },
      docType
    )

    addStudentFile(student!.id, archived)
    removePendingFile(file.id)
  } catch (err) {
    console.error('[AutoArchive] Archive failed:', err)
  }
}
import { join } from 'path'

export const MANUAL_DOC_TYPES = ['身份证正反面', '无犯罪记录声明', '身体情况说明'] as const

type DocClassifier = {
  identity: string[]
  support: string[]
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

export function inferDocTypeFromOcr(text: string): { docType: string; confidence: number } {
  let bestDocType = '其他'
  let bestScore = 0

  for (const [docType, clf] of Object.entries(DOC_CLASSIFIERS)) {
    const identityMatch = clf.identity.filter((kw) => text.includes(kw)).length
    const supportMatch = clf.support.filter((kw) => text.includes(kw)).length
    const totalMatch = identityMatch + supportMatch

    if (totalMatch === 0) continue

    let confidence = 0
    if (identityMatch >= 1) {
      confidence = Math.min(0.8 + supportMatch * 0.05, 1.0)
    } else if (supportMatch >= clf.minSupport) {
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

  if (bestScore < 0.3) return { docType: '其他', confidence: 0 }
  return { docType: bestDocType, confidence: Math.round(bestScore * 100) / 100 }
}


export function normalizeFileName(
  studentName: string,
  docType: string,
  originalExt: string
): string {
  return `${studentName}_${docType}${originalExt}`
}

export function getBatchDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

export function buildArchivePath(
  basePath: string,
  batchDate: string,
  studentName: string
): string {
  return join(basePath, batchDate, studentName)
}
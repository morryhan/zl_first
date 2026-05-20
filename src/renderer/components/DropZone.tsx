import { useCallback, useState, useEffect } from 'react'
import { useDrag } from 'react-dnd'
import { InboxOutlined, LoadingOutlined, MergeCellsOutlined } from '@ant-design/icons'
import { Button, message } from 'antd'
import { useAppStore } from '../stores/appStore'
import { useDropFiles } from '../hooks/useDropFiles'
import { useOCR } from '../hooks/useOCR'
import type { PendingFile, OcrResult } from '../types'

interface Props {
  onStudentsChange: () => void
}

export default function DropZone({ onStudentsChange }: Props) {
  const {
    pendingFiles,
    isOcrProcessing,
    archiveBasePath,
    batchDate,
    selectedFileIds,
    toggleFileSelection,
    clearSelection,
    addPendingFiles,
    removePendingFile,
  } = useAppStore()
  const { handleDrop } = useDropFiles()
  const { recognizeFile } = useOCR()
  const [isDragOver, setIsDragOver] = useState(false)
  const [processorStatus, setProcessorStatus] = useState<string>('')
  const [isMerging, setIsMerging] = useState(false)

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)
      const files = await handleDrop(e)
      if (files.length === 0) {
        setProcessorStatus('未检测到支持的文件（支持: JPG, PNG, BMP, WEBP, PDF, DOC, XLSX）')
        return
      }
      setProcessorStatus(`正在处理 ${files.length} 个文件...`)
      for (const file of files) {
        await recognizeFile(file, batchDate, onStudentsChange)
      }
      setProcessorStatus('')
    },
    [handleDrop, recognizeFile, batchDate, onStudentsChange]
  )

  const selectedFiles = pendingFiles.filter((f) => selectedFileIds.has(f.id))
  const canMerge = selectedFiles.length === 2

  const handleMerge = useCallback(async () => {
    if (!canMerge) return
    const [file1, file2] = selectedFiles

    setIsMerging(true)
    try {
      const mergedDataUrl = await mergeImagesVertical(file1, file2)
      const base64 = mergedDataUrl.split(',')[1]
      const mergedPath = await window.electronAPI.saveTempFile(base64, 'idcard_merged.jpg')

      const mergedFile: PendingFile = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        originalPath: mergedPath,
        originalName: '身份证正反面_合并.jpg',
        size: 0,
        ext: '.jpg',
        ocrResult: {
          studentName: null,
          docType: '身份证正反面',
          confidence: 1,
          rawText: '由两张图片合并生成',
        },
        status: 'recognized',
        assignedStudentId: null,
      }

      // Remove source files and add merged file
      removePendingFile(file1.id)
      removePendingFile(file2.id)
      clearSelection()
      addPendingFiles([mergedFile])

      message.success('已合并为身份证正反面，可直接拖入学员卡片')
    } catch (err: any) {
      console.error('[Merge] Failed:', err)
      message.error(`合并失败: ${err.message || '未知错误'}`)
    } finally {
      setIsMerging(false)
    }
  }, [selectedFiles, canMerge, removePendingFile, clearSelection, addPendingFiles])

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(true)
  }, [])

  const onDragLeave = useCallback(() => {
    setIsDragOver(false)
  }, [])

  return (
    <>
      <div
        className={`drop-zone-container ${isDragOver ? 'active' : ''}`}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
      >
        <InboxOutlined className="drop-zone-icon" />
        <div className="drop-zone-text">
          {isDragOver ? '释放文件以添加' : '拖拽学员资料文件到此处'}
        </div>
        <div className="drop-zone-hint">
          支持 JPG、PNG、BMP、WEBP、PDF、DOC、XLSX
        </div>
        {processorStatus && (
          <div style={{ marginTop: 12, fontSize: 13, color: '#1890ff' }}>
            <LoadingOutlined style={{ marginRight: 6 }} />
            {processorStatus}
          </div>
        )}
      </div>

      {isOcrProcessing && (
        <div className="ocr-progress">
          <LoadingOutlined style={{ marginRight: 8 }} />
          <span>正在 OCR 识别中... 首次使用需下载中文语言包（约 30MB）</span>
        </div>
      )}

      {canMerge && (
        <div style={{ padding: '8px 16px', background: '#e6f7ff', borderBottom: '1px solid #91d5ff' }}>
          <span style={{ fontSize: 13, marginRight: 12 }}>
            已选 {selectedFiles.length} 个文件:
            {selectedFiles.map((f) => f.originalName).join('、')}
          </span>
          <Button
            type="primary"
            size="small"
            icon={<MergeCellsOutlined />}
            loading={isMerging}
            onClick={handleMerge}
          >
            合并为身份证正反面
          </Button>
          <Button size="small" style={{ marginLeft: 8 }} onClick={clearSelection}>
            取消
          </Button>
        </div>
      )}

      <div className="pending-files-list">
        {pendingFiles.map((file) => (
          <PendingFileItem
            key={file.id}
            file={file}
            checked={selectedFileIds.has(file.id)}
            onToggle={() => toggleFileSelection(file.id)}
          />
        ))}
        {pendingFiles.length === 0 && archiveBasePath && (
          <div className="empty-state">
            <div className="empty-state-text">拖入文件开始处理</div>
          </div>
        )}
      </div>
    </>
  )
}

function PendingFileItem({
  file,
  checked,
  onToggle,
}: {
  file: PendingFile
  checked: boolean
  onToggle: () => void
}) {
  const isImage = ['.jpg', '.jpeg', '.png', '.bmp', '.webp'].includes(file.ext)
  const isRecognized = file.ocrResult && file.ocrResult.confidence > 0.5
  const isError = file.status === 'error'
  const [thumbSrc, setThumbSrc] = useState<string>('')

  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: 'PENDING_FILE',
      item: { type: 'PENDING_FILE', file },
      canDrag: isRecognized && file.status !== 'archived',
      collect: (monitor) => ({ isDragging: monitor.isDragging() }),
    }),
    [file, isRecognized],
  )

  useEffect(() => {
    if (isImage && !thumbSrc) {
      window.electronAPI
        .readFileAsBase64(file.originalPath)
        .then((b64) => {
          setThumbSrc(`data:image/${file.ext.slice(1)};base64,${b64}`)
        })
        .catch(() => {})
    }
  }, [isImage, file.originalPath, file.ext])

  return (
    <div
      ref={drag}
      className={`pending-file-item ${isError ? 'unrecognized' : isRecognized ? 'recognized' : ''}`}
      style={{ opacity: isDragging ? 0.4 : 1, cursor: isRecognized && file.status !== 'archived' ? 'grab' : 'default' }}
    >
      {isImage && (
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggle}
            style={{ marginRight: 8, width: 16, height: 16, cursor: 'pointer', flexShrink: 0 }}
          />
        )}
      {isImage ? (
        thumbSrc ? (
          <img className="pending-file-thumb" src={thumbSrc} alt={file.originalName} />
        ) : (
          <div
            className="pending-file-thumb"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 20,
            }}
          >
            📄
          </div>
        )
      ) : (
        <div
          className="pending-file-thumb"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 16,
          }}
        >
          📎
        </div>
      )}
      <div className="pending-file-info">
        <div className="pending-file-name">{file.originalName}</div>
        {file.ocrResult && (
          <div className={`pending-file-ocr ${!isRecognized && file.status !== 'error' ? 'failed' : ''}`}>
            {isError
              ? `识别失败: ${file.ocrResult.rawText}`
              : isRecognized
                ? `识别: ${file.ocrResult.studentName || '手动合并'} - ${file.ocrResult.docType}`
                : file.ocrResult.rawText
                  ? `未识别: ${file.ocrResult.rawText.slice(0, 30)}...`
                  : '未识别到文字'}
          </div>
        )}
      </div>
      <span className="pending-file-badge">
        {isError ? '错误' : file.status === 'archived' ? '已归档' : file.status === 'recognized' ? '可归档' : '待处理'}
      </span>
    </div>
  )
}

async function mergeImagesVertical(
  file1: PendingFile,
  file2: PendingFile
): Promise<string> {
  const [b64_1, b64_2] = await Promise.all([
    window.electronAPI.readFileAsBase64(file1.originalPath),
    window.electronAPI.readFileAsBase64(file2.originalPath),
  ])

  const loadImg = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = src
    })

  const ext1 = file1.ext.slice(1)
  const ext2 = file2.ext.slice(1)
  const img1 = await loadImg(`data:image/${ext1};base64,${b64_1}`)
  const img2 = await loadImg(`data:image/${ext2};base64,${b64_2}`)

  const maxWidth = Math.max(img1.naturalWidth, img2.naturalWidth)
  const totalHeight = img1.naturalHeight + img2.naturalHeight

  const canvas = document.createElement('canvas')
  canvas.width = maxWidth
  canvas.height = totalHeight
  const ctx = canvas.getContext('2d')!

  // White background
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, maxWidth, totalHeight)

  // Center each image horizontally, stack vertically (正面在上，反面在下)
  ctx.drawImage(img1, (maxWidth - img1.naturalWidth) / 2, 0)
  ctx.drawImage(img2, (maxWidth - img2.naturalWidth) / 2, img1.naturalHeight)

  return canvas.toDataURL('image/jpeg', 0.92)
}

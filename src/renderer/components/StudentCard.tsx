import { useEffect, useCallback } from 'react'
import { useDrop } from 'react-dnd'
import { Tag, message } from 'antd'
import { FileOutlined } from '@ant-design/icons'
import { useAppStore } from '../stores/appStore'
import type { Student, PendingFile } from '../types'

interface Props {
  student: Student
}

const DOC_TYPES = ['身份证正反面', '无犯罪记录声明', '身体情况说明'] as const

const DOC_TYPE_COLORS: Record<string, string> = {
  '身份证正反面': 'blue',
  '无犯罪记录声明': 'green',
  '身体情况说明': 'orange',
  '身份证': 'blue',
  '毕业证': 'green',
  '体检报告': 'red',
  '证件照': 'orange',
  '报名表': 'purple',
  '驾照': 'cyan',
  '其他': 'default',
}

export default function StudentCard({ student }: Props) {
  const { studentFiles, setStudentFiles, addStudentFile, removePendingFile } =
    useAppStore()

  const files = studentFiles[student.id] || []

  useEffect(() => {
    loadFiles()
  }, [student.id])

  async function loadFiles() {
    try {
      const list = await window.electronAPI.getStudentFiles(student.id)
      setStudentFiles(student.id, list)
    } catch (err) {
      console.error('[StudentCard] Failed to load files for', student.name, err)
    }
  }

  return (
    <div className="student-card">
      <div className="student-card-header">
        <span className="student-card-name">{student.name}</span>
        <span className="student-card-count">{files.length} 个文件</span>
      </div>

      <div style={{ fontSize: 12, color: '#999', marginBottom: 8 }}>
        拖入文件到对应分类：
      </div>

      {DOC_TYPES.map((docType) => (
        <DocTypeDropZone
          key={docType}
          student={student}
          docType={docType}
          onArchive={(archived) => {
            addStudentFile(student.id, archived)
            message.success(`已归档: ${archived.normalizedName}`)
          }}
        />
      ))}

      {files.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {files.map((f) => (
            <Tag key={f.id} className="student-file-tag" color={DOC_TYPE_COLORS[f.docType] || 'default'}>
              <FileOutlined style={{ marginRight: 4 }} />
              {f.docType || f.originalName?.slice(0, 10)}
            </Tag>
          ))}
        </div>
      )}
    </div>
  )
}

function DocTypeDropZone({
  student,
  docType,
  onArchive,
}: {
  student: Student
  docType: string
  onArchive: (archived: any) => void
}) {
  const { removePendingFile } = useAppStore()

  const [{ isOver }, drop] = useDrop<
    { type: string; file: PendingFile },
    void,
    { isOver: boolean }
  >({
    accept: 'PENDING_FILE',
    drop: async (item) => {
      try {
        console.log('[DocDrop] Archiving to', student.name, 'as', docType)
        const archived = await window.electronAPI.archiveFile(
          {
            originalPath: item.file.originalPath,
            originalName: item.file.originalName,
            size: item.file.size,
            ext: item.file.ext,
          },
          {
            id: student.id,
            name: student.name,
            batchDate: student.batchDate,
            folderPath: student.folderPath,
            createdAt: student.createdAt,
          },
          docType
        )
        onArchive(archived)
        removePendingFile(item.file.id)
      } catch (err: any) {
        console.error('[DocDrop] Archive failed:', err)
        message.error(`归档失败: ${err.message || '未知错误'}`)
      }
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  })

  const bgColor = isOver ? '#e6f7ff' : '#fafafa'
  const borderColor = isOver ? '#1890ff' : '#d9d9d9'

  return (
    <div
      ref={drop}
      style={{
        padding: '6px 12px',
        marginBottom: 4,
        border: `1px dashed ${borderColor}`,
        borderRadius: 4,
        background: bgColor,
        fontSize: 12,
        color: isOver ? '#1890ff' : '#666',
        cursor: 'default',
        transition: 'all 0.2s',
      }}
    >
      {isOver ? `释放以归档为 ${docType}` : `📥 ${docType}`}
    </div>
  )
}

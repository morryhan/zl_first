import { useState, useCallback } from 'react'
import { useDrag } from 'react-dnd'
import { Input, Button, message } from 'antd'
import { WarningOutlined, UserAddOutlined } from '@ant-design/icons'
import { useAppStore } from '../stores/appStore'
import type { PendingFile } from '../types'

interface Props {
  onStudentsChange: () => void
}

export default function ManualSort({ onStudentsChange }: Props) {
  const { pendingFiles, students, batchDate, addStudent } = useAppStore()
  const [newStudentName, setNewStudentName] = useState('')

  const unrecognized = pendingFiles.filter(
    (f) => f.status !== 'archived' && (!f.ocrResult || f.ocrResult.confidence <= 0.5)
  )

  const handleAddStudent = useCallback(async () => {
    const name = newStudentName.trim()
    if (!name) {
      message.warning('请输入学员姓名')
      return
    }
    if (students.some((s) => s.name === name)) {
      message.warning('该学员已存在')
      return
    }
    try {
      const student = await window.electronAPI.createStudent(name, batchDate)
      addStudent({
        id: student.id,
        name: student.name,
        batchDate: student.batchDate,
        folderPath: student.folderPath,
        createdAt: student.createdAt,
      })
      setNewStudentName('')
      message.success(`已添加学员: ${name}`)
      onStudentsChange()
    } catch (err) {
      message.error('添加学员失败')
    }
  }, [newStudentName, students, batchDate, addStudent, onStudentsChange])

  if (unrecognized.length === 0) {
    return (
      <div className="new-student-form">
        <Input
          size="small"
          placeholder="输入新学员姓名后回车"
          value={newStudentName}
          onChange={(e) => setNewStudentName(e.target.value)}
          onPressEnter={handleAddStudent}
          suffix={
            <Button
              type="primary"
              size="small"
              icon={<UserAddOutlined />}
              onClick={handleAddStudent}
            />
          }
        />
      </div>
    )
  }

  return (
    <>
      <div className="manual-sort-header">
        <WarningOutlined />
        待手动归类 ({unrecognized.length})
      </div>
      <div style={{ fontSize: 11, color: '#999', marginBottom: 8 }}>
        拖拽文件到右侧学员卡片对应的分类区
      </div>
      {unrecognized.map((file) => (
        <DraggableFile key={file.id} file={file} />
      ))}
      <div className="new-student-form">
        <Input
          size="small"
          placeholder="输入新学员姓名后回车"
          value={newStudentName}
          onChange={(e) => setNewStudentName(e.target.value)}
          onPressEnter={handleAddStudent}
          suffix={
            <Button
              type="primary"
              size="small"
              icon={<UserAddOutlined />}
              onClick={handleAddStudent}
            />
          }
        />
      </div>
    </>
  )
}

function DraggableFile({ file }: { file: PendingFile }) {
  const [{ isDragging }, drag] = useDrag({
    type: 'PENDING_FILE',
    item: { type: 'PENDING_FILE', file },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  })

  return (
    <div
      ref={drag}
      className={`pending-file-item unrecognized`}
      style={{ opacity: isDragging ? 0.5 : 1, cursor: 'grab' }}
    >
      <div className="pending-file-info">
        <div className="pending-file-name">{file.originalName}</div>
        <div style={{ fontSize: 11, color: '#faad14' }}>
          拖拽到右侧学员卡片 → 选择分类区放下
        </div>
      </div>
    </div>
  )
}

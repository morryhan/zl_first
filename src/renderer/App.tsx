import { useEffect } from 'react'
import { ConfigProvider, Layout, message } from 'antd'
import { SettingOutlined } from '@ant-design/icons'
import zhCN from 'antd/locale/zh_CN'
import { DndProvider } from 'react-dnd'
import { HTML5Backend } from 'react-dnd-html5-backend'
import { useAppStore } from './stores/appStore'
import DropZone from './components/DropZone'
import StudentCard from './components/StudentCard'
import ManualSort from './components/ManualSort'

const { Header, Content } = Layout

function getTodayDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

export default function App() {
  const {
    archiveBasePath,
    setArchiveBasePath,
    batchDate,
    setBatchDate,
    students,
    setStudents,
    setPendingFiles,
  } = useAppStore()

  useEffect(() => {
    initApp()
  }, [])

  async function initApp() {
    try {
      const savedPath = await window.electronAPI.getArchiveBasePath()
      if (savedPath) {
        await window.electronAPI.connectDatabase(savedPath)
        setArchiveBasePath(savedPath)
        const today = getTodayDate()
        setBatchDate(today)
        loadStudents(today)
      }
    } catch (err) {
      console.error('[App] Init failed:', err)
    }
  }

  async function loadStudents(date: string) {
    try {
      const list = await window.electronAPI.getStudents(date)
      setStudents(list)
    } catch (err) {
      console.error('[App] Load students failed:', err)
    }
  }

  async function handleSelectArchivePath() {
    const dir = await window.electronAPI.selectDirectory()
    if (!dir) return

    try {
      // Connect DB at new archive path (creates new DB if not exists)
      await window.electronAPI.connectDatabase(dir)
      await window.electronAPI.setArchiveBasePath(dir)
      setArchiveBasePath(dir)

      // Clear old data and reload from new DB
      setStudents([])
      setPendingFiles([])

      const today = getTodayDate()
      setBatchDate(today)
      loadStudents(today)

      message.success(`已切换归档目录: ${dir}`)
    } catch (err: any) {
      message.error(`切换目录失败: ${err.message || '未知错误'}`)
    }
  }

  return (
    <ConfigProvider locale={zhCN}>
      <DndProvider backend={HTML5Backend}>
        <Layout style={{ height: '100vh' }}>
          <Header className="app-header">
            <h1>无人机培训学员资料管理 <span style={{fontSize:11,color:'#bbb',fontWeight:400}}>v2.0</span></h1>
            <div className="app-header-actions">
              <span style={{ fontSize: 13, color: '#666' }}>批次: {batchDate}</span>
            </div>
          </Header>

          {!archiveBasePath ? (
            <div className="archive-path-bar">
              <SettingOutlined />
              <span>请先设置归档目录（数据库将保存在该目录下）</span>
              <button onClick={handleSelectArchivePath}>选择目录</button>
            </div>
          ) : (
            <div className="archive-path-bar">
              <span>归档路径: {archiveBasePath}</span>
              <button onClick={handleSelectArchivePath}>更改</button>
            </div>
          )}

          {archiveBasePath && (
            <Content className="app-content">
              <div className="drop-zone-area">
                <DropZone onStudentsChange={() => loadStudents(batchDate)} />
              </div>
              <div className="students-panel">
                <ManualSort onStudentsChange={() => loadStudents(batchDate)} />
                {students.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-text">暂无学员</div>
                    <div style={{ fontSize: 12, color: '#bbb', marginTop: 4 }}>
                      拖入文件后自动识别学员，或在下方输入姓名添加
                    </div>
                  </div>
                ) : (
                  students.map((s) => <StudentCard key={s.id} student={s} />)
                )}
              </div>
            </Content>
          )}
        </Layout>
      </DndProvider>
    </ConfigProvider>
  )
}

# 无人机培训学员资料管理系统 — 设计与实现总结

## 概述

Electron 桌面应用，用于管理无人机培训学员资料。核心流程：散装文件拖入 → OCR 自动识别归类 → 手动处理残留 → 按规范命名归档。

## 技术栈

| 层 | 技术 | 备注 |
|---|---|---|
| 桌面壳 | Electron 33+ | 跨平台，原生拖拽交互 |
| 渲染进程 | React 19 + TypeScript 5 | |
| 构建工具 | electron-vite 5 | Vite 6 驱动 |
| UI 组件 | Ant Design 5 | 部分组件与 React 19 不兼容（如 Checkbox），改用原生元素 |
| OCR 引擎 | Tesseract.js v5 | WASM 实现，renderer 进程运行，首次使用下载约 30MB 中文语言包 |
| 本地数据库 | sql.js | WASM SQLite，零原生依赖，替代 better-sqlite3（Windows 下 VS2017 不支持 C++20） |
| 状态管理 | zustand | 单 store 管理全部状态 |
| 拖拽增强 | react-dnd | HTML5Backend，PENDING_FILE 类型贯穿全流程 |

## 项目结构

```
drone-student-manager/
├── electron.vite.config.ts
├── src/
│   ├── main/                    # Electron 主进程
│   │   ├── index.ts             # 入口：创建窗口、初始化 DB、注册 IPC
│   │   ├── ipc/
│   │   │   └── file-handler.ts  # 全部 IPC 处理器（file:*, db:*, config:*, dialog:*）
│   │   ├── db/
│   │   │   ├── connection.ts    # sql.js 初始化，DB 存于 {archivePath}/.drone-manager.db
│   │   │   └── repository.ts    # 数据访问层（queryOne/queryAll/execute + CRUD）
│   │   └── utils/
│   │       ├── namer.ts         # 命名引擎 + OCR 关键字 → 证件类型推断
│   │       └── scanner.ts       # 文件扩展名过滤
│   ├── preload/
│   │   └── index.ts             # contextBridge 暴露安全 API（webUtils.getPathForFile）
│   └── renderer/                # React 渲染进程
│       ├── main.tsx
│       ├── App.tsx              # 根组件：header + 路径栏 + DropZone + StudentCard 列表
│       ├── components/
│       │   ├── DropZone.tsx     # 拖拽上传区 + 待处理文件列表 + 身份证合并
│       │   ├── StudentCard.tsx  # 学员卡片（3 个分类 DropZone：身份证正反面/无犯罪记录声明/身体情况说明）
│       │   └── ManualSort.tsx   # 手动归类区（未识别文件 + 新学员输入）
│       ├── hooks/
│       │   ├── useDropFiles.ts  # 文件拖入逻辑
│       │   └── useOCR.ts        # OCR 识别 + 自动归档
│       ├── stores/
│       │   └── appStore.ts      # zustand 全局状态
│       └── types/
│           └── index.ts         # TypeScript 类型定义
```

## 数据流

```
[拖入散装文件] → DropZone
    ↓
[IPC → main] file:scan 扫描文件列表
    ↓
[OCR 识别] Tesseract.js 提取姓名、证件类型
    ↓
┌─ 置信度 > 0.5 → 自动归档到对应学员卡片，status: 'recognized'
└─ 置信度 ≤ 0.5 → 标记为未识别，进入 ManualSort 待处理区
    ↓
[手动拖拽] 从待处理区或已识别区拖拽文件 → StudentCard 的 DocTypeDropZone
    ↓
[IPC → main] file:archive 执行文件复制 + 命名 + 写入 DB
    ↓
[更新 UI] 归档成功，文件从待处理列表移除，卡片显示 Tag
```

## 数据库表结构

```sql
CREATE TABLE students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  batch_date TEXT NOT NULL,
  folder_path TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER REFERENCES students(id),
  original_name TEXT,
  normalized_name TEXT,
  doc_type TEXT,
  file_path TEXT,
  recognized_by TEXT DEFAULT 'ocr',
  ocr_confidence REAL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE config (
  key TEXT PRIMARY KEY,
  value TEXT
);
```

- DB 文件位置：`{archivePath}/.drone-manager.db`
- 写入后需手动 persist() 刷新 WASM 缓冲区到磁盘
- Repository 层所有函数有 isConnected() 守卫，未连接时返回空值
- DB 列名为 snake_case，IPC handler 返回时转为 camelCase

## 归档命名规范

```
{archivePath}/{YYYYMMDD}/{学员姓名}/{学员姓名}_{证件类型}.{扩展名}
```

示例：`D:/archive/20260512/张三/张三_身份证正反面.jpg`

### 支持的三类证件

| 证件类型 | OCR 关键字匹配 | 说明 |
|---|---|---|
| 身份证正反面 | 身份证、居民身份证、身份证号 | 含合并后的正反面图片 |
| 无犯罪记录声明 | 无犯罪、犯罪记录、无犯罪记录 | |
| 身体情况说明 | 身体、体检、健康、医院 | |

### OCR 姓名提取规则

- 正则匹配中文姓名（2-4 个汉字）
- 从 "姓名" / "Name" 后面提取
- Tesseract 语言包：chi_sim + eng

## IPC 接口

```typescript
interface ElectronAPI {
  getFilePath(file: File): string                                    // webUtils.getPathForFile
  connectDatabase(archivePath: string): Promise<string>              // DB 连接
  scanFiles(paths: string[]): Promise<FileInfo[]>                    // 文件扫描
  archiveFile(file: FileInfo, student: Student, docType?: string): Promise<DocumentFile>
  createStudent(name: string, batchDate: string): Promise<Student>
  getStudents(batchDate: string): Promise<Student[]>                 // ORDER BY id DESC（新学员置顶）
  getStudentFiles(studentId: number): Promise<DocumentFile[]>
  updateDocumentType(fileId: number, docType: string): Promise<DocumentFile>
  readFileAsBase64(path: string): Promise<string>                    // 缩略图 + OCR
  saveTempFile(base64: string, fileName: string): Promise<string>    // 合并图片临时存储
  getArchiveBasePath(): Promise<string>
  setArchiveBasePath(path: string): Promise<void>                    // 切换路径时重建 DB
  selectDirectory(): Promise<string | null>
}
```

## 关键交互

### 身份证正反面合并

1. 勾选两个图片文件的 checkbox（仅图片文件显示 checkbox）
2. 出现合并按钮 → 点击合并
3. Canvas API 垂直拼接（正面在上，反面在下），导出 JPEG（92% 质量）
4. 合并后生成新的 PendingFile（status: 'recognized', confidence: 1）
5. 源文件从列表移除，新文件可直接拖入学员卡片

### 手动归档三区

每个 StudentCard 有 3 个 react-dnd DropZone，对应三类证件：
- 从 ManualSort 拖拽未识别文件
- 从 DropZone 拖拽已识别/合并文件
- 拖入后自动以该 docType 归档并写入 DB

### 切换归档目录

- 选择新目录 → connectDatabase 在新目录创建/连接 DB
- 清空所有 UI 状态 → 重新加载
- DB 跟随归档目录

## 已解决的关键问题

1. **better-sqlite3 编译失败** → 改用 sql.js（WASM）
2. **Electron 33 File.path 废弃** → preload 使用 webUtils.getPathForFile()
3. **file:// 缩略图被拦截** → IPC base64 传递
4. **路径分隔符** → 统一使用 path.join() 而非模板字符串
5. **DB snake_case ↔ camelCase** → IPC handler 中 toCamelDocument/toCamelStudent 映射
6. **启动时 DB 未连接报错** → repository 函数添加 isConnected() 守卫
7. **Ant Design Checkbox 与 React 19 不兼容** → 改用原生 `<input type="checkbox">`
8. **合并后文件无法拖拽** → PendingFileItem 添加 useDrag（canDrag: status === 'recognized'）
9. **新学员不置顶** → getStudentsByBatch 排序改为 ORDER BY id DESC

## 启动命令

```bash
npm run dev       # 开发模式（HMR）
npm run build     # 生产构建
npm run package   # 打包 Windows 安装包
```

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start dev server with HMR (Electron window opens)
npm run build        # Production build (main + preload + renderer)
npm run package      # Build + package Windows installer
```

There are no tests yet.

## Architecture

This is an **Electron desktop app** for managing drone training student documents. Three-process architecture:

```
src/main/          → Electron main process
src/preload/       → contextBridge (exposes IPC to renderer)
src/renderer/      → React 19 SPA (the UI)
```

### Main process (`src/main/`)

- **`index.ts`**: Entry point. Initializes SQLite DB, registers IPC handlers, creates BrowserWindow.
- **`ipc/file-handler.ts`**: All IPC handlers in one file — `file:*`, `db:*`, `config:*`, `dialog:*`. Renderer communicates exclusively through these channels.
- **`db/connection.ts`**: sql.js (WASM SQLite) initialization. DB file stored at `app.getPath('userData')/drone-manager.db`. Every write calls `persist()` to flush the WASM buffer to disk.
- **`db/repository.ts`**: Data access layer. sql.js uses a prepared-statement API (`.prepare()`, `.bind()`, `.step()`, `.get()`, `.free()`) — not better-sqlite3's sync API.
- **`utils/namer.ts`**: Naming convention engine. Infers document type from OCR text via keyword matching (身份证, 毕业证, 体检报告, etc.). Generates normalized filenames: `{name}_{docType}.{ext}`.
- **`utils/scanner.ts`**: Filters incoming file paths to supported extensions only.

### Preload (`src/preload/`)

- **`index.ts`**: Bridges main↔renderer via `contextBridge.exposeInMainWorld('electronAPI', ...)`. Every method is an `ipcRenderer.invoke` call. Also defines the shared type interfaces.

### Renderer (`src/renderer/`)

- **State management**: Single zustand store (`stores/appStore.ts`) holds: `archiveBasePath`, `batchDate`, `pendingFiles[]`, `students[]`, `studentFiles{}`.
- **Component tree**:
  - `App.tsx` — root layout (header + archive path bar + content area)
  - `DropZone.tsx` — left panel: file drop target + pending file list with OCR results
  - `ManualSort.tsx` — left panel below DropZone: draggable items for unrecognized files
  - `StudentCard.tsx` — right panel: per-student drop targets (react-dnd)
- **Data flow**: Drop files → `useDropFiles` scans via IPC → `useOCR` runs Tesseract.js in-browser → recognized files auto-archive via IPC → unrecognized files rendered as draggable items → drag to StudentCard triggers archive via IPC.

### Key patterns

- **OCR runs in the renderer process** (Tesseract.js WASM), not main. The main process only reads file bytes via `file:readAsBase64`.
- **File archiving** copies (not moves) the original file to `{archiveBasePath}/{YYYYMMDD}/{studentName}/{studentName}_{docType}.{ext}`.
- **DB columns are snake_case** (e.g., `batch_date`, `student_id`). IPC handlers return rows as-is. Renderer maps to camelCase where needed.
- **Batch date** defaults to today (`YYYYMMDD` format) — there's no date picker yet, but the store holds `batchDate`.
- **sql.js requires manual persistence** — every write must be followed by `persist()` which exports the WASM buffer to disk.

# CVE Radar Batch C 報告（P1-4／P1-5／P1-6）

- 日期：2026-12-10 22:03（Asia/Taipei）
- 範圍：資料夾舊分頁刪除、`dirHandle` IndexedDB 保存與權限恢復、`saveState()` 資料夾寫入 debounce／序列化
- 自動化測試結果：**28 / 28 PASS**
- 結論：**自動化驗證通過；真實瀏覽器資料夾權限仍需人工驗收一次**

---

## 1. 摘要

Batch C 完成三項 P1：

1. 寫入資料夾後刪除超出目前頁數的 `cve-page-N.json`，避免下次讀取時舊資料復活。
2. 將 `FileSystemDirectoryHandle` 存入 IndexedDB，重新載入後可恢復資料夾；載入時查詢權限，需要時由使用者手動點擊讀取／寫入觸發 `requestPermission()`。
3. `saveState()` 改為 500ms debounce，並用 Promise chain 序列化資料夾寫入；失敗顯示 Toast，不再使用空的 `catch {}`。

自動化測試以 Chrome Headless CDP 搭配記憶體模擬的 File System Access handle 執行，涵蓋寫入、刪除、debounce、序列化、權限允許／拒絕、排序讀取、IndexedDB 恢復與清除全部資料。結果 28 項全部通過，0 個 console error、0 個未捕捉例外。

---

## 2. 對應 TODO

| TODO | 狀態 | 本次完成內容 |
|---|---|---|
| P1-4 刪除多餘 `cve-page-*.json` | 完成 | `writeAllToDirectory()` 寫入後呼叫 `removeStalePageFiles()` |
| P1-5 IndexedDB 保存 `dirHandle` | 完成（自動化） | `saveDirHandle()`／`loadDirHandle()`／`restoreDirHandle()`；權限查詢與手動請求 |
| P1-6 `saveState()` debounce／序列化 | 完成 | 500ms debounce、Promise chain、Toast 錯誤提示 |

`TODO.md` 已同步勾選 P1-4、P1-5、P1-6，並註明真實 picker 仍需人工驗收。

---

## 3. 實作內容

### 3.1 IndexedDB 與狀態

新增常數：

```js
const DIR_DB_NAME = 'cve_radar_fs_v1';
const DIR_DB_STORE = 'handles';
const DIR_DB_KEY = 'cve-dir';
const DIR_SYNC_DEBOUNCE_MS = 500;
```

新增狀態：

```js
let dirPermission = 'unknown';
let dirWriteTimer = null;
let dirWriteChain = Promise.resolve();
let dirDbPromise = null;
let dirPermissionNoticeAt = 0;
```

IndexedDB 函式（`index.html:727-792`）：

- `openDirectoryDb()`：開啟 `cve_radar_fs_v1`，首次建立 `handles` object store；快取連線並處理 `error`／`blocked`。
- `saveDirHandle(handle)`：以 `put(handle, 'cve-dir')` 保存 handle；`DataCloneError` 會轉成可讀錯誤。
- `loadDirHandle()`：讀取 `'cve-dir'`，沒有資料時回傳 `null`。
- `clearDirHandle()`：刪除 `'cve-dir'`，供「清除全部資料」使用。

### 3.2 權限查詢與恢復

`queryDirPermission()`（`index.html:794-803`）：

- 沒有 handle 時回傳 `'none'`。
- 瀏覽器沒有 `queryPermission` 時視為 `'granted'`（相容舊環境）。
- 否則呼叫 `handle.queryPermission({ mode: 'readwrite' })`；錯誤時回傳 `'prompt'`。

`ensureDirPermission(request, handle)`（`index.html:805-825`）：

- 先查詢目前權限。
- `request=true` 且權限不是 `granted` 時，才呼叫 `requestPermission()`；必須由使用者點擊觸發。
- 更新 `dirPermission` 與資料夾 UI，回傳是否已授權。

`restoreDirHandle()`（`index.html:880-899`）：

- 從 IndexedDB 載入 handle。
- 查詢權限；已授權顯示「已恢復資料夾」，未授權顯示「已記住資料夾，請點擊讀取或寫入重新授權」。
- IndexedDB 失敗只警告，不影響 LocalStorage 模式。

### 3.3 debounce 與序列化

`saveState()`（`index.html:716-725`）保留同步 LocalStorage 寫入與 JSON 預覽，資料夾同步改為：

```js
if (dirHandle) scheduleDirectoryWrite();
```

`scheduleDirectoryWrite()`（`index.html:833-842`）：

- 先清除舊 timer，再設定 500ms timer。
- timer 到期後呼叫 `queueDirectoryWrite(false)`。

`queueDirectoryWrite()`（`index.html:844-868`）：

- 捕獲當下的 handle，避免切換資料夾時寫到新資料夾。
- 清除尚未執行的 debounce timer。
- 透過 `dirWriteChain = dirWriteChain.catch(() => {}).then(run)` 序列化所有寫入。
- `run()` 先確認權限，再呼叫 `writeAllToDirectory()`。
- 權限不足時顯示「資料夾需要重新授權，請點擊讀取或寫入」，並以 5 秒節流避免連續 Toast。
- 其他錯誤顯示「資料夾同步失敗：...」。

`flushScheduledDirectoryWrite()`（`index.html:870-878`）：手動讀取前先清掉待寫入的 timer 並等待目前寫入鏈，避免讀到舊資料。

### 3.4 資料夾操作

`writeJsonFileToDir(filename, dataObj, handle)` 改為可傳入指定 handle。

`removeStalePageFiles(totalPages, handle)`（`index.html:1612-1623`）：

```js
for await (const entry of handle.values()) {
  const match = entry.name.match(/^cve-page-(\d+)\.json$/);
  if (match && Number(match[1]) > totalPages) {
    await handle.removeEntry(entry.name);
  }
}
```

`writeAllToDirectory(notify, handle)`（`index.html:1625-1651`）：

1. 確認寫入權限。
2. 寫入 `cve-tracker-config.json`。
3. 依目前 CVE 數量寫入 `cve-page-N.json`。
4. 呼叫 `removeStalePageFiles()` 刪除多餘頁面。
5. 重新整理檔案列表，必要時顯示成功 Toast。

`readFromDirectoryIfExists(handle)`（`index.html:1653-1690`）：

- 確認讀取權限。
- 收集 `cve-page-N.json` 並依頁碼升冪排序，不再依目錄迭代順序。
- 套用 `cve-tracker-config.json` 的 watchlist／schedule／lastSyncAt。
- 讀取到頁面時，即使 `items` 為空也會覆蓋 `state.cves`，避免刪除全部 CVE 後又被舊資料復活。

### 3.5 UI、初始化與清除

- `renderKpis()` 與 `renderFolderSupport()` 會顯示 `（需重新授權）`／`（權限被拒）`，不再無條件顯示「自動雙向同步」。
- 手動寫入按鈕：先 `ensureDirPermission(true)`；成功才排入寫入佇列。
- 手動讀取按鈕：先要求權限、flush 待寫入資料，再讀取並重新 render。
- `pickLocalFolder()`（`index.html:1569-1610`）：切換資料夾前清除舊 timer、等待舊寫入鏈；選擇後保存 handle，若 IndexedDB 保存失敗仍可在本次工作階段使用。
- `btnClearAllData`（`index.html:2263-2281`）：清除 timer、等待寫入鏈、移除 LocalStorage、清除 IndexedDB handle、重設 state 與 UI。
- `initApp()`（`index.html:2342-2352`）：先 `restoreDirHandle()`，再 `renderAll()`；避免初始化時重複 render 或提早寫入。

---

## 4. 測試方法

### 4.1 靜態檢查

```powershell
# 抽出 index.html 的兩個 inline script 後執行
node --check <inline-script>.js
```

結果：兩個 inline script 均通過，無語法錯誤。

### 4.2 瀏覽器與測試工具

- Chrome Headless 158
- CDP `http://127.0.0.1:9222`
- 靜態伺服器 `http://127.0.0.1:8765/`
- 測試腳本：`C:\Users\User\AppData\Local\Temp\opencode\cve-test\batchC-test.js`
- 每次使用全新 Chrome profile，避免前次 LocalStorage／IndexedDB 汙染。

### 4.3 File System Access mock

以 `window.showDirectoryPicker` 回傳記憶體資料夾：

- `files: Map` 模擬檔案內容。
- `getFileHandle(name, { create })` 回傳可 `createWritable()` 的檔案 handle。
- `createWritable().write()` 延遲 20ms，用來偵測並行寫入。
- `values()` 回傳目前檔案清單。
- `removeEntry(name)` 刪除檔案並計數。
- `queryPermission()`／`requestPermission()` 回傳可控的 `granted`／`prompt`。
- `window.__fs` 記錄寫入次數、刪除次數、請求次數、最大並行數。

這個 mock 可測應用層邏輯，但不能取代真實瀏覽器的原生資料夾權限行為。

### 4.4 測試案例

1. 全新 profile 顯示 onboarding。
2. 匯入 17 筆 CVE，KPI 顯示 17。
3. 選擇 mock 資料夾，寫入 config + 3 頁，共 4 個檔案。
4. UI 顯示資料夾名稱與檔案數。
5. 縮減為 1 筆 CVE，確認 stale page 2／3 被刪除。
6. 快速連續儲存 4 次，確認 300ms 內不寫入，約 750ms 後只觸發一輪寫入（config + page 共 2 個檔案）。
7. 確認最大並行寫入數為 1。
8. 權限為 `prompt` 時手動寫入，確認呼叫一次 `requestPermission()` 後成功。
9. 權限拒絕時，確認不寫入且顯示權限 Toast。
10. 自動儲存遇到權限 `prompt` 時，確認不寫入、顯示重新授權提示，且不顯示泛用失敗訊息。
11. 讀取頁碼順序相反時，確認表格依 page 1 → page 2 排序。
12. 確認 `cve-tracker-config.json` 的 watchlist 套用到 UI。
13. 以可 clone 的 plain handle 寫入 IndexedDB，重新載入後確認資料夾名稱恢復。
14. 確認恢復後 onboarding 不再顯示。
15. 清除全部資料，確認 IndexedDB handle、LocalStorage、資料夾 UI 都被重設。

---

## 5. 測試結果

| # | 測試項目 | 結果 | 實測 |
|---:|---|---|---|
| 1 | 全新 onboarding | PASS | `onboardingVisible=true` |
| 2 | 匯入 17 筆 CVE | PASS | `kpiTotalCves=17` |
| 3 | 選擇資料夾寫入 4 檔 | PASS | `cve-page-1/2/3.json` + `cve-tracker-config.json` |
| 4 | 資料夾 UI | PASS | `mock-cve-folder`、`4 個` |
| 5 | 縮減後刪除 stale pages | PASS | 刪除 2 個舊頁，只剩 page 1 + config |
| 6 | debounce 500ms | PASS | 300ms 時 0 次寫入；約 750ms 後 2 次檔案寫入 |
| 7 | 寫入序列化 | PASS | `maxConcurrent=1` |
| 8 | 手動權限請求 | PASS | `requestPermission` 1 次；授權後成功寫入 |
| 9 | 權限拒絕 | PASS | 0 次寫入；Toast「資料夾權限不足，請重新選擇或授權資料夾」 |
| 10 | 自動儲存遇 prompt | PASS | 0 次寫入；標籤顯示「需重新授權」；顯示重新授權 Toast |
| 11 | 頁碼排序讀取 | PASS | `CVE-2026-90201` → `CVE-2026-90202` |
| 12 | 設定檔合併 | PASS | watchlist `wl-read` 成功套用 |
| 13 | IndexedDB 恢復 | PASS | reload 後顯示 `persisted-folder` |
| 14 | 恢復後 onboarding | PASS | 不再顯示 |
| 15 | 清除全部資料 | PASS | handle null、folder「尚未連結」、storage「LocalStorage」、localStorage null |

最終結果：**28 / 28 PASS**；0 個 console error；0 個未捕捉例外。

---

## 6. 真實瀏覽器人工驗收（待完成）

Headless Chrome 無法開啟原生資料夾選擇器，以下步驟需要人工執行一次：

1. 以 Chromium 系瀏覽器開啟 `http://127.0.0.1:8765/`（或部署後網址）。
2. 點「選擇／授權本機資料夾」，選擇一個測試資料夾。
3. 確認資料夾出現 `cve-tracker-config.json` 與 `cve-page-N.json`。
4. 重新整理頁面，確認資料夾名稱自動恢復。
5. 若顯示「需重新授權」，點「讀取」或「寫入」，確認瀏覽器跳出權限提示；允許後操作成功。
6. 拒絕權限，確認畫面顯示權限提示且不會寫入。
7. 將 CVE 數量減少後按寫入，確認舊的 `cve-page-N.json` 被刪除。

通過標準：重新載入後能恢復資料夾、權限提示行為正確、舊頁不再復活、無 console error。

---

## 7. 審核與風險

### 已確認

- debounce 與序列化可避免 `saveState()` 高頻觸發造成的競態與重複寫入。
- stale page 刪除只針對 `cve-page-<數字>.json`，不會誤刪其他 JSON。
- 讀取頁面已排序，避免目錄迭代順序造成 CVE 順序不穩。
- 權限請求只在使用者點擊時發生，符合瀏覽器 user gesture 限制。
- 自動儲存遇到權限問題會提示，不再靜默失敗。
- 切換資料夾前會等待舊寫入鏈，降低寫入舊資料到新資料夾的風險。

### 已知限制

1. **原生 picker 尚未自動化**：mock 只能驗證應用邏輯，無法驗證瀏覽器實際的權限彈窗與 handle 結構化克隆。
2. **IndexedDB 測試使用 plain object**：`FileSystemDirectoryHandle` 在 mock 中不可 structured clone，`saveDirHandle` 會觸發 `DataCloneError`；測試另行以 plain object 驗證恢復流程。真實 handle 仍需人工確認。
3. **自動儲存不能主動請求權限**：瀏覽器要求 user gesture；目前以 Toast 引導使用者點擊讀取／寫入。
4. **debounce 有最多 500ms 延遲**：重新整理或關閉頁面前若尚未 flush，資料夾可能少最後一次寫入；LocalStorage 已即時更新。
5. **Toast 節流**：權限提示 5 秒內只顯示一次，避免連續儲存造成洗版；詳細錯誤仍可在 console 查看。
6. **瀏覽器支援**：File System Access API 主要在 Chromium 系瀏覽器；不支援時仍可使用 LocalStorage 與 JSON 匯入／匯出。
7. **未涵蓋項目**：CVE 資料模型、匯入 schema 驗證、備份排除 API Key 仍屬 Batch D；P1-14 完整回歸驗收尚未完成。

---

## 8. 結論

Batch C 的三項 P1 已完成，自動化測試 **28/28 PASS**：

- 舊分頁會被刪除，不再復活。
- `dirHandle` 可透過 IndexedDB 恢復，權限狀態會反映在 UI。
- `saveState()` 已 debounce、序列化，錯誤有 Toast。

在完成第 6 節的真實瀏覽器資料夾權限人工驗收前，Batch C 建議標記為「自動化通過、人工驗收待完成」，不建議直接視為完全結案。

---

## 9. 本次變更檔案

| 檔案 | 變更 |
|---|---|
| `index.html` | IndexedDB handle 保存、權限查詢／請求、debounce／序列化、stale page 刪除、排序讀取、UI 與 init 調整 |
| `TODO.md` | 勾選 P1-4／P1-5／P1-6 並補上 Batch C 驗證註記 |
| `REPORT_2203_batchC.md` | 本報告 |

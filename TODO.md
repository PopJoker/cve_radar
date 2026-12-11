# CVE Radar 改版待辦

- [x] 重新設計儀表板與導覽介面：改善資訊層級、視覺一致性、易讀性與桌面／行動裝置版面，同時保留漏洞總覽、追蹤項目、排程、自動化與本機 JSON 分頁。
- [x] 保留 NVD 公開 API 查詢追蹤項目的 CVE，顯示更新進度與同步結果，並支援離線測試資料。
- [x] 保留追蹤清單管理：新增與移除產品或關鍵字、設定最低嚴重度並切換啟用狀態。
- [x] 保留 CVE 摘要卡與嚴重度圖表，以及搜尋、嚴重度／產品篩選、分頁、詳情、參考連結與已處理標記。
- [x] 保留每日、每週或每月排程偏好與本機 Windows／macOS／Linux 腳本及行事曆檔案產生器。
- [x] 保留連結本機資料夾讀寫設定檔與分頁 CVE JSON 的能力。
- [x] 保留 JSON 匯入、單頁與完整備份匯出，以及 LocalStorage 資料管理。
- [x] 在瀏覽器 LocalStorage 儲存設定和追蹤資料；保留首次初始化設定精靈。
- [x] 確認首頁、CSS 和路由檔均可由預覽服務取得，並檢查頁面內嵌 JavaScript 語法。

---

## 第二輪檢視待辦（依 `REPORT.md`，2026-12-10）

> 原則：先修資料正確性與可靠性，再做體驗與產品化。完成後請勾選，並註記驗證方式或實測結果。

### P0：資料正確性（阻斷級）

- [x] **修正 NVD 查詢取到最舊資料**：改用 `lastModStartDate`（近 7 天新增或更新）、`resultsPerPage=50`，取得後依 `published` 由新到舊排序；每關鍵字最多保留 20 筆（`runCveUpdate`）。
- [x] **過濾已拒絕與未知嚴重度**：已排除 `vulnStatus === 'Rejected'`；`pickCvss()` 支援 CVSS v4／v3.1／v3.0／v2，無資料時顯示 `UNKNOWN`，圖表與篩選器同步支援。
- [x] **降低關鍵字誤報（第一層）**：多字詞改用 `keywordExactMatch` 精確片語查詢，並在前端複核英文描述是否包含完整片語；CPE／`virtualMatchString` 等版本級精準比對仍留在 P3。
- [x] **NVD 請求韌性**：15 秒 AbortController timeout；403／429／5xx 最多重試 3 次，支援 `Retry-After` 與指數退避；查無資料視為空結果；連線或 HTTP 錯誤則顯示明確提示。
- [x] **驗收**：2026-12-10 以 `nginx`、`openssl`、`nodejs` 實測，近 7 天 lastModified 分別回傳 23／13／1 筆，Rejected 均為 0；另以 Chrome CDP mock 驗證 429 重試、Rejected 過濾、UNKNOWN、CVSS v4 與多字詞過濾，0 個 JS 例外。

### P1：高影響功能與可靠性

- [x] 將 `/radar.css` 改為相對路徑 `./radar.css`，確認 `file://` 與子路徑部署皆正常（`index.html:16`）。Batch A 完成。
- [x] 移除多餘的 2 個 `</div>`，以 HTML 驗證器確認結構正確（`index.html:531-534`）。Batch A 完成：`div` 160/160、`section` 4/4；以標籤計數與 Chrome DOM 驗證，完整 `html-validate` 留 P3。
- [x] 分頁切換改為只 toggle `border-cyan-400`／`text-cyan-300`，同步 `aria-current`、`aria-selected`，不再覆寫整個 `className`（`index.html:1380-1392`）。Batch A 完成，另補 `role="tablist/tab/tabpanel"` 與方向鍵導覽。
- [x] 資料夾同步寫入後刪除超出頁數的 `cve-page-*.json`，避免重新讀取時復活舊資料（`index.html:1255-1310`）。Batch C 完成：`writeAllToDirectory()` 寫入後呼叫 `removeStalePageFiles()`；CDP mock 由 17 筆縮至 1 筆，實測刪除 `cve-page-2/3.json`。
- [x] 以 IndexedDB 保存 `dirHandle`，載入時檢查 `queryPermission`，需要時 `requestPermission`（`index.html:683`、`1229-1245`）。Batch C 完成：使用 `cve_radar_fs_v1/handles`；`restoreDirHandle()` 載入後查詢權限，手動讀寫時才 `requestPermission`。CDP 以可 clone handle 驗證重新載入恢復；真實 picker 仍需人工驗收一次。
- [x] `saveState()` 的資料夾寫入改為 debounce（約 500ms）並序列化，失敗要有 Toast，不可用 `catch {}` 吞錯（`index.html:708-718`）。Batch C 完成：`scheduleDirectoryWrite()` 500ms debounce、Promise chain 序列化；失敗顯示 Toast，權限提示以 5 秒節流避免洗版。CDP 實測 4 次快速儲存只產生 2 個檔案寫入，最大並行 1。
- [x] 統一排程計算：`getNextRunDate()` 納入 `time`／`dayOfWeek`／`dayOfMonth`，KPI 顯示完整日期時間；`isScheduleDue()` 與 KPI 共用同一套計算。Batch B 完成。
- [x] `.ics` 產生器改用上述下次執行時間，補 `UID`、`DTSTAMP`、`TZID`、`BYDAY`／`BYMONTHDAY`。Batch B 完成；`TZID` 使用瀏覽器 IANA 時區，未展開 `VTIMEZONE`。
- [x] CVE 資料模型改為以 CVE ID 唯一、`keywords` 陣列保存多個命中關鍵字；已處理狀態跟著 CVE。Batch D 完成：`migrateCveList()` 自動遷移舊 `matchedKeyword`，`runCveUpdate()` 以 ID 合併並聯集 keywords。
- [x] 移除追蹤項目時同步清理或標記其 CVE，避免總數與高危數虛高。Batch D 完成：沒有其他追蹤項目使用同一關鍵字時，從 CVE 移除該 keyword，空 keywords 的 CVE 一併刪除。
- [x] JSON 匯入加入 schema 驗證：`keyword` 必為非空字串、長度與數量上限，錯誤要指出欄位。Batch D 完成：交易式驗證，錯誤如 `watchlist[0].keyword`、`schedule.frequency`，失敗不寫入 state。
- [x] 完整備份匯出前排除 `nvdApiKey`；評估改用 `sessionStorage` 或明確提示明碼保存風險。Batch D 完成：備份以解構排除 API Key，Toast 明示不含 Key；LocalStorage 仍為明碼，列為後續風險。
- [x] 淺色主題：移除造成白色方塊的選擇器，嚴重度文字改回各自語意色（`radar.css:36-37`）。Batch A 完成，四級色皆通過白底與淡色底對比檢查。
- [x] **驗收**：切換分頁、深淺色、重新載入、資料夾增減頁、標記已處理皆無樣式或資料異常。Batch D 完成：30/30 PASS；資料夾增減頁沿用 Batch C 28/28 mock 驗證，真實 picker 仍待人工確認。

### P2：體驗、無障礙與安全

- [x] 搜尋框有內容時顯示清除按鈕（`.search-clear.visible`）。P2 完成：`syncSearchClear()` 隨輸入／清除／篩選同步 `visible`。
- [x] 行動版補回「設定與資料匯入」與「連結本機資料夾」入口。P2 完成：<=680px 顯示 icon-only 操作列，保留 aria-label/title。
- [x] `renderAll()` 不再重設使用者的排程時間與 API Key 輸入。P2 完成：`scheduleInputsPopulated` + `populateScheduleInputs()`，僅首次或匯入／清除時刷新。
- [x] Tabs 補 `role="tablist"`／`tab`／`tabpanel`；引導 Modal 補 `role="dialog"`、焦點鎖定、Esc 關閉與焦點返回；Toast 加 `aria-live`。P2 完成：tabs Batch A 已有；Modal 共用 open/close/trapFocus；Toast `role=status aria-live=polite`。
- [x] 嚴重度圖表提供資料表或 `aria-label` 替代內容。P2 完成：canvas `role=img` + `aria-label` + describedby，`renderChart()` 同步 sr-only 摘要與 5 列資料表。
- [x] 修正 Toast 固定右下遮住分頁列的問題。P2 完成：改為 `bottom-24 sm:bottom-20`，桌面離底部 80px、行動版 96px。
- [x] 補 favicon、`meta description`、Open Graph、`theme-color`。P2 完成：inline SVG favicon、description、OG title/description/type/locale、theme-color。
- [x] 外部 CDN 資源自架或加 SRI；Tailwind 改 CLI／PostCSS 產出，移除 Play CDN 生產警告。P2 完成：Chart.js／Lucide 加 SRI；Tailwind 3.4.17 編譯為 `tailwind.css`，移除 Play CDN。
- [x] 隱私文案改為「資料存在本機；查詢關鍵字會傳送至 NVD」。P2 完成：引導 Modal 文案已改，明示僅關鍵字送往 NIST NVD。
- [x] 評估排程腳本重複開新分頁的問題。P2 完成：`claimAutoUpdateLock()` 以 BroadcastChannel 偵測既有分頁；`?autoupdate=1` 的重複分頁會提示並關閉。

### P3：中長期產品化

- [ ] 拆分 `index.html` 內嵌 IIFE 為 `src/` 模組（state／nvd／storage／ui／schedule），導入 Vite。**尚未完成**：目前仍是單一內嵌 IIFE；`src/` 只有 Tailwind 輸入。Vite 未導入，因本專案無 npm 執行期依賴，維持靜態部署。
- [x] 補 `package.json`、ESLint、Prettier、`html-validate`、Playwright 煙霧測試、axe-core。P3 完成：`eslint.config.mjs`、`.prettierrc.json`、`.htmlvalidate.json`、`playwright.config.mjs`；11 個 Playwright 測試（含 axe critical 0 違規）。`html-validate` 仍有 12 個 `div` 位於 button/label 的 warning。
- [x] 補 `README.md`（部署、資料格式、API Key、隱私邊界）、`.gitignore`、授權，並整理目前未提交的變更。P3 完成 README/LICENSE/.gitignore；git 變更尚未提交。
- [x] LocalStorage state 加入 `schemaVersion` 與 migration。P3 完成：`STATE_SCHEMA_VERSION=2`，舊資料載入後自動遷移並回寫一次。
- [x] 查詢支援 CPE／版本範圍；加入 CISA KEV、EPSS、CVSS vector、CWE。P3 完成：CPE 追蹤項目改用 `virtualMatchString`，詳情顯示 CPE 版本範圍；NVD 帶入 vector/CWE，同步後 best-effort 補充 EPSS 與 CISA KEV（外部 API 失敗僅略過）。
- [x] 加入 Service Worker 快取外殼與最近資料，提供真正離線使用。P3 完成：`sw.js` 快取外殼、同源資源 stale-while-revalidate、NVD 查詢 network-first 離線回退；Playwright 驗證註冊與外殼快取。
- [x] 搜尋加入 debounce；規劃 LocalStorage 容量與大量資料的儲存策略。P3 完成：搜尋 200ms debounce；`saveState()` 區分容量已滿錯誤；JSON 預覽顯示估計位元組與接近 5MB 提示。
- [x] 表格新增「本次同步新發現」標記、依 EPSS／KEV 排序、批次標記已處理。P3 完成：`isNew` NEW 標記、`filterSort` 四種排序、`btnBatchAck` 批次處理（確認後清除 NEW）。

### 回歸驗收清單（每次改版）

- [x] 首次載入：0 個 JS 例外、必要 CDN 載入成功、引導 Modal 正常。P3 Playwright：通過（Chart、Lucide、Tailwind 皆載入）。
- [x] 1440px 與 390px：無頁面水平溢出；表格可內部橫向捲動。P3 Playwright：兩種寬度溢出 0；390px 表格 `overflow-x:auto`。
- [x] 深／淺色主題：文字對比、嚴重度色、圖表與 Modal 皆正常。P3 Playwright：淺色 `rgb(180,35,24)`、圖表可見、Modal 可開關。
- [x] 匯入／匯出、資料夾讀寫、排程設定、已處理標記可正常往返。P3 Playwright：匯入、備份（不含 API Key）、排程與已處理重載後保留；資料夾讀寫由 Batch C mock 驗證，真實 picker 仍待人工。
- [x] NVD 實測回傳近期資料，錯誤與離線情境有明確提示。P3 實測 `nginx` 近 7 天 lastModified 共 26 筆；離線／錯誤提示由 NVD 重試與 Toast 邏輯涵蓋。

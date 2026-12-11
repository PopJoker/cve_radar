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

---

## 第三輪檢視待辦（依 `REPORT.md`，2026-12-11）

> 來源：2026-12-11 程式碼檢視。本次為靜態閱讀＋`npm run lint`＋`npm run validate:html`，未執行 Playwright；詳細說明與重現路徑見 `REPORT.md`。
> 原則：先修資料信任邊界與「壞掉卻不報錯」的路徑，再處理資料可靠性、隱私與工具鏈。完成後請勾選並註記驗證方式。

### P0：安全與功能失效

- [x] **資料夾匯入改走既有 normalize**：`readFromDirectoryIfExists()`（`index.html:2145-2197`）直接指派 `parsed.watchlist`（2168）、合併 `parsed.schedule`（2169）、`state.cves = loadedCves`（2189）。改用 `normalizeWatchlistList`／`normalizeImportedSchedule`／`normalizeCveRecord`，並讓 `loadState()`（758）也修復已寫入的壞資料。**2026-12-11 完成**：config 改用 `sanitizeWatchlist()`／`sanitizeSchedule()`，分頁逐筆走 `normalizeCveRecord()` 後以 `mergeCveList()` 去重，`loadState()` 同步修復；內嵌 script 語法檢查通過。
  - 待驗證：手動放入含 `"keyword": 123`、`"score": "<img onerror=...>"`、`"published": 123` 的 `cve-page-1.json`，頁面不應崩潰、不應執行腳本。
- [x] **CVE 表格轉義 `score`**：`renderCveTable()`（1583）的 `${cve.score ? ...}` 未經 `escapeHtml`，是上述 XSS 的實際輸出點。**2026-12-11 完成**：改為 `escapeHtml(cve.score)`。
- [x] **references 只允許安全 scheme**：`normalizeCveRecord()`（887-905）接受任意字串，`showCveDetail()`（2603-2605）直接放進 `href`。用 `new URL()` 檢查 `http:`／`https:`（必要時 `mailto:`），不合法就顯示純文字。**2026-12-11 完成**：新增 `isSafeReferenceUrl()`，匯入驗證與詳情渲染兩層都過濾；嚴格匯入會回報欄位錯誤。
- [x] **修正 .sh 產生器**：`downloadUnixScannerSh()`（2777）模板字串中的 `${Package}` 會被 JS 插值，點「Mac / Linux (.sh)」拋 `ReferenceError`。改用 `String.raw` 或轉義為 `\${Package}`，並補測試。**2026-12-11 完成**：改用 `String.raw` + 事後 `replace()` 還原 `${Package}`，同時保留 Python regex 的反斜線；已補 `tests/regression.spec.mjs` 下載內容測試。
- [x] **Chart.js 不存在時降級**：`renderChart()`（1484）直接 `new Chart(...)`；CDN 失敗會讓 `renderAll()` 後續全部不執行。加 `typeof Chart === 'undefined'` 防護與替代訊息。**2026-12-11 完成**：加防護並保留 sr-only 摘要與資料表，圖表失敗不再中斷 `renderAll()`。

### P1：資料遺失與錯誤行為

- [x] **Service Worker 外部情資不再永久過期**：`sw.js:82-96` 對非 NVD 外部資源 cache-first，EPSS／KEV 永遠拿到第一次的快取；`DATA_CACHE` 無上限／TTL，且清除資料不會清 cache。activate（19-22）也會刪除同 origin 其他應用的 cache，應只刪自己的前綴。**2026-12-11 完成**：NVD／EPSS／KEV 改 network-first，資料快取上限 60 筆，activate 只刪 `cve-radar-*` 舊版；opaque 字型可快取，並補齊錯誤回應與 `cache.put` rejection 處理；`CACHE_VERSION` 升為 `cve-radar-v2`。
- [x] **`runCveUpdate()` 包 try/finally**（1870-2002）：任何錯誤（例如 1983 的 `renderAll()`）都必須重設 `isUpdating`、按鈕與 spinner，否則永久卡在「更新中」。**2026-12-11 完成**：整段包 `try/catch/finally`，錯誤顯示 Toast 並在 finally 還原 UI、釋放更新鎖。
- [x] **開發伺服器路徑檢查**：`scripts/serve.mjs:21-23` 先 `decodeURIComponent` 後只比 `startsWith(root)`；補上結尾路徑分隔符並拒絕 dotfile／非白名單路徑，避免 `%2e%2e` 與同前綴兄弟目錄。**2026-12-11 完成**：改用 `rootWithSep` 比對，並阻擋 dotfile 與 `node_modules`；ESLint 通過。
- [x] **LocalStorage 容量策略**：`MAX_CVES=5000` × 5000 字元描述遠超 5MB；`saveState()`（767-778）容量錯誤只跳 toast，重載即遺失。加入淘汰策略、失敗時明確標示未保存，長期評估改存 IndexedDB。**2026-12-11 完成**：改為混合式儲存。`cve_radar_data_v1/kv` 的 `cves` 存 CVE 清單（150ms debounce + Promise chain 序列化），LocalStorage 只存設定（`cves: []`）；首次載入會把舊版 LocalStorage 的 CVE 自動遷移。IndexedDB 不可用時退回舊路徑（整包 LocalStorage，容量不足先縮短 >800 字描述、再移除最舊 10% CVE）。跨分頁以 `cve_radar_state_rev_v1` revision key 同步，`pagehide` 會 flush 待寫資料，「清除全部資料」同時清 LocalStorage 與 IndexedDB。測試：`tests/regression.spec.mjs`「CVE 清單存於 IndexedDB…」。
- [x] **選資料夾不可無確認覆蓋**：`pickLocalFolder()`（2061-2094）自動讀取並覆蓋目前 state；分頁資料只 concat 未去重，應走 `mergeCveList`。**2026-12-11 完成**：已有資料時先 `confirm()`，取消則不連結；分頁資料以 `mergeCveList()` 去重並限制 `MAX_CVES`。
- [x] **資料夾 config schema 一致**：`writeAllToDirectory()`（2121）寫 `schemaVersion: 1`，應使用 `STATE_SCHEMA_VERSION`；讀取時也要驗證版本。**2026-12-11 完成**：寫入改為 `STATE_SCHEMA_VERSION`；讀取時若版本高於目前支援版本會拒絕並提示。
- [x] **多分頁同步與自動更新鎖**：目前無 `storage` 事件同步（最後寫入者覆蓋）；`claimAutoUpdateLock()`（2979-3002）會被閒置分頁的 pong 永久擋住。改用 lease／`navigator.locks`，更新完成即釋放。**2026-12-11 完成**：改用 localStorage lease（90 秒 TTL、更新中每 30 秒續約），更新結束或 `pagehide` 即釋放；新增 `storage` 事件同步其他分頁的變更。

### P2：可靠性、隱私與體驗

- [x] 檔案 input 處理完清空 `value`（2888、2929），讓同一檔案可再次匯入。（2026-12-11 完成）
- [x] `loadState()` 遇到損壞 JSON（761-764）不要無聲重置；保留原始資料並提示可下載備份。（2026-12-11 完成）
- [x] `mergeCveRecords()` 的 `score || null`／`epss || null`（953、959）改用 `??`，避免 0 被當成不存在。（2026-12-11 完成）
- [x] `formatDate()` 檢查 `Number.isNaN(date.getTime())`，不要顯示 `Invalid Date`。（2026-12-11 完成）
- [x] `renderScheduleUI()`（1669、1675）不要每次 render 都重設尚未儲存的 select 值。（2026-12-11 完成）
- [x] 兩個 modal 同時開啟時，Escape 只關閉最上層；背景補 `inert`／`aria-hidden`，焦點返回要處理元素已被 re-render 的情況。（2026-12-11 完成）
- [x] `.ics`：UID 應每個排程唯一（目前固定，2860）、補 `VTIMEZONE`、長行依 RFC 5545 折行，並處理 `file://` 下的 placeholder URL。（2026-12-11 完成）
- [x] Google Fonts 隱私：README 稱不使用追蹤服務，但字型是第三方請求；改自架／系統字型或修正文案。（2026-12-11 完成）
- [x] NVD API Key 仍明碼存 localStorage（README 已說明）；評估 `sessionStorage` 或僅存記憶體。（2026-12-11 完成）
- [x] CDN script 加 `defer` 與 `onerror` 降級，避免 head 同步阻塞。（2026-12-11 完成）
- [x] `sw.js` 細節：navigation 快取檢查 `response.ok`；處理 `cache.put` rejection；無快取時不要 `respondWith(undefined)`；opaque 字型的快取行為與註解不符。（2026-12-11 完成）
- [x] `nvdFetchJson()` 不要一律把 404 當空結果；`lastModStartDate` 補時區尾碼。（2026-12-11 完成）
- [x] `tailwind.css` 是已提交的產物；CI 加 `git diff --exit-code tailwind.css` 或不再提交。（2026-12-11 完成）
- [x] `package.json` 補 `engines`（Node 18+）；評估 `structuredClone`／`AbortSignal.timeout` 的瀏覽器支援。（2026-12-11 完成）

### P3：工具鏈、無障礙與維護性

- [x] **讓 `index.html` 內嵌 script 進入 lint**：目前 ESLint 只涵蓋 `**/*.js|mjs`（`eslint.config.mjs:10`），約 1500 行主程式完全沒檢查。可先加 `eslint-plugin-html`，長期抽成 `src/` 模組（與上方模組化為同一項）。（2026-12-11 完成）
- [x] 測試移除外部 CDN 依賴（`tests/regression.spec.mjs:16-21` 斷言 Chart／lucide／Tailwind 載入），改用 route interception 或本地 stub。（2026-12-11 完成）
- [x] Playwright 不要寫死 `channel: 'chrome'`；考慮全部測試都 `serviceWorkers: 'block'`（目前只有 `tests/p3.spec.mjs`）。（2026-12-11 完成）
- [x] 修正 html-validate 的 12 個 warning：`<div>` 位於 `<button>`／`<label>`（349、350、353、354、357、358、381、389、433、442、451、592 行），內層改 `span` 或調整結構。（2026-12-11 完成）
- [x] 無障礙：`dropZoneStorage`（2880）不可鍵盤聚焦；移除或更新死元素 `#sidebarStorageNote`（76）；`btnFolderSync` 的 aria-label（77）隨資料夾名稱更新；`progressBanner` 補 `aria-live`／`aria-busy`；檢查極窄寬度下行動版 `side-bottom` 與 brand 重疊。（2026-12-11 完成）
- [x] 評估加入 CSP（目前沒有），作為 XSS 的第二道防線。（2026-12-11 完成）

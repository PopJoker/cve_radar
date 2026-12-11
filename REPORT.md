# CVE Radar 程式碼檢視報告

- 日期：2026-12-11
- 範圍：整個專案（重點為 `index.html` 內嵌主程式、`sw.js`、`scripts/serve.mjs`、`tests/`、工具設定）
- 方法：靜態閱讀 + `npm run lint` + `npm run validate:html`
- 基準：`git` 工作樹乾淨，最新 commit `4d5422f`
- **限制**：本次未執行 Playwright（需要 Chrome 與外部 CDN 網路）。以下問題多數是可由程式碼路徑直接推導，但仍建議在瀏覽器中實際重現一次。

## 驗證結果摘要

| 檢查 | 結果 |
| --- | --- |
| `npm run lint` | 通過 |
| `npm run validate:html` | 0 errors、12 warnings（皆為 `<div>` 置於 `<button>`/`<label>` 內） |
| `npm test` | 未執行 |

整體印象：這份程式碼在「正常路徑」的防禦做得不錯（輸出多數有轉義、匯入 JSON 有交易式驗證、資料夾寫入有序列化），但目前有幾條**資料信任邊界不一致**的路徑，會把惡意或損壞的資料直接餵給渲染層；另外有數個「失敗後卡死／永久快取」的可靠性問題。以下依嚴重度排列。

---

## P0 ─ 高風險（安全或功能完全失效）

### 1. 本機資料夾匯入完全繞過驗證 → XSS 與整頁崩潰

`index.html` 的 `readFromDirectoryIfExists()`（約 2145-2197）是唯一一條「不驗證就套用」的資料入口：

- 2168：`state.watchlist = parsed.watchlist`
- 2169：`state.schedule = { ...state.schedule, ...(parsed.schedule || {}) }`
- 2189：`state.cves = loadedCves`（分頁檔直接 concat）

相對地，JSON 匯入走的是 `normalizeWatchlistList`、`normalizeImportedSchedule`、`buildImportedCves`/`normalizeCveRecord` 的驗證流程。資料夾路徑則沒有。

可觸發的後果：

- **XSS**：`renderCveTable()` 1583 行把 `cve.score` 未經 `escapeHtml` 直接插進 `innerHTML`：
  ```js
  ${cve.score ? `(${cve.score})` : ''}
  ```
  只要資料夾裡的 `cve-page-*.json` 有 `"score": "<img src=x onerror=...>"`，開啟頁面即執行。
- **整頁崩潰**：`renderWatchlist()` 1623 行 `item.keyword.toLowerCase()`；keyword 不是字串時丟 `TypeError`，`renderAll()` 中斷，後面所有區塊都不更新。watchlist 的刪除／新增範例等 handler 也有同樣的 `.trim()`/`.toLowerCase()`。
- `renderCveTable()` 1587 行 `(cve.published || '').slice(0, 10)`；`published` 非字串時崩潰。
- `keywords` 內含非字串時，產品篩選與比對的 `toLowerCase()` 也會崩潰。

更嚴重的是它會**落地**：讀入後 `saveState()` 寫進 localStorage，而 `loadState()`（758 行）對 watchlist 只檢查 `Array.isArray`，所以壞資料每次載入都會重新弄壞頁面，直到使用者手動清除儲存。

建議：資料夾與 JSON 匯入共用同一組 normalize 函式（逐筆過濾、限制長度、型別檢查），且 `loadState()` 也要跑一次同樣的修復；渲染層對 `score` 等欄位一律 `escapeHtml` 或改用 `textContent`。

### 2. references 的 `javascript:` URL → 點擊即 XSS

`normalizeCveRecord()`（約 887-905）對 references 只檢查「非空字串且 ≤ 2048」，不檢查 scheme。`showCveDetail()` 2603-2605 行把它們組進 `innerHTML`：

```js
href="${escapeHtml(u)}"
```

`escapeHtml` 只處理 HTML 特殊字元，不會阻擋 `javascript:`。匯入含 `javascript:alert(document.domain)` 的 JSON（或上述無驗證的資料夾檔）後，使用者一點參考連結就執行。

建議：只允許 `http:`/`https:`（必要時加 `mailto:`），用 `new URL()` 解析後檢查 `protocol`；不合法就改成純文字或略過。

### 3. Mac / Linux 掃描腳本產生器直接拋錯，按鈕沒有反應

`downloadUnixScannerSh()` 用 JS 模板字串組 shell 內容，但內含 Python 片段（約 2777 行）：

```js
['dpkg-query', '-W', '-f=${Package}\n']
```

`${Package}` 會被 JS 當成插值求值，於是 `ReferenceError: Package is not defined`，函式在建立下載內容時就失敗，使用者點「Mac / Linux (.sh)」不會得到任何檔案。Windows PowerShell 版本用 `String.raw` 且沒有 `${`，所以正常。

建議：改寫成 `String.raw`，或把 `${` 轉義為 `\${`；並替這個產生器加一個單元測試（比對輸出不應拋錯、應含預期內容）。

### 4. Chart.js 載入失敗 → 整個 UI 初始化失敗

`renderChart()` 1484 行直接 `new Chart(...)`，沒有 `typeof Chart !== 'undefined'` 的檢查。CDN 被阻擋、離線且未快取、或 SRI 不符時：

- `renderAll()` 在 `renderChart()` 就拋錯，
- 後面的產品篩選、CVE 表格、追蹤清單、KPI、排程 UI 全部不會更新，
- 使用者看到的是半空的儀表板。

`lucide` 有 `window.lucide` 的防護，Chart.js 沒有。

建議：`if (typeof Chart === 'undefined') { 顯示圖表降級訊息; return; }`，並讓 `renderAll()` 各區塊之間互不影響（例如每個 render 包 try/catch 或改用 `Promise.allSettled` 概念）。

---

## P1 ─ 重要（資料遺失、錯誤行為、安全性弱點）

### 5. Service Worker 讓外部情資永久過期，且會誤刪其他應用的 cache

`sw.js`：

- 82-96 行：非 NVD 的外部請求一律 cache-first。EPSS API 與 CISA KEV 的 URL 是固定的，**第一次下載後就永遠拿到舊資料**，即使線上也不會更新；KEV 新增的漏洞永遠不會出現。
- `DATA_CACHE` 沒有上限、沒有 TTL；「清除所有資料」只清 localStorage，不會清 Cache Storage（隱私與容量問題）。
- activate（19-22 行）刪除「所有不以 `cve-radar-v1` 開頭」的 cache。同一 origin 下若還有其他應用（例如部署在同網域的其他 PWA），它們的 cache 會被一併刪除。

建議：情資類請求改用 network-first（或 stale-while-revalidate 並限制資料年齡）；cache 加上筆數/大小上限與版本化；activate 只刪除自己命名前綴的 cache。

### 6. `runCveUpdate()` 沒有 try/finally → 一次錯誤就永久卡死

約 1870-2002 行。`isUpdating = true` 之後，若任何未捕捉的錯誤發生（最典型的是 1983 行的 `renderAll()`，例如 Chart.js 不存在），函式直接跳出：

- `isUpdating` 永遠是 true，
- 更新按鈕保持 disabled、spinner 不會停，
- 之後無法再啟動任何更新，只能重新整理。

建議：整段包 `try { ... } finally { isUpdating = false; 還原按鈕與 spinner; }`，錯誤用 toast 顯示。

### 7. 開發伺服器可讀取專案外檔案，並直接服務 `.git`、`node_modules`

`scripts/serve.mjs`：

- 21 行先 `decodeURIComponent`，22-23 行只檢查 `filePath.startsWith(root)`，少了路徑分隔符。
- 因此 root 若是 `...\cve_radar`，同前綴的 `...\cve_radar2\secret.txt`（或任何 `cve_radar*` 目錄）都通過檢查。
- `%2e%2e` 在 `decodeURIComponent` 後才變成 `..`，`new URL()` 的正規化已經來不及處理。
- 伺服器也會直接提供 `/.git/config`、`/node_modules/...` 等內容。

雖然這只是開發用伺服器，但預設綁定 localhost 之外的風險、以及與其他專案同名的機率都值得處理。

建議：`const rootWithSep = root.endsWith(sep) ? root : root + sep; filePath === root || filePath.startsWith(rootWithSep)`；並拒絕 dotfile／非白名單路徑（或限定只服務已知靜態檔案）。

### 8. LocalStorage 容量遠小於資料上限 → 無聲的資料遺失

- `MAX_CVES = 5000` 且 `MAX_DESCRIPTION_LENGTH = 5000`，最壞情況是數十 MB，但 localStorage 多數瀏覽器只有約 5 MB。
- `saveState()`（767-778 行）遇到 `QuotaExceededError` 只跳 toast，記憶體中的 state 仍是新值。使用者繼續操作、以為已保存，重新載入後新資料全部消失，而且沒有任何復原機制。
- 沒有淘汰策略（舊 CVE、過長描述、最少使用的項目），只靠匯出預覽的容量估算提醒。

建議：寫入前先量化容量並淘汰最舊／最低相關資料；寫入失敗時要回滾 UI 狀態或明確標示「未保存」；長期可考慮改用 IndexedDB 存 CVE 資料。

### 9. 選擇資料夾會無確認覆蓋目前資料，分頁資料也未去重

`pickLocalFolder()`（2061-2094）選到資料夾後直接 `readFromDirectoryIfExists()`：

- 目前記憶體與 localStorage 的狀態會被覆蓋，沒有確認對話框。
- 分頁檔讀入時只是 `[...parsed.cves, ...pageCves]`，沒有走 `mergeCveList`，同一個 CVE ID 會重複出現在表格中。

建議：覆蓋前確認（或以合併取代覆蓋）；分頁資料也用相同的 ID 去重合併。

### 10. 資料夾設定檔的 schema 版本不一致

`writeAllToDirectory()` 2121 行寫出：

```json
{ "schemaVersion": 1, ... }
```

但 state 的 `STATE_SCHEMA_VERSION` 是 2；讀取時也不檢查版本。未來欄位變更時，舊檔會被當成新格式解讀，或新檔被舊版程式誤讀。

建議：寫入時使用 `STATE_SCHEMA_VERSION`，讀取時比對並在版本不支援時拒絕或遷移。

### 11. 多分頁使用與自動更新鎖的誤擋

- 只寫 localStorage，沒有 `storage` 事件同步；兩個分頁同時操作時最後寫入者覆蓋前者。
- `claimAutoUpdateLock()`（2979-3002）用 BroadcastChannel 的 pong 判斷「是否已有分頁在更新」。但任何曾開啟過自動更新、之後仍開著的分頁（即使已更新完、閒置中）都會回 pong，於是後續的自動更新永遠被跳過；兩個分頁同時嘗試時也可能互相擋掉。
- `window.close()` 對不是由腳本開啟的視窗通常無效，鎖不會因為它而釋放。

建議：鎖改用「持有者 + 期限（lease）」或 `navigator.locks`；更新完成即釋放；加入 `storage` 事件同步。

---

## P2 ─ 中等（可靠性、體驗、隱私）

12. **重新匯入同一檔案不會觸發**：`fileInputStorage`（2888 行）與入門畫面的 input（2929 行）在 change handler 內沒有清空 `value`。建議處理完後 `input.value = ''`。
13. **損壞的 localStorage 無聲重置**：`loadState()` 761-764 行 JSON 解析失敗就回預設值，使用者既不知道，也沒有機會匯出壞資料。建議保留原始字串並提示「已重置，可下載備份」。
14. **`mergeCveRecords()` 把 0 當不存在**：953、959 行 `score || null`、`epss || null`，CVSS 0.0（合法分數）與 EPSS 0 會被覆蓋成 null。建議改成 `??` 並明確檢查 `undefined`/`null`。
15. **`formatDate()` 的 try/catch 無效**：無效日期不會丟錯，只會顯示 `Invalid Date`。建議先驗證 `Number.isNaN(date.getTime())`。
16. **排程 UI 覆蓋未儲存的選擇**：`renderScheduleUI()` 每次 `renderAll()` 都重設每週/每月 select（1669、1675 行）。使用者選好但還沒按儲存時，任何更新都會把選擇洗掉。建議只在資料實際變更時重設，或保留目前選取。
17. **兩個 modal 同時開啟時 Escape 會一次關閉兩個**：2614-2619 行的 keydown handler 對所有開啟中的 modal 執行關閉。另外背景沒有 `inert`/`aria-hidden`，焦點返回的目標若已被 re-render 取代就失效。
18. **`.ics` 品質**：UID 固定 `cve-radar-schedule@local`（2860 行），每個排程在行事曆中會被視為同一事件；沒有 VTIMEZONE；長行沒有 RFC 5545 折行。`file://` 開啟時自動更新的 URL 只是 placeholder。
19. **Google Fonts 與 README 的隱私描述不一致**：README 說不使用追蹤服務，但 Google Fonts 是第三方請求（會帶出 IP 與 Referer）。建議自架字型或改用系統字型，或修正說明。
20. **NVD API Key 明碼存 localStorage**：README 已說明，但同一台機器上的其他腳本／XSS 都能讀取。若前述 XSS 被利用，Key 會直接外洩。可考慮 sessionStorage 或只在記憶體保存。
21. **CDN script 同步阻塞且無 fallback**：head 中的 Chart.js/lucide 沒有 `defer`、沒有 `onerror` 降級；任一 CDN 慢或失敗都會拖慢或破壞首屏。
22. **Service Worker 的其他細節**：
    - navigation 的 network-first 沒有檢查 `response.ok`，錯誤頁會被快取。
    - `cache.put()` 的 promise 沒有處理 rejection。
    - 同源離線且無快取時，`.catch(() => cached)` 會回 `undefined`，導致 `respondWith` 失敗。
    - 外部 opaque 字型的 `response.ok` 為 false，永遠不會被快取；程式註解與實際行為不符。
23. **404 一律視為空結果**：`nvdFetchJson()` 把 404 當成「沒有資料」。若 CVE ID 或端點打錯，會被誤認為「查無資料」而不是錯誤。
24. **`lastModStartDate` 沒有時區尾碼**：NVD 可能以 UTC 或伺服器時區解讀，造成邊界幾小時的漏抓。程式內註解稱已實測，但建議明確加 `Z`。
25. **`tailwind.css` 是產物且已提交**：改了 `index.html` 的 class 卻忘記 `npm run build:css` 時，樣式會靜默不同步。建議在 CI 加 `git diff --exit-code tailwind.css`，或不要提交產物。
26. **`package.json` 沒有 `engines`**：README 要求 Node 18+，但安裝時不會檢查。
27. **依賴較新的瀏覽器 API**：`structuredClone`、`AbortSignal.timeout`（後者有 catch）。若支援舊瀏覽器，需要 polyfill 或明確的錯誤訊息。

---

## P3 ─ 低（工具鏈、可存取性、維護性）

28. **ESLint 沒有檢查 `index.html` 內嵌的約 1500 行主程式**：`eslint.config.mjs` 只涵蓋 `**/*.js`、`**/*.mjs`。整個應用最重要的程式碼完全不在 lint 範圍內。這其實是 P2 等級的風險。建議抽出成 `src/*.js`（也是 TODO 中的 P3 模組化），或至少用 `eslint-plugin-html` 檢查內嵌 script。
29. **測試依賴外部 CDN**：`tests/regression.spec.mjs` 16-21 行斷言 Chart.js、lucide、Tailwind 從 CDN 載入。離線或 CDN 不穩時 CI 會紅。建議用 route interception / 本地 stub，或把測試拆成「需要網路」與「離線核心」兩組。
30. **Playwright 寫死 `channel: 'chrome'`**：沒有安裝 Chrome 的環境無法執行；可改為 `chrome` 優先、退回 bundled Chromium。
31. **只有 `tests/p3.spec.mjs` 設 `serviceWorkers: 'block'`**：其他測試可能被 Service Worker 的舊快取影響，造成偶發失敗。
32. **html-validate 的 12 個 warning**：`<div>` 放在 `<button>`/`<label>` 內（349、350、353、354、357、358、381、389、433、442、451、592 行）。`<button>` 只允許 phrasing content，目前雖可運作，但語意不正確，也影響部分輔助技術。建議把內層 `div` 改為 `span` 或調整結構。
33. **可存取性小問題**：
    - `dropZoneStorage` 是不可聚焦的 `div`（2880 行），鍵盤無法匯入檔案。
    - `#sidebarStorageNote`（76 行）是沒有被使用／更新的死元素。
    - `btnFolderSync` 的 aria-label（77 行）不會隨已選資料夾名稱更新。
    - `progressBanner` 沒有 `aria-live` / `aria-busy`，更新進度對螢幕閱讀器不可見。
    - 極窄寬度下行動版 `side-bottom` 與 brand 可能重疊。
34. **沒有 Content-Security-Policy**：目前有多個 inline script，加上 CDN 依賴；加上 CSP（至少 `script-src` 白名單）可以作為上述 XSS 的第二道防線。
35. **單一 3000 行檔案**：`index.html` 內嵌 IIFE 難以測試與 lint，是 TODO 中唯一未完成的 P3（拆成 `src/` 模組並考慮 Vite）。

---

## 已檢視且大致正確的部分

- 表格、追蹤清單、Toast、產品選單的輸出多數使用 `escapeHtml` 或 `textContent`（例外是上列的 `score` 與 references scheme）。
- JSON 匯入是交易式驗證：`handleJsonImport()`（2246-2289）先驗證再賦值，錯誤會指出欄位；CVE 有 ID 去重合併。
- 資料夾寫入有 500ms debounce、Promise chain 序列化、target handle 防切換競態；失敗有 Toast、權限提示有節流，也會刪除多餘的 `cve-page-N.json`。
- `dirHandle` 存在 IndexedDB，需要時才 `requestPermission`，權限狀態有反映在 UI。
- 備份匯出以解構排除 `nvdApiKey`；localStorage 容量錯誤有區分。
- NVD 查詢使用 `lastModStartDate`/`lastModEndDate`（近 7 天）、`keywordExactMatch`、CPE `virtualMatchString`、過濾 Rejected、CVSS v4/v3.1/v3.0/v2 fallback、403/429/5xx 重試（含 `Retry-After` 與指數退避）、15 秒 timeout；EPSS/KEV 補充失敗只略過。
- Modal 有共用的 open/close、`trapFocus`、Escape 關閉與焦點返回；tabs 有 role/aria-selected/aria-controls 與鍵盤導覽；圖表有 sr-only 摘要與資料表；toast 有 `aria-live`；KPI 卡片可鍵盤操作。
- CDN 資源有 SRI；外部連結有 `rel="noopener noreferrer"`；沒有 inline 事件屬性。
- 已有涵蓋 smoke、regression、p3、service worker 的 Playwright 測試。

---

## 建議處理順序

1. **先修資料信任邊界**：資料夾匯入改用 normalize（#1）、限制 reference scheme（#2）、`loadState` 修復（#1）。
2. **再修「壞掉但不會報錯」的功能**：.sh 產生器（#3）、Chart.js 防護（#4）、`runCveUpdate` 的 try/finally（#6）。
3. **資料可靠性**：容量與淘汰（#8）、多分頁同步與更新鎖（#11）、schema 版本（#10）。
4. **Service Worker 與開發伺服器**：#5、#7。
5. 其餘 P2/P3 可依使用頻率排入後續批次。

> 備註：本報告取代 `REPORT.md` 中 2026-12-10 的舊檢視內容。舊版仍可從 git 歷史取回。

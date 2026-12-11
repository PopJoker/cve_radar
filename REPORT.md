# CVE Radar 專案檢視報告

- **檢視日期**：2026-12-10
- **檢視範圍**：`index.html`、`radar.css`、`manus-routes.json`、`TODO.md`、Git 工作區狀態
- **檢視方式**：靜態原始碼審閱、HTML/JavaScript 語法檢查、本機靜態伺服器 + Headless Chrome 實際載入與互動測試（桌面 1440×1000、行動 390×844、深色/淺色主題）、NVD API 2.0 實際請求驗證

---

## 摘要

這是一個**純前端、單頁式、無後端的 CVE 追蹤儀表板**，完成度不錯：資訊架構清楚、深色主題質感佳、手機版有做底部導覽、JSON 匯入匯出與本機資料夾同步等「local-first」功能齊全，實際載入也沒有 JavaScript 例外。

但目前**不建議直接當成正式漏洞追蹤工具使用**，最關鍵的原因是：**即時偵測抓到的會是 NVD 最舊的資料，而不是最新漏洞**（實測 `nginx` 回傳 2009–2012 年的 CVE）。此外還有 HTML 結構錯誤、絕對路徑導致離線/子路徑部署失效、資料夾同步可能讀到過期分頁、排程到期判斷不正確、淺色主題語意色失效、行動版部分功能入口消失等問題。

整體評價：**功能展示 / 個人原型 7/10；正式上線就緒度 3/10**。詳見文末評分。

---

## 1. 專案概況

### 1.1 檔案組成

| 檔案 | 大小 | 角色 |
|---|---:|---|
| `index.html` | 94 KB / 1,862 行 | 全部 UI、樣式覆寫與應用邏輯（含約 1,200 行內嵌 IIFE） |
| `radar.css` | 16 KB / 52 行（長行壓縮風格） | 版面、主題、響應式與大量 `!important` 覆寫 |
| `manus-routes.json` | 68 B | 單一路由 `/` 的部署設定 |
| `TODO.md` | 1.1 KB | 改版待辦，目前全部勾選完成 |
| `.git` | — | 目前 `index.html` 有未提交修改，`TODO.md`、`manus-routes.json`、`radar.css` 為未追蹤檔案 |

沒有 `package.json`、`README`、`.gitignore`、測試、Lint 設定或建置流程。

### 1.2 技術架構

- 執行期 CDN：Tailwind CSS 3.4.17（Play CDN）、Chart.js 4.4.1、Lucide 0.460.0、Google Fonts（Inter / Noto Sans TC）
- 狀態：`localStorage`（`cve_radar_state_v1`）+ 主題鍵 `cve_radar_theme_v1`
- 資料來源：NVD REST API 2.0（`keywordSearch`）
- 本機整合：File System Access API（資料夾讀寫）、`<a download>` 匯出、Blob 下載 `.bat` / `.sh` / `.ics`
- 互動：四個分頁（總覽 / 追蹤項目 / 排程 / 資料與備份）、首次引導 Modal、CVE 詳情 Modal、Toast、進度橫幅

---

## 2. 運行驗證結果

### 2.1 驗證方式

1. 以 Node.js 靜態伺服器於 `http://127.0.0.1:8765/` 提供專案。
2. 以 Chrome Headless + DevTools Protocol 載入頁面，收集 Console、JS 例外、網路失敗。
3. 實際操作：載入離線樣本、新增追蹤項目、切換分頁、切換深/淺色、改變視窗尺寸。
4. 直接呼叫 NVD API 2.0，比對頁面查詢參數會取得的資料。

### 2.2 實測結果

| 檢查項目 | 結果 |
|---|---|
| 頁面載入 | ✅ `readyState=complete`，標題與版面正常 |
| JavaScript 例外 | ✅ 0 個 |
| 外部函式庫 | ✅ Chart.js、Lucide、Tailwind 皆載入成功 |
| 離線樣本 | ✅ 4 筆 CVE、KPI 4 / 高危 3、圖表正常 |
| 新增追蹤項目 | ✅ 寫入 LocalStorage，卡片即時更新 |
| 分頁切換 | ⚠️ 視覺上可切換，但按鈕 class 被整串覆寫、`aria-current` 未更新 |
| 主題切換 | ⚠️ 可切換；淺色主題嚴重度文字全變灰、標題區出現白色方塊 |
| 桌面版面 | ✅ 1440px 無水平溢出 |
| 行動版面 | ✅ 390px 無頁面水平溢出，表格可內部橫向捲動（970px / 368px） |
| 行動版功能入口 | ❌ 「設定與資料匯入」「連結本機資料夾」被隱藏且無替代入口 |
| 搜尋清除按鈕 | ❌ 永遠 `display:none`，輸入關鍵字後仍不出現 |
| HTML 結構 | ❌ `<div>` 開 151 / 閉 153，多出 2 個 `</div>`（`index.html:533-534`） |
| Console 警告 | ⚠️ `cdn.tailwindcss.com should not be used in production` |
| 資源錯誤 | ⚠️ `favicon.ico` 404（未設定 favicon） |
| 內嵌 JS 語法 | ✅ `node --check` 通過（約 54 KB） |

> 截圖僅用於本次檢視（桌面深色、桌面淺色、手機淺色），未納入版控。

### 2.3 NVD API 實際驗證（關鍵發現）

頁面的查詢是：

```js
keywordSearch=nginx&resultsPerPage=10   // index.html:1100-1102
```

實測回應：

```text
total = 511
CVE-2009-2629  2009-09-15
CVE-2009-3896  2009-11-24
CVE-2009-3898  2009-11-24
CVE-2009-4487  2010-01-13
CVE-2010-2263  2010-06-15
CVE-2010-2266  2010-06-15
CVE-2011-4315  2011-12-08
CVE-2012-1180  2012-04-17
CVE-2012-2089  2012-04-17
CVE-2011-4963  2012-07-26
```

NVD API 2.0 在未指定日期範圍時，會從最舊資料開始回傳。頁面只取前 10 筆，因此**「立即偵測」實際上是在抓十幾年前的漏洞**，對「雷達」用途是致命的。加上 `pubStartDate` 後（例如近 90 天），實測可正常取得近期 CVE。

---

## 3. 優點

1. **local-first、無後端**：設定與資料都存在瀏覽器，不用註冊、不用伺服器，適合個人或小型團隊快速使用。
2. **資訊架構清楚**：左側工作區導覽 + 四個明確分頁，KPI → 圖表 → 清單 → 管理的動線合理。
3. **深色主題完成度高**：間距、字級、卡片層次與藍色系一致，看起來像成熟產品；也有做主題持久化與載入前 FOUC 防止（`index.html:17`）。
4. **行動版有認真處理**：側欄在 680px 以下改成頂部四格導覽，表格改成可橫向捲動並加上提示；實測沒有頁面級水平溢出。
5. **可用性細節**：KPI 卡片可點擊篩選、圖表可點長條篩選、`focus-visible` 有自訂輪廓、Toast 訊息有 escape、空狀態有說明。
6. **功能面完整**：追蹤清單新增/停用/移除、最低嚴重度、搜尋/篩選/分頁、詳情 Modal、已處理標記、排程偏好、本機腳本與 `.ics` 產生、JSON 匯入/匯出/備份、資料夾讀寫、離線樣本。
7. **有基本安全意識**：以 `textContent` / `escapeHtml` 輸出使用者與外部資料，Modal 有 `aria-modal`、外部連結有 `rel="noopener noreferrer"`。
8. **無 JS 例外**：實測載入與主要互動都穩定，代表基本事件綁定與 DOM id 對應正確。

---

## 4. 缺點與風險

以下依影響程度分級。位置以目前 `index.html` / `radar.css` 行號為準。

### P0：資料正確性（會讓產品失去意義）

| # | 問題 | 位置 | 影響 |
|---|---|---|---|
| P0-1 | **NVD 查詢取到最舊 10 筆**，未加 `pubStartDate` / `lastModStartDate`，也未依日期排序後取最新 | `index.html:1100-1102`、`1110` | 「立即偵測」幾乎不會看到新漏洞；實測 nginx 全為 2009–2012 年資料 |
| P0-2 | 每個關鍵字只抓 10 筆，且 `keywordSearch` 會命中描述文字，誤報多 | `index.html:1101-1102` | 覆蓋率低、雜訊高；`nodejs` 可能命中只是提到 Node.js 的 CVE |
| P0-3 | 無嚴重度資料時預設為 `MEDIUM` | `index.html:1118` | 未知風險被錯誤標成中危，可能掩蓋真正需要人工判讀的項目 |

### P1：高影響功能／可靠性

| # | 問題 | 位置 | 影響 |
|---|---|---|---|
| P1-1 | CSS 使用絕對路徑 `/radar.css` | `index.html:16` | 以 `file://` 直接開啟、或部署在 GitHub Pages 專案子路徑時樣式全失；與「純本機」定位矛盾 |
| P1-2 | HTML 多 2 個 `</div>` | `index.html:531-534` | 無效 HTML，瀏覽器容錯後 DOM 結構與預期不同，後續維護易踩雷 |
| P1-3 | 分頁切換把整個 `className` 覆寫成 Tailwind 字串 | `index.html:1380-1392`（尤其 `1385`） | 側欄 `.tab-btn` 樣式被破壞；活躍狀態改靠 `border-cyan-400` 但原本 CSS 依賴同一 class，視覺不一致；`aria-current` 永遠停在 dashboard |
| P1-4 | 資料夾同步**不會刪除多餘的舊分頁檔**，讀取時又串接所有 `cve-page-*.json` | 寫入 `1265-1275`、讀取 `1296-1298` | CVE 變少後再讀取，會把已刪除的舊資料載回來，造成資料幽靈與重複 |
| P1-5 | 資料夾 handle 只存在記憶體，重新整理即遺失；也未重檢查權限 | `683`、`1229-1245` | 每次重新載入都要重新授權；handle 過期時寫入失敗被 `catch {}` 吞掉 |
| P1-6 | `saveState()` 每次狀態變更都非同步重寫「設定 + 所有分頁」，且不 await | `708-718`、`1255-1279` | 切換已處理、停用追蹤都會全量寫檔；連續操作可能競態、卡頓、部分寫入 |
| P1-7 | 排程到期判斷只用「上次同步 + 1/7/30 天」，忽略偏好時間與每週/每月指定日 | `769-780`、`836-839` | 顯示的「下次建議檢查 12/11 09:00」與實際觸發時間（12/11 05:53）不一致；週/月設定形同只在腳本中生效 |
| P1-8 | 同一 CVE 可因多個關鍵字出現多列；詳情與「已處理」只依 `c.id` 查找 | 合併鍵 `1090`、`1531`、`1558` | 點詳情可能開到另一個關鍵字的分身；標記已處理只影響其中一列；KPI 與圖表計的是「列」不是「不重複 CVE」 |
| P1-9 | 移除追蹤項目不會清理其 CVE | `1458-1466` | 總數與高危數永遠偏高，清單殘留已不再追蹤的產品 |
| P1-10 | 匯入 JSON 幾乎不驗證 schema | `1348-1376` | 任意 JSON 可能讓 `watchlist` 的 `keyword` 變成物件，後續 `toLowerCase()` 直接拋錯；大量資料也可能塞爆 LocalStorage |
| P1-11 | 「完整 JSON 備份」會把 NVD API Key 一起匯出 | `1786-1789` | 備份檔若分享或上傳，API Key 一併外洩；Key 本身也以明文存在 LocalStorage |
| P1-12 | `.ics` 產生器硬編碼 `DTSTART:20261209T090000`，且缺少 `UID`、`DTSTAMP`、時區與 `BYDAY`/`BYMONTHDAY` | `1754-1771` | 與使用者選擇的時間/週期不符；部分行事曆客戶端可能拒絕或重複匯入 |

### P2：中影響／UX 與無障礙

| # | 問題 | 位置 | 影響 |
|---|---|---|---|
| P2-1 | 淺色主題把所有嚴重度文字色壓成同一灰 | `radar.css:37` | CRITICAL / HIGH / MEDIUM / LOW 只剩背景色差，失去快速辨識與色覺友善性 |
| P2-2 | 淺色主題標題區出現突兀白色方塊 | `radar.css:36` 的 `#view-dashboard>div:first-child>div{background:#fff!important}` | 實測畫面中標題文字被一塊不完整白底切斷，看起來像壞版 |
| P2-3 | 搜尋清除按鈕從未加上 `.visible` | `index.html:203`、`1493-1498`；`radar.css:10` | 按鈕永遠隱藏，使用者只能手動刪字 |
| P2-4 | 行動版隱藏「設定與資料匯入」「連結本機資料夾」且無替代入口 | `radar.css:51`；`index.html:63-64` | 手機使用者無法重開引導、無法從側欄連結資料夾（僅能在資料頁找到資料夾按鈕） |
| P2-5 | `renderAll()` 會把排程表單重設回已儲存值 | `1009-1012` | 使用者改了時間/API Key 後，只要切換追蹤開關就被還原，容易誤存 |
| P2-6 | 分頁、Modal 無完整無障礙語意 | `49-60`、`536-618`、`620-654` | 沒有 `role=tablist/tab/tabpanel`、`aria-selected`；引導 Modal 無 `role=dialog`、無焦點鎖定、Esc 僅關詳情、無焦點返回 |
| P2-7 | Toast 沒有 `aria-live`，且固定右下會遮住分頁列 | `76-77`、`721-737` | 螢幕閱讀器不會朗讀；實測手機/桌面都會蓋住「下一頁」 |
| P2-8 | 圖表 canvas 無替代文字或資料表 | `154` | 螢幕閱讀器無法取得嚴重度分佈 |
| P2-9 | 外部資源全無 SRI / 本地備援；CSP 因內嵌腳本與 Tailwind Play CDN 難以實施 | `8-15` | CDN 供應鏈風險；離線時 `Chart` 未定義會讓 `renderAll()` 中斷，整頁停在半初始化 |
| P2-10 | Chart.js 字型指定 `DM Sans` 但未載入 | `911-912` | 實際落回預設字型，與設計不一致（小問題） |
| P2-11 | `.bat` / `.sh` 開啟 `?autoupdate=1` 只會「新開一個分頁」，不會喚醒既有分頁 | `1597-1621` | 排程多次執行會累積重複分頁；瀏覽器關閉時仍完全不會更新（UI 有說明，但期待落差） |
| P2-12 | 無 favicon、meta description、OG 標籤、theme-color | `<head>` | 404、分享預覽與 SEO 較弱 |

### P3：可維護性與長期風險

| # | 問題 | 說明 |
|---|---|---|
| P3-1 | 單檔 1,862 行、內嵌 1,200 行 IIFE | 無模組邊界、無法單元測試、多人協作衝突機率高 |
| P3-2 | 樣式雙軌 | `<head>` 內嵌樣式與 `radar.css` 重複；`radar.css` 大量 `[class*=...]{...!important}` 與 Tailwind 對抗，改一個顏色可能波及全站 |
| P3-3 | 無建置／測試／Lint | 沒有 `package.json`、ESLint、Prettier、HTML 驗證、Playwright 煙霧測試 |
| P3-4 | 無資料版本遷移 | LocalStorage state 沒有 `schemaVersion` 與 migration，欄位變更會留下舊資料 |
| P3-5 | 效能 | 每次輸入都同步重新過濾/重繪；LocalStorage 存完整 description + references，資料多時可能超過 5 MB；Tailwind Play CDN 於執行期編譯 |
| P3-6 | 產品深度 | 只做關鍵字比對，沒有 CPE/版本範圍、CISA KEV、EPSS、CVSS vector、CWE、受影響版本；對「我到底有沒有風險」幫助有限 |
| P3-7 | 宣稱與事實落差 | UI 寫「不會上傳資料至任何伺服器」，但關鍵字其實會送到 NVD；建議改成「資料儲存在本機；查詢關鍵字會傳送至 NVD」 |
| P3-8 | 無 README / .gitignore / 授權 | 新協作者無法得知部署方式、資料格式與限制；未追蹤檔案與修改未提交 |

---

## 5. 可改進項目與優先順序

### 5.1 先做（0.5–1 天，CP 值最高）

1. **修正 NVD 查詢**（P0-1/2/3）
   - 加上 `pubStartDate`（例如近 90 天）或 `lastModStartDate`（近 7 天，適合增量）。
   - `resultsPerPage` 提高到 50–100，客戶端依 `published` 降序後取前 N 筆。
   - 過濾 `vulnStatus === 'Rejected'`；無 CVSS 時顯示 `UNKNOWN`，不要偽裝成 `MEDIUM`。
   - 加上 `AbortSignal.timeout(15000)` 與 429/403 的指數退避重試。
2. **修正 CSS 路徑**：`href="./radar.css"`（P1-1）。
3. **移除多餘 `</div>`**：保留關閉 `.workspace` 與 `.app-shell` 的兩個即可（P1-2）。
4. **修分頁切換**：不要覆寫整個 `className`，只 toggle `border-cyan-400` / `text-cyan-300`，同步 `aria-current`（P1-3）。
5. **讓清除按鈕出現**：在搜尋 `input` 事件中 `btnClearSearch.classList.toggle('visible', !!value)`（P2-3）。
6. **備份排除 API Key**：匯出前 `const { nvdApiKey, ...safeState } = state;`（P1-11）。
7. **移除淺色主題白色方塊與語意色覆寫**：刪掉 `radar.css:36` 的異常選擇器；把 `radar.css:37` 的嚴重度色改成各自深色版（P2-1/2）。

### 5.2 一週內（穩定性與資料一致性）

1. **重構資料模型**：`cves` 以 CVE ID 為唯一鍵，`keywords: ["nginx","openssl"]` 陣列；表格一列一 CVE、可顯示多標籤；已處理狀態跟著 CVE 走（解 P1-8）。
2. **資料夾同步**：
   - 用 `indexedDB`（或 `idb-keyval`）保存 `dirHandle`，載入時 `queryPermission`，需要時 `requestPermission`。
   - 寫入前後追蹤已寫檔名，刪除超出頁數的 `cve-page-*.json`（`dirHandle.removeEntry`）。
   - 將 `saveState()` 的資料夾寫入改為 debounce 500ms 且序列化（單一 write queue），錯誤要 toast，不要 `catch {}`（P1-4/5/6）。
3. **排程邏輯統一**：建立單一 `computeNextRun()`，把 `time`、`dayOfWeek`、`dayOfMonth` 一起算進去，KPI 顯示完整日期時間；`.ics` 用同一個結果產生 `DTSTART`，補 `UID`/`DTSTAMP`/`TZID` 與 `BYDAY`/`BYMONTHDAY`（P1-7/12）。
4. **匯入驗證**：定義 schema，`keyword` 必須是非空字串、長度上限、數量上限；失敗要指出哪個欄位錯誤（P1-10）。
5. **移除追蹤項目時**同步清理或標記其 CVE，並在 UI 說明（P1-9）。
6. **行動版入口**：在「資料與備份」頁加入「重新開啟引導」與資料夾入口，或加一個 overflow 選單（P2-4）。
7. **排程表單不被 `renderAll()` 重設**：只初始化一次，或在 render 時跳過已聚焦欄位（P2-5）。

### 5.3 中長期（產品化）

1. **拆分與建置**：`index.html` → `src/app.js` 模組（state / nvd / storage / ui / schedule），Vite 建置；Tailwind 改用 CLI/PostCSS 產出靜態 CSS，移除 Play CDN 警告（P2-9、P3-1/3/5）。
2. **資產自架或加 SRI**：Chart.js、Lucide、字型本地化；至少加 `integrity` + `crossorigin`。加 CSP 與 `referrerpolicy`。
3. **提升漏洞情報品質**：
   - 以 CPE 或 `virtualMatchString` 取代純關鍵字；支援版本範圍比對。
   - 加入 **CISA KEV**（是否已遭利用）、**EPSS**（利用機率）與 CVSS vector。
   - 表格新增「新增於本次同步」標記、依 EPSS/KEV 排序、批次標記已處理。
4. **可靠度**：Service Worker 快取外殼與最近一次資料，真正做到離線可用；資料匯出/匯入加上版本與 checksum。
5. **無障礙與測試**：
   - Tabs/Modal 補 ARIA 與焦點管理、Toast `aria-live`、圖表資料表替代。
   - Playwright 煙霧測試（載入、匯入、篩選、標記、主題、資料夾 mock）。
   - `html-validate`、ESLint、axe-core 納入 CI。
6. **文件與版控**：補 `README.md`（部署、資料格式、NVD Key 說明、隱私邊界）、`.gitignore`、授權；將目前未提交的修改整理成有意義的 commit。

---

## 6. 建議修正片段

### 6.1 NVD 查詢改成「近期 + 新到舊」

```js
const url = new URL('https://services.nvd.nist.gov/rest/json/cves/2.0');
url.searchParams.set('keywordSearch', item.keyword);
url.searchParams.set('pubStartDate',
  new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 23)); // NVD 接受 YYYY-MM-DDTHH:mm:ss.sss
url.searchParams.set('resultsPerPage', '100');
url.searchParams.set('noRejected', '');

const resp = await fetch(url, {
  headers: state.nvdApiKey ? { apiKey: state.nvdApiKey } : {},
  signal: AbortSignal.timeout(15000)
});

const vulns = (json.vulnerabilities || [])
  .filter(v => v.cve?.vulnStatus !== 'Rejected')
  .sort((a, b) => (b.cve.published || '').localeCompare(a.cve.published || ''));
```

> 若要做「增量更新」，改用 `lastModStartDate`（例如近 7 天），並保留既有資料合併。

### 6.2 分頁切換保留原樣式

```js
document.querySelectorAll('.tab-btn').forEach(btn => {
  const active = btn.dataset.tab === target;
  btn.classList.toggle('border-cyan-400', active);
  btn.classList.toggle('text-cyan-300', active);
  btn.setAttribute('aria-current', active ? 'page' : 'false');
  btn.setAttribute('aria-selected', String(active));
});
```

### 6.3 資料夾分頁清理

```js
const totalPages = Math.max(1, Math.ceil(state.cves.length / PAGE_SIZE));
for (let p = 1; p <= totalPages; p++) await writePage(p);

// 刪除超出目前頁數的舊檔，避免下次讀到幽靈資料
for (let p = totalPages + 1; ; p++) {
  try { await dirHandle.removeEntry(`cve-page-${p}.json`); }
  catch { break; }
}
```

### 6.4 淺色主題嚴重度色（概念）

```css
html.theme-light .text-rose-300   { color:#b42318 !important; }
html.theme-light .text-orange-300 { color:#b54708 !important; }
html.theme-light .text-amber-300  { color:#92400e !important; }
html.theme-light .text-emerald-300{ color:#047857 !important; }
```

---

## 7. 健康度評分

| 面向 | 分數 | 說明 |
|---|---:|---|
| 功能完整度 | 7.5 / 10 | 追蹤、篩選、排程、備份、資料夾同步都很齊 |
| 視覺與資訊架構 | 7.5 / 10 | 深色主題佳、動線清楚；淺色主題有明顯瑕疵 |
| 資料正確性 | 3 / 10 | 抓到最舊 CVE、關鍵字誤報、未知嚴重度被當 MEDIUM |
| 可靠性與錯誤處理 | 4 / 10 | 同步競態、舊分頁復活、無逾時/重試、錯誤被吞 |
| 安全性與隱私 | 5 / 10 | 有 escape，但 API Key 明文且會被備份、CDN 無 SRI、隱私文案不精確 |
| 無障礙 | 4.5 / 10 | 有 focus-visible 與 aria-modal，但 tabs/modal/toast/圖表不足 |
| 行動裝置 | 6.5 / 10 | 版面不溢出，但重要設定入口消失 |
| 可維護性 | 3 / 10 | 單檔巨型 IIFE、雙軌樣式、無測試/建置/文件 |
| **整體（原型）** | **7 / 10** | 演示與自用可以 |
| **整體（正式上線）** | **3 / 10** | 需先修 P0/P1 |

---

## 8. 結論

這個專案的**設計感與功能廣度**已經超過一般 demo，尤其 local-first 的資料夾同步與排程腳本產生器很有特色。真正需要優先處理的不是再加功能，而是：

1. **讓抓到的資料是新的、正確的**（P0-1～P0-3）；
2. **讓資料在同步與刪除後仍然一致**（P1-4/6/8/9）；
3. **把單檔原型拆成可測試、可部署的結構**，並補上最基本的自動化測試。

完成 5.1 與 5.2 後，這個工具就足以作為個人或小型團隊的日常 CVE 雷達；5.3 則是往「可交付產品」前進的路線。

---

## 9. P0 修復紀錄與驗證（2026-12-10）

> 第 1～8 節為修復前的基線檢視；本節記錄 P0 完成後的實際變更與測試結果。第 7 節分數保留為修復前基準。

### 9.1 變更摘要

| 項目 | 修復前 | 修復後 |
|---|---|---|
| NVD 時間範圍 | 無日期條件，API 預設回傳最舊資料（實測為 2009 年） | `lastModStartDate` 近 7 天、`lastModEndDate` 現在 |
| 每次查詢筆數 | `resultsPerPage=10` | `resultsPerPage=50`，每關鍵字最多保留 20 筆 |
| 排序 | 依 API 原始順序 | 取得後依 `published` 由新到舊排序 |
| 已拒絕漏洞 | 可能顯示 | 排除 `vulnStatus === 'Rejected'` |
| 未知嚴重度 | 預設為 `MEDIUM` | 顯示 `UNKNOWN`，圖表與篩選器同步支援 |
| 多字詞誤報 | 一般關鍵字查詢 | `keywordExactMatch` 精確片語＋前端描述複核 |
| 請求逾時 | 無 | 15 秒 AbortController timeout |
| 429／403／5xx | 直接失敗 | 最多 3 次重試，支援 `Retry-After` 與指數退避 |
| CVSS 支援 | 以既有欄位為主 | 依序支援 v4／v3.1／v3.0／v2 |

### 9.2 自動化測試（Chrome Headless + CDP）

以攔截 NVD 請求的方式驗證，不消耗真實 API 額度：

- 第一次 `testproduct` 請求回傳 `429` + `Retry-After: 1`，第二次成功；實測重試間隔 1014～1024 ms。
- 共 3 次請求：`testproduct` 兩次、`Microsoft Outlook` 一次；URL 均含 7 天時間範圍與 `resultsPerPage=50`，多字詞 URL 結尾為裸 `keywordExactMatch`。
- Rejected 的 CVE 被排除；描述未含完整片語 `Microsoft Outlook` 的誤報被排除。
- 無 CVSS 的資料顯示 `UNKNOWN`；僅有 CVSS v4 的資料正確顯示 `MEDIUM 6.9`。
- KPI 總數 4、高危 2；圖表計數 `[0, 2, 1, 0, 1]`；`UNKNOWN` 篩選只顯示 1 筆。
- 0 個 console error、0 個未捕捉例外。

### 9.3 真實 NVD API 驗證

查詢條件：`lastModStartDate` 近 7 天、`resultsPerPage=50`。

| 關鍵字 | 回傳筆數 | Rejected | lastModified 範圍 |
|---|---:|---:|---|
| `nginx` | 23 | 0 | 2026-12-03 ～ 2026-12-09 |
| `openssl` | 13 | 0 | 2026-12-03 ～ 2026-12-09 |
| `nodejs` | 1 | 0 | 2026-12-08 |

三次請求皆為 HTTP 200，耗時 0.7～0.9 秒。

### 9.4 剩餘風險與後續

- 7 天視窗是「近期新增或更新」，可能包含舊發布但最近修改的 CVE；UI 尚未顯示 `lastModified`，使用者可能誤以為都是新漏洞。建議在表格加「最後更新」或文案標明「近 7 天更新」。
- `keywordExactMatch` 只套用於多字詞；單字仍有誤報，完整解法是 P3 的 CPE／`virtualMatchString` 與版本範圍比對。
- HTTP 404 目前視為空結果；若 API 路徑或參數錯誤，可能被誤判為「查無資料」，可再細分錯誤訊息。
- 同步完成後 `progressText` 仍停留在最後一個關鍵字（進度橫幅已隱藏），屬小型體驗問題。
- 本次測試腳本位於暫存目錄，尚未納入專案；P3 應補 Playwright 煙霧測試。

---

## 10. TODO.md 全項核對（2026-12-10）

> **結論：尚未全部改善完畢。** 第二輪清單共 42 項：P0 5 項已完成；P1 14 項、P2 10 項、P3 8 項仍待處理。回歸驗收 5 項中，3 項通過、1 項未通過、1 項尚未實測。

### 10.1 狀態總覽

| 層級 | 完成 | 待處理／未通過 |
|---|---:|---:|
| P0 資料正確性 | 5 | 0 |
| P1 高影響功能與可靠性 | 0 | 14 |
| P2 體驗、無障礙與安全 | 0 | 10 |
| P3 中長期產品化 | 0 | 8 |
| 回歸驗收 | 3 | 2（1 未通過、1 未測） |

### 10.2 P1 核對（14 項，全部未完成）

| # | 待辦 | 核對結果 |
|---:|---|---|
| 1 | `/radar.css` 改相對路徑 | 未完成。`index.html:16` 仍為 `/radar.css`，`file://` 或子路徑部署會失效。 |
| 2 | 移除多餘 `</div>` | 未完成。實際計數 `open=160`、`close=162`，仍有 2 個多餘結束標籤（`index.html:532-535`）。 |
| 3 | 導覽分頁只切換樣式並同步 ARIA | 未完成。`index.html:1470-1481` 仍整段覆寫 `className`；實測切到「追蹤項目」後，`aria-current="page"` 仍留在「漏洞總覽」，且側欄按鈕被改成橫向分頁樣式。 |
| 4 | 資料夾同步刪除多餘頁面 | 未完成。`writeAllToDirectory()` 只寫入目前頁數，沒有 `removeEntry()`；`readFromDirectoryIfExists()` 會把所有 `cve-page-*.json` 串接，舊頁會復活。 |
| 5 | 以 IndexedDB 保存 `dirHandle` | 未完成。`dirHandle` 仍是記憶體變數（`index.html:684`），重新載入後消失，也沒有 `queryPermission`／`requestPermission`。 |
| 6 | `saveState()` debounce 與序列化 | 未完成。`index.html:709-719` 每次同步寫 LocalStorage，資料夾寫入用 `.catch(() => {})` 吞錯，無 debounce／佇列。 |
| 7 | 統一排程下次執行時間 | 未完成。`getNextRunDate()` 只用 `lastSyncAt + 1/7/30 天`（`index.html:770-781`），未套用 `time`、`dayOfWeek`、`dayOfMonth`；KPI 顯示的日期不是真正下次執行時間。 |
| 8 | `.ics` 補完整欄位與正確時間 | 未完成。`index.html:1844-1861` 仍硬編碼 `DTSTART:20261209T090000`，缺 `UID`、`DTSTAMP`、`TZID`、`BYDAY`／`BYMONTHDAY`。 |
| 9 | CVE 以 ID 唯一、`keywords` 陣列 | 未完成。合併 key 仍是 `${id}__${keyword}`（`index.html:1213-1225`）；同一 CVE 命中多關鍵字會重複列示，詳情與已處理只依 `id` 取第一筆（`index.html:1621`、`1648`）。 |
| 10 | 移除追蹤項目時清理 CVE | 未完成。`index.html:1548-1555` 只過濾 `watchlist`，`state.cves` 完全保留，總數與高危數會虛高。 |
| 11 | JSON 匯入 schema 驗證 | 未完成。`handleJsonImport()`（`index.html:1438-1466`）直接指派 `watchlist`／`cves`，未檢查必填欄位、長度、數量上限或型別。 |
| 12 | 備份排除 `nvdApiKey` | 未完成。`index.html:1876-1879` 直接 `JSON.stringify(state)`，完整備份仍含明碼 API Key。 |
| 13 | 淺色主題語意色與白色方塊 | 未完成。實測淺色主題嚴重度文字全部變成 `rgb(82, 97, 120)`，且 intro 區塊背景為純白（`radar.css:36-37`）。 |
| 14 | P1 回歸驗收 | 未通過。切換導覽分頁已出現樣式與 `aria-current` 異常；淺色主題仍有顏色問題。 |

### 10.3 P2 核對（10 項，全部未完成）

| # | 待辦 | 核對結果 |
|---:|---|---|
| 1 | 搜尋框有內容時顯示清除按鈕 | 未完成。輸入 `CVE` 後按鈕仍為 `display:none`、沒有 `visible` class（`index.html:203`、`1583-1595`）。 |
| 2 | 行動版補回設定與資料夾入口 | 未完成。390px 實測 `btnFolderSync`、`btnOpenOnboarding` 皆為 `display:none`（`radar.css:51`）。 |
| 3 | `renderAll()` 不重設排程與 API Key 輸入 | 未完成。`renderScheduleUI()` 每次 render 都重設 `schedTime`、`schedAutoOnOpen`、`schedNotify`、`nvdApiKey`（`index.html:1010-1013`）。 |
| 4 | Tabs／Modal／Toast 無障礙 | 部分。詳情 Modal 已有 `role="dialog"`、`aria-modal` 與 Esc；但 tabs 沒有 `tablist`／`tab`／`tabpanel`／`aria-selected`，引導 Modal 沒有 `role="dialog"`，Toast 沒有 `aria-live`。 |
| 5 | 圖表替代內容 | 未完成。`#severityChart` 沒有 `aria-label`、`role` 或資料表替代（`index.html:154`）。 |
| 6 | Toast 不遮住分頁列 | 未完成。`#toastContainer` 仍是 `fixed bottom-4 right-4`（`index.html:76-77`），與右下分頁區重疊。 |
| 7 | favicon、meta description、OG、theme-color | 未完成。實測四者皆不存在（`index.html:4-16`）。 |
| 8 | CDN 自架／SRI、Tailwind CLI | 未完成。三個 CDN script 都沒有 `integrity`；Tailwind 仍是 Play CDN，載入時出現 production warning。 |
| 9 | 隱私文案修正 | 未完成。`index.html:547` 仍寫「不會上傳資料至任何伺服器」，但查詢關鍵字會送到 NVD。 |
| 10 | 排程腳本避免重複開分頁 | 未完成。Windows 腳本用 `start "" URL`、macOS／Linux 用 `open`／`xdg-open`，每次都會再開新分頁。 |

### 10.4 P3 核對（8 項，全部未完成）

| # | 待辦 | 核對結果 |
|---:|---|---|
| 1 | 拆分 IIFE、導入 Vite | 未完成。仍是 `index.html` 內單一大型 IIFE，沒有 `src/` 或建置設定。 |
| 2 | `package.json`、ESLint、Prettier、Playwright、axe-core | 未完成。專案根目錄沒有 `package.json`、測試或 lint 設定。 |
| 3 | `README.md`、`.gitignore`、授權 | 未完成。目前只有 `index.html`、`radar.css`、`manus-routes.json`、`TODO.md`、`REPORT.md`。 |
| 4 | LocalStorage `schemaVersion` 與 migration | 部分。匯出的設定／分頁檔有 `schemaVersion: 1`，但 LocalStorage state 與 `loadState()` 沒有版本或 migration。 |
| 5 | CPE／版本範圍、KEV、EPSS、CVSS vector、CWE | 未完成。程式仍只存 severity／score／description／references，沒有 CPE、KEV、EPSS、vector 或 CWE。 |
| 6 | Service Worker 離線快取 | 未完成。沒有 Service Worker 註冊或快取策略。 |
| 7 | 搜尋 debounce、LocalStorage 容量策略 | 未完成。搜尋 input 直接重新渲染（`index.html:1583-1588`），沒有 debounce 或容量規劃。 |
| 8 | 新發現標記、EPSS／KEV 排序、批次已處理 | 未完成。目前只有單筆 `acknowledged` 切換，沒有新發現標記、排序或批次操作。 |

### 10.5 回歸驗收結果

| 項目 | 結果 | 說明 |
|---|---|---|
| 首次載入 | 通過 | 全新設定檔可正常顯示引導 Modal；本次 Chrome audit 0 個 JS 例外、0 個 console error。 |
| 1440px／390px 版面 | 通過 | 兩個寬度頁面水平溢出皆為 0；390px 下表格容器 `clientWidth=368`、`scrollWidth=970`、`overflow-x:auto`。 |
| 深／淺色主題 | 未通過 | 淺色主題嚴重度色全部變成灰藍 `rgb(82,97,120)`，intro 區塊為純白背景。 |
| 匯入／匯出／資料夾／排程／已處理往返 | 未實測 | P1 的資料夾舊頁、排程時間、CVE 重複與備份 Key 問題仍在，建議修正後再跑完整往返測試。 |
| NVD 實測 | 通過 | 見 9.3：`nginx`／`openssl`／`nodejs` 共 37 筆，Rejected 0；實際頁面亦成功取得 20 筆近期 `nginx` CVE。 |

### 10.6 建議的下一批修正順序

1. **P1 快速修正（低風險、高可見度）**：`/radar.css` 相對路徑、移除 2 個多餘 `</div>`、tabs 只切換 class 並同步 `aria-current`、淺色主題語意色。
2. **P1 資料可靠性**：資料夾舊頁刪除、`dirHandle` 保存與權限重取、`saveState()` debounce／錯誤提示、排程與 `.ics` 時間統一。
3. **P1 資料模型**：CVE 以 ID 唯一並保存 `keywords` 陣列、移除追蹤項目時同步清理、匯入 schema 驗證、備份排除 API Key。
4. **P2 快修**：搜尋清除按鈕、行動版設定入口、Toast 不遮分頁、favicon／meta、隱私文案。
5. **P2／P3 長期**：ARIA 與圖表替代、CDN 自架／SRI、IIFE 拆分、測試與 Service Worker。

> 在 P1 完成前，本專案仍適合視為「可用原型」，不建議直接當成正式上線版本。

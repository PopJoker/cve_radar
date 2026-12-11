# CVE Radar P3 完成報告

- 日期：2026-12-11
- 時間：07:51（Asia/Taipei）
- 範圍：`TODO.md` P3（8 項）與回歸驗收清單（5 項）
- 結論：**P3 7 / 8 完成；Playwright 11 / 11 PASS；Vite 模組拆分尚未完成**

---

## 1. 完成項目

| # | 項目 | 結果 | 說明 |
|---:|---|---|---|
| 1 | 拆分 IIFE 為 `src/` 模組並導入 Vite | **未完成** | 仍是單一內嵌 IIFE；`src/` 只有 Tailwind 輸入。專案無 npm 執行期依賴，維持靜態部署。 |
| 2 | ESLint／Prettier／html-validate／Playwright／axe | 完成 | `eslint.config.mjs`、`.prettierrc.json`、`.htmlvalidate.json`、`playwright.config.mjs`。 |
| 3 | README／.gitignore／授權 | 完成 | `README.md`、`LICENSE`（MIT）、`.gitignore`；git 變更尚未提交。 |
| 4 | `schemaVersion` 與 migration | 完成 | `STATE_SCHEMA_VERSION=2`；舊資料載入後遷移並回寫一次。 |
| 5 | CPE／版本範圍、KEV、EPSS、CVSS vector、CWE | 完成 | CPE 追蹤項目用 `virtualMatchString`；詳情顯示 CPE 版本範圍與 vector/CWE；同步後補充 EPSS／KEV。 |
| 6 | Service Worker | 完成 | `sw.js`：外殼快取、同源 stale-while-revalidate、NVD network-first 離線回退。 |
| 7 | 搜尋 debounce、LocalStorage 容量策略 | 完成 | 搜尋 200ms debounce；容量錯誤專屬提示；JSON 預覽顯示估計大小。 |
| 8 | NEW 標記、EPSS／KEV 排序、批次已處理 | 完成 | `isNew`、`filterSort`（發布日／嚴重度／EPSS／KEV）、`btnBatchAck`。 |

### 回歸驗收

| 項目 | 結果 |
|---|---|
| 首次載入、資源、引導 Modal | PASS（Playwright） |
| 1440px／390px 版面與表格捲動 | PASS（溢出 0，390px 表格 `overflow-x:auto`） |
| 深／淺色主題、圖表、Modal | PASS（淺色嚴重度色 `rgb(180,35,24)`） |
| 匯入／匯出、排程、已處理往返 | PASS（備份不含 API Key；資料夾讀寫沿用 Batch C mock） |
| NVD 實測 | PASS：`nginx` 近 7 天 lastModified 共 26 筆 |

---

## 2. 程式碼變更

- `index.html`
  - CVE 模型新增 `vector`、`cwe`、`cpe`、`kev`、`epss`、`isNew` 欄位與合併規則。
  - `pickCvss()` 回傳 CVSS vector；新增 `extractCweList()`、`extractCpeMatches()`、`enrichCveIntel()`。
  - `runCveUpdate()` 以 CVE ID 合併、聯集情資、標記 NEW，並在同步後補充 EPSS／KEV。
  - CPE 型追蹤項目改用 `virtualMatchString` 查詢。
  - 表格 NEW／KEV／EPSS 標記、排序選單、批次已處理、搜尋 debounce。
  - `schemaVersion` 遷移、容量錯誤提示、JSON 預覽大小。
  - Service Worker 註冊；`#filterSeverity`、`#quickSeverity` 補 `aria-label`。
- 新增 `sw.js`、`README.md`、`LICENSE`、`eslint.config.mjs`、`.prettierrc.json`、`.prettierignore`、`.htmlvalidate.json`、`playwright.config.mjs`、`scripts/serve.mjs`、`tests/smoke.spec.mjs`、`tests/p3.spec.mjs`、`tests/regression.spec.mjs`、`tests/sw.spec.mjs`。
- `package.json` 新增 lint／format／validate／test／serve scripts 與開發依賴；`.gitignore` 增加測試產物。

---

## 3. 測試方法

- 環境：Windows、Node v26.14.0、Chrome Headless（Playwright `channel: chrome`）。
- 靜態伺服器：`node scripts/serve.mjs`（`http://127.0.0.1:8765/`）。
- 測試前清除 LocalStorage；P3 測試以 `page.route` 模擬 NVD、EPSS、CISA KEV 回應。
- 指令與結果：
  - `npm run lint` → PASS（0 error）
  - `npm run format:check` → PASS
  - `npm run validate:html` → PASS（0 error、12 warning：`div` 位於 button/label）
  - `npx playwright test` → **11 / 11 PASS**
- 內嵌 script 語法以 `new Function()` 檢查兩段皆 OK。

---

## 4. 已知限制與風險

- **Vite／模組拆分未完成**：`index.html` 仍是單一 IIFE，後續若要拆分，建議先轉為 ES module 並建立 Vite 建置流程。
- `html-validate` 的 12 個 warning 是 button／label 內含 `div`，屬語意結構問題；瀏覽器可正常運作。
- EPSS 與 CISA KEV 為 best-effort：CORS／網路失敗時只略過，不影響 NVD 同步。
- CPE 查詢依賴使用者輸入合法 CPE 字串；版本範圍目前顯示 NVD 回傳的 `cpeMatch` 資訊，不在前端自行做版本比較。
- Service Worker 只在 HTTP(S) 生效；`file://` 無法離線快取。
- 真實 `showDirectoryPicker` 與重新載入後的資料夾權限仍需一次人工驗收。
- `tailwind.css` 是建置產物，新增 Tailwind class 後必須執行 `npm run build:css`。

---

## 5. 結論

P3 的產品化項目除「Vite 模組拆分」外均已完成，並建立可重複執行的 lint／format／HTML 驗證／Playwright + axe 測試鏈。回歸驗收 5 項全部通過（資料夾真實 picker 仍待人工）。下一步建議先提交目前變更，再規劃是否進行 Vite 模組化重構。

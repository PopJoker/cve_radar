# CVE Radar Batch D 實作與驗收報告

- 日期：2026-12-11
- 時間：06:05（Asia/Taipei）
- 範圍：TODO.md P1-9、P1-10、P1-11、P1-12、P1-14
- 結論：**Batch D 自動化測試 30 / 30 PASS**；P1 功能項目已完成。唯一仍需人工確認的是 Batch C 的真實資料夾 picker／重新載入權限流程。

---

## 1. 本次目標

| TODO | 目標 |
|---|---|
| P1-9 | CVE 以 CVE ID 唯一；以 `keywords` 陣列保存多個命中關鍵字；已處理狀態跟著 CVE |
| P1-10 | 移除追蹤項目時同步清理或標記其 CVE，避免總數與高危數虛高 |
| P1-11 | JSON 匯入加入 schema 驗證；錯誤要指出欄位，且失敗不污染現有資料 |
| P1-12 | 完整備份匯出排除 `nvdApiKey`，避免明碼 API Key 外流 |
| P1-14 | P1 最終回歸：分頁、深淺色、重新載入、資料夾增減頁、已處理狀態 |

---

## 2. 實作內容

### 2.1 CVE 資料模型改為 ID 唯一（P1-9）

新增資料正規化與遷移函式：

- `normalizeKeywordList()`：優先讀 `keywords`，舊資料回退 `matchedKeyword`； trim、去空、大小寫不敏感去重、最多 20 個。
- `normalizeCveRecord()`：驗證並正規化 `id`、`keywords`、`severity`、`score`、`published`、`description`、`references`、`acknowledged`。
- `mergeCveRecords()`：合併同一 CVE ID；`keywords` 取聯集、`acknowledged` 以 `true` 優先、較新 `published` 優先、嚴重度取較高者。
- `migrateCveList()`：載入舊 LocalStorage 時自動遷移並合併重複 ID。
- `loadState()` 現在會執行 `migrateCveList(parsed.cves)`。

`runCveUpdate()` 的合併 key 由 `${id}__${keyword}` 改為 **只使用 CVE ID**：

- 同一 CVE 被多個追蹤關鍵字命中時，只保留一筆。
- `keywords` 以聯集方式累積。
- `acknowledged` 不會因再次偵測或新增關鍵字而重置。
- 「新增 N 筆」改為計算真正的新 CVE ID 數量。

### 2.2 畫面與篩選同步改用 `keywords`

- 產品篩選：改為檢查 `item.keywords`，大小寫不敏感。
- 搜尋：haystack 包含所有 `keywords`。
- 產品下拉選單：攤平所有 CVE 的 `keywords` 後去重排序。
- 表格：最多顯示 2 個關鍵字 badge，其餘以 `+N` 表示。
- 追蹤項目命中數：改為檢查任一 keyword，大小寫不敏感。
- CVE 詳情：顯示 `追蹤項目：keyword1、keyword2`。

### 2.3 移除追蹤項目時清理 CVE（P1-10）

移除追蹤項目後：

1. 先過濾 `state.watchlist`。
2. 若已沒有任何其他追蹤項目（含停用項目）使用同一關鍵字（大小寫不敏感），從所有 CVE 的 `keywords` 移除該字。
3. `keywords` 變成空陣列的 CVE 直接移除。
4. 儲存、重新渲染，Toast 回報清理筆數。

若仍有其他追蹤項目使用同一關鍵字，CVE 會保留，不會誤刪。

### 2.4 JSON 匯入 schema 驗證（P1-11）

`handleJsonImport()` 改為**先驗證、後賦值**的交易式流程：

- 支援舊格式：字串陣列、watchlist 物件陣列。
- 支援物件格式：`watchlist`、`schedule`、`cves`、`items`。
- 匯入前先解析到區域變數，全部通過才寫入 `state`。
- 任一欄位錯誤會拋出帶路徑的錯誤，例如：
  - `watchlist[0].keyword 必須是非空字串`
  - `schedule.frequency 必須是 daily、weekly 或 monthly`
- 驗證失敗只顯示 Toast，**不會部分匯入或污染現有資料**。

主要限制：

| 項目 | 限制 |
|---|---|
| 追蹤項目數 | 100 |
| CVE 數 | 5,000 |
| 每筆 CVE 關鍵字數 | 20 |
| 關鍵字長度 | 100 |
| 標籤長度 | 60 |
| CVE ID 長度 | 64 |
| 描述長度 | 5,000 |
| 參考連結數／長度 | 20／2,048 |
| 嚴重度 | `CRITICAL`、`HIGH`、`MEDIUM`、`LOW`、`UNKNOWN` |
| 排程頻率 | `daily`、`weekly`、`monthly` |
| 時間 | `HH:mm` |
| 每週日 | 0–6 |
| 每月日 | 1–28 |

匯入時也會合併重複 CVE ID、去重 watchlist 關鍵字與 ID。

### 2.5 備份排除 API Key（P1-12）

完整備份改為：

```js
const { nvdApiKey, ...safeState } = state;
const payload = {
  ...safeState,
  schemaVersion: 1,
  exportedAt: new Date().toISOString()
};
```

Toast 明確顯示「已匯出完整 JSON 備份（不含 API Key）」。

> 注意：API Key 仍存在瀏覽器 LocalStorage，只是不再被備份檔帶出；正式產品可再評估改用 `sessionStorage` 或加密保存。

---

## 3. 測試方法

### 3.1 環境

- 靜態伺服器：`http://127.0.0.1:8765/`
- Chrome Headless 158，CDP 9222
- 全新設定檔：`chrome-batchD`
- 測試腳本：`C:\Users\User\AppData\Local\Temp\opencode\cve-test\batchD-test.js`
- 測試資料以 LocalStorage 種入，NVD 請求以 `fetch` mock 攔截，備份下載以 intercept `Blob` 驗證。

### 3.2 測試案例

1. 舊資料遷移：同一 CVE ID 重複、不同 `matchedKeyword`、大小寫重複、空 ID。
2. 無效匯入：空白 keyword、非法排程頻率。
3. 有效匯入：重複 CVE ID、重複關鍵字、CRITICAL 與 HIGH 合併。
4. 移除追蹤項目：共享關鍵字與最後一個關鍵字的清理。
5. NVD 更新：同一 CVE 被 alpha／beta 同時命中。
6. 已處理狀態：標記後重新載入。
7. 備份內容：檢查不含 `nvdApiKey`、含 `schemaVersion`。
8. P1-14 回歸：tabs／ARIA、深淺色、390px 版面與表格捲動。

---

## 4. 測試結果

| # | 測試 | 結果 | 實際輸出／觀察 |
|---:|---|---|---|
| 1 | 舊資料遷移 | PASS | 重複 ID 合併為 2 筆；`CVE-2026-1001` 合併 `nginx` + `openssl`，保留已處理， severity HIGH 8.1 |
| 2 | 大小寫重複關鍵字 | PASS | `CVE-2026-1002` 的關鍵字只顯示一次 |
| 3 | 產品選項 | PASS | `ALL, nginx, openssl` |
| 4 | 遷移後詳情 | PASS | `追蹤項目：nginx、openssl`；嚴重度取 HIGH |
| 5 | 無效 watchlist 匯入 | PASS | Toast `JSON 匯入失敗：watchlist[0].keyword 必須是非空字串`；狀態未變 |
| 6 | 無效 schedule 匯入 | PASS | Toast `JSON 匯入失敗：schedule.frequency 必須是 daily、weekly 或 monthly` |
| 7 | 有效匯入合併 | PASS | 總數 2、高危 1、追蹤 2；`CVE-2026-2001` 合併 alpha+beta、CRITICAL 9.9 |
| 8 | 移除 alpha | PASS | CVE-3001 保留，keywords 只剩 beta |
| 9 | 移除最後 beta | PASS | 清理 2 筆 CVE；總數 0、追蹤 0；Toast 回報清理 2 筆 |
| 10 | NVD 同 CVE 雙關鍵字 | PASS | 總數 1、表格 1 列、Toast `新增 1 筆 CVE`；詳情 `alpha、beta` |
| 11 | 已處理狀態 | PASS | 列顯示「已處理」與 `opacity-60`；重新載入後仍保留 |
| 12 | 備份排除 API Key | PASS | 備份不含 `nvdApiKey`／secret；`schemaVersion:1`；1 筆 CVE |
| 13 | Tabs／ARIA | PASS | active class、`aria-selected`、`aria-current`、panel 同步；無舊 `border-b-2` 覆寫 |
| 14 | 淺色主題 | PASS | 橙色嚴重度 badge `rgb(154, 52, 18)`；intro 背景透明 |
| 15 | 390px 版面 | PASS | 頁面水平溢出 0；表格 client 368、scroll 760、`overflow-x:auto` |

**總結：30 / 30 PASS，0 個 console error，0 個未捕捉例外。**

---

## 5. 審核與風險

### 5.1 已確認

- CVE 已以 ID 唯一，重複命中不會再讓總數與高危數虛高。
- 已處理狀態跟著 CVE，不會因多關鍵字或重新偵測而消失。
- 移除追蹤項目會正確清理不再被任何追蹤項目引用的 CVE。
- 匯入驗證是交易式的，錯誤會指出欄位，且不會部分寫入。
- 備份不再包含 API Key。
- Batch C 的資料夾同步／IndexedDB 行為未被 Batch D 改壞；P1-14 的自動化回歸通過。

### 5.2 剩餘風險

- **真實資料夾權限仍待人工驗收**：Batch C 的 mock 已通過，但原生 `showDirectoryPicker`、重新載入後 `queryPermission`／`requestPermission` 仍需要一次真實瀏覽器操作。
- API Key 仍以明碼存在 LocalStorage；本次只確保不被備份檔帶出。
- 舊資料遷移採「無效資料跳過」策略；若使用者的舊 LocalStorage 有大量壞資料，可能出現資料減少，建議未來加遷移報告。
- 匯入上限（5,000 CVE／100 追蹤項目）為固定常數；大量資料需求可再調整。
- Batch D 沒有重跑真實 NVD；P0 的 live 驗證仍以 2026-12-10 的結果為準。
- LocalStorage state 本身仍沒有 `schemaVersion`／migration 機制（P3）。

### 5.3 結論

**Batch D 自動化驗收通過。** P1-9～P1-12 與 P1-14 的程式與自動化測試均完成；P1 僅剩 Batch C 的真實資料夾權限人工檢查。

---

## 6. 變更檔案

| 檔案 | 變更 |
|---|---|
| `index.html` | CVE 模型、`keywords`、遷移、匯入驗證、備份、追蹤清理、畫面與 NVD 合併邏輯 |
| `TODO.md` | 勾選 P1-9～P1-12、P1-14 並補完成註記 |
| `REPORT_0605_batchD.md` | 本報告 |

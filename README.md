# CVE Radar

以瀏覽器為主的 CVE 追蹤儀表板。資料保存在本機，透過 NIST NVD API 2.0 查詢追蹤清單中的關鍵字或 CPE，並可同步到本機資料夾。

## 快速開始

需求：Node.js 18+（僅開發／建置需要；部署後為純靜態網站）。

```bash
npm install
npm run build:css      # 產生 tailwind.css
npm run serve          # http://127.0.0.1:8765/
```

也可以直接把 `index.html` 交给任何靜態伺服器（`radar.css`、`tailwind.css` 需同層）。

## 功能

- 追蹤清單：關鍵字或 CPE、最低嚴重度、啟用／停用。
- NVD 查詢：近 7 天最後修改資料、CVSS v4/v3.1/v3.0/v2、CWE、CVSS vector、CPE 版本範圍。
- 情資補充：EPSS 與 CISA KEV（外部 API 失敗時僅略過）。
- 表格：搜尋、嚴重度／產品篩選、排序（發布日／嚴重度／EPSS／KEV）、分頁、批次標記已處理。
- 排程：每日／每週／每月，KPI 顯示下次執行時間，可產生 Windows／macOS／Linux 腳本與 `.ics`。
- 儲存：設定存 LocalStorage、CVE 清單存 IndexedDB（不支援時自動退回 LocalStorage）、JSON 匯入／匯出、整頁備份、本機資料夾（File System Access API + IndexedDB 記住資料夾）。

## 資料格式

單頁或備份 JSON：

```json
{
  "schemaVersion": 2,
  "watchlist": [{ "id": "wl-1", "keyword": "nginx", "tag": "Web", "minSeverity": "HIGH", "enabled": true }],
  "schedule": {
    "frequency": "daily",
    "time": "09:00",
    "dayOfWeek": "1",
    "dayOfMonth": "1",
    "autoOnOpen": true,
    "notify": false
  },
  "cves": [{ "id": "CVE-2024-7347", "keywords": ["nginx"], "severity": "MEDIUM", "score": 5.5 }]
}
```

匯入會先驗證再寫入；錯誤訊息會指出欄位，例如 `watchlist[0].keyword 必須是非空字串`。

## NVD API Key

到 <https://nvd.nist.gov/developers/request-an-api-key> 申請，填入「排程與自動化」頁的欄位。沒有 Key 時每次查詢間隔 6.5 秒；有 Key 時 0.7 秒。API Key 只存在本次瀏覽階段的 `sessionStorage`（關閉分頁即失效），**不會**寫入 LocalStorage 或備份匯出。

## 隱私邊界

- 追蹤資料、設定、已處理狀態只存在瀏覽器 LocalStorage／IndexedDB 或你選擇的本機資料夾。
- 執行偵測時，追蹤關鍵字或 CPE 會送到 NIST NVD API；補充情資時，CVE 編號會送到 FIRST EPSS API，並下載 CISA KEV 目錄。
- 字型使用系統字型，不向 Google Fonts 等第三方請求；Chart.js 與 Lucide 仍由 CDN 載入（可用 CSP 白名單控管）。
- 頁面已加上 Content-Security-Policy，限制可載入的指令碼、樣式與連線來源。
- 不使用分析或追蹤服務。

## 開發

```bash
npm run lint          # ESLint（JS 檔案與 index.html 內嵌 script）
npm run format:check  # Prettier
npm run validate:html # html-validate
npm run check:css     # 確認已提交的 tailwind.css 與來源同步
npm test              # Playwright 測試（使用內建 Chromium，不依賴外部 CDN）
```

`index.html` 目前仍以單一內嵌 IIFE 為主；`src/` 目前只放 Tailwind 輸入。模組化拆分為後續工作。

## 部署

`index.html`、`radar.css`、`tailwind.css`、`sw.js`、`manus-routes.json` 一起部署到任意靜態主機即可。Service Worker 只在 HTTP(S) 生效，會快取外殼與最近 NVD 查詢結果。

## 授權

MIT，見 `LICENSE`。

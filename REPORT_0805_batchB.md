# Batch B 報告：排程下次執行時間與 ICS 產生器

- 專案：`C:\Users\User\Desktop\cve_radar`
- 日期：2026-12-10
- 執行時間：08:05（Asia/Taipei）
- 範圍：`TODO.md` P1-7、P1-8
- 結論：**Batch B PASS**；P1-7、P1-8 已完成並通過自動化測試。

---

## 1. 目標

### P1-7 統一排程計算

原本 `getNextRunDate()` 只把 `lastSyncAt` 加上 1／7／30 天，完全忽略：

- `schedule.time`（例如 09:00）
- `schedule.dayOfWeek`（每週執行日）
- `schedule.dayOfMonth`（每月執行日）

因此 KPI 顯示的「下次檢查」不是真正的下次執行時間，`isScheduleDue()` 也可能在不對的日期判定到期。

### P1-8 ICS 產生器

原本 `.ics` 有以下問題：

- `DTSTART` 硬編碼為 `20261209T090000`
- 缺少 `UID`、`DTSTAMP`、`TZID`
- 每週／每月規則只有 `FREQ`，沒有 `BYDAY`／`BYMONTHDAY`
- 產生的提醒時間可能已經過期

---

## 2. 實作內容

### 2.1 排程時間解析

在 `index.html` 新增／改用以下 helper：

| Helper | 用途 |
|---|---|
| `pad2(value)` | 兩位數補零，供日期與時間格式化共用 |
| `getScheduleTimeParts()` | 解析 `HH:mm`；空白或非法值回退 09:00，並限制小時 0–23、分鐘 0–59 |
| `getWeeklyDayIndex()` | 讀取 `dayOfWeek`；空值回退週一（1），合法範圍 0–6 |
| `getMonthlyDayNumber()` | 讀取 `dayOfMonth`；空值回退 1，合法範圍 1–28 |

### 2.2 `getNextRunDate(from = new Date())`

回傳「嚴格晚於 `from` 的下一個排程邊界」，使用瀏覽器本地時間：

- **每日**：今天的 `time` 已過，就推到明天同一時間。
- **每週**：以 `(target - candidate.getDay() + 7) % 7` 計算天數；若今天就是目標日但時間已過，再加 7 天。
- **每月**：先設定目標日；若本月目標時段已過，使用 `setMonth(..., target)` 推到下個月，避免月底溢位。
- 非法日期或非 `Date` 物件會回退為目前時間，避免 `NaN` 傳播。

### 2.3 `isScheduleDue()` 與 KPI

`isScheduleDue()` 改為與 KPI 共用 `getNextRunDate()`：

- 沒有 `lastSyncAt`：視為到期（等待首次偵測）。
- `lastSyncAt` 非法：視為到期。
- 其他情況：`getNextRunDate(lastSyncAt) <= Date.now()` 才視為到期。

`renderKpis()` 的顯示邏輯：

| 狀態 | KPI 文字 |
|---|---|
| 尚未同步 | `下次自動檢查：等待首次偵測` |
| 已到期 | `下次自動檢查：已到期，等待執行` |
| 未到期 | `下次自動檢查：YYYY/MM/DD（週X） HH:mm` |

### 2.4 ICS 產生器

新增：

- `getResolvedTimeZone()`：優先使用 `Intl.DateTimeFormat().resolvedOptions().timeZone`，失敗回退 `Asia/Taipei`。
- `formatIcsLocal(date)`：`YYYYMMDDTHHMM00`。
- `formatIcsUtc(date)`：`YYYYMMDDTHHMMSSZ`。
- `getIcsRrule()`：
  - 每日：`RRULE:FREQ=DAILY`
  - 每週：`RRULE:FREQ=WEEKLY;BYDAY=MO|TU|...`
  - 每月：`RRULE:FREQ=MONTHLY;BYMONTHDAY=N`

產生的 `.ics` 欄位：

```text
BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//CVE Radar//Local Scheduler//ZH
CALSCALE:GREGORIAN
METHOD:PUBLISH
X-WR-CALNAME:CVE Radar 排程
X-WR-TIMEZONE:<IANA>
BEGIN:VEVENT
UID:cve-radar-schedule@local
DTSTAMP:<UTC now>
DTSTART;TZID=<IANA>:<next local>
DTEND;TZID=<IANA>:<next local + 15 min>
RRULE:<daily|weekly|monthly>
SUMMARY:CVE Radar 定期漏洞檢查
DESCRIPTION:開啟本機 CVE Radar 網頁執行自動偵測
STATUS:CONFIRMED
TRANSP:OPAQUE
END:VEVENT
END:VCALENDAR
```

`DTSTART` 已改為 `getNextRunDate(new Date())`，不再有 `20261209T090000` 硬編碼。

---

## 3. 測試方法

### 3.1 靜態檢查

- 抽出 `index.html` 的 inline script，使用 `node --check` 檢查語法：**PASS**。
- 確認已無 `20261209T090000` 字串。
- 確認 `getNextRunDate()`、`isScheduleDue()`、`formatScheduleDateTime()`、ICS helper 皆在 IIFE 內可存取。

### 3.2 瀏覽器自動化

環境：

- Chrome Headless 158
- CDP `http://127.0.0.1:9222`
- 靜態伺服器 `http://127.0.0.1:8765/`
- 全新 Chrome profile：`chrome-batchB`
- Viewport：1440 × 1000
- 瀏覽器時區：`Asia/Taipei`

方法：

1. 開啟首頁，確認引導 Modal 正常出現後關閉。
2. 以 `localStorage` 寫入 `lastSyncAt = now`，關閉 `autoOnOpen`／`notify`，避免測試觸發真實 NVD 請求。
3. 透過畫面上的排程表單設定頻率、時間、每週日／每月日，點擊「儲存排程」。
4. 讀取 `#kpiNextRun` 文字，與測試端獨立計算的期望值比對。
5. 另設 `lastSyncAt = 2 天前`、每日 00:01，驗證「已到期」狀態。
6. 攔截 `URL.createObjectURL`，取得下載按鈕實際產生的 `.ics` 字串，檢查欄位與 RRULE。
7. 收集 console error 與未捕捉例外。

### 3.3 邊界測試

另跑 `batchB-rollover.js`，固定測試當下時間，覆蓋：

- 每日：今天時間已過 → 明天。
- 每週：同日但時間已過 → 下週同日。
- 每週：同日且時間未到 → 今天。
- 每月：同日但時間已過 → 下個月同日。
- 每月：同日且時間未到 → 今天。

---

## 4. 測試結果

### 4.1 KPI 與到期判斷

| 測試 | 設定 | 實際 KPI | 結果 |
|---|---|---|---|
| 每日 | 23:59 | `下次自動檢查：2026/12/10（週四） 23:59` | PASS |
| 每週 | 週五 23:59 | `下次自動檢查：2026/12/11（週五） 23:59` | PASS |
| 每月 | 11 號 23:59 | `下次自動檢查：2026/12/11（週五） 23:59` | PASS |
| 已到期 | `lastSyncAt` 2 天前、每日 00:01 | `下次自動檢查：已到期，等待執行` | PASS |

### 4.2 ICS 欄位

| 測試 | 檢查項目 | 結果 |
|---|---|---|
| 每日 | `UID` 存在 | PASS |
| 每日 | `DTSTAMP` 符合 `YYYYMMDDTHHMMSSZ` | PASS |
| 每日 | `DTSTART;TZID=Asia/Taipei:20261210T235900` | PASS |
| 每日 | `RRULE:FREQ=DAILY` | PASS |
| 每日 | 無 `20261209T090000` 硬編碼 | PASS |
| 每日 | `DTSTART` 晚於目前時間 | PASS |
| 每週 | `RRULE:FREQ=WEEKLY;BYDAY=FR`，與選擇的週五一致 | PASS |
| 每月 | `RRULE:FREQ=MONTHLY;BYMONTHDAY=11` | PASS |

### 4.3 邊界案例

| 頻率 | 設定 | 期望 | 結果 |
|---|---|---|---|
| 每日 | 00:01，今天已過 | 2026/12/11（週五） 00:01 | PASS |
| 每週 | 週四 00:01，今天已過 | 2026/12/17（週四） 00:01 | PASS |
| 每週 | 週四 23:59，今天未到 | 2026/12/10（週四） 23:59 | PASS |
| 每月 | 10 號 00:01，今天已過 | 2027/01/10（週日） 00:01 | PASS |
| 每月 | 10 號 23:59，今天未到 | 2026/12/10（週四） 23:59 | PASS |

### 4.4 執行環境

- `batchB-test.js`：`allPass=true`
- `batchB-rollover.js`：`allPass=true`
- Console errors：**0**
- 未捕捉例外：**0**

---

## 5. 審核

### 5.1 正確性

- `getNextRunDate()` 對每日、每週、每月三種頻率都以「嚴格晚於基準時間」為條件，不會回傳過去時間。
- 每週以 modulo 計算天數，跨週與同日時間已過的情境皆有測試。
- 每月使用 `setMonth(..., target)` 指定目標日，避免 1/31 加一個月變成 3/3 的溢位問題。
- KPI 與 `isScheduleDue()` 共用同一個計算函式，不會出現「顯示未到期但實際判定到期」的分歧。
- ICS 的 `DTSTART` 與 RRULE 使用同一組排程狀態，時間與頻率一致。

### 5.2 已知限制與風險

1. **未實測外部行事曆匯入**：目前只檢查 `.ics` 字串結構，沒有在 Google Calendar／Outlook 實際匯入。多數用戶端可解析 IANA `TZID`，但若要最大相容性，應補 `VTIMEZONE` 區塊。
2. **`TZID` 依瀏覽器時區**：使用 `Intl` 取得 IANA 名稱；若使用者時區是 `Asia/Taipei` 以外的地區，RRULE 仍會依該時區運作，但未針對 DST 切換做跨時區測試。
3. **`UID` 固定**：`cve-radar-schedule@local` 可讓重複下載被視為同一事件；若未來支援多個排程，需改成可區分的 UID。
4. **每月 29–31 日**：目前限制 1–28 日，避免短月不存在該日期；UI 也只提供 1–28 日。
5. **到期 KPI 不顯示下一個日期**：已到期時顯示「已到期，等待執行」是刻意設計，避免使用者誤以為還有下一個未來排程。
6. **`lastSyncAt` 語意未改**：若所有 NVD 查詢都失敗，`lastSyncAt` 仍可能被更新；這是既有 P1 範圍外的問題，尚未處理。
7. **ICS 事件長度固定 15 分鐘**：目前沒有提供可調整的提醒長度或 VALARM。

### 5.3 回歸影響

- Batch A 的 tabs、ARIA、淺色主題與相對 CSS 路徑未受影響。
- `renderKpis()` 只改 `kpiNextRun` 文字，其餘 KPI 計算不變。
- ICS 下載按鈕仍使用原本的 `downloadTextFile()`，檔名與 MIME type 不變。
- 無新增外部依賴。

---

## 6. TODO 狀態

| 項目 | 狀態 |
|---|---|
| P1-7 統一排程計算 | 已勾選，Batch B 完成 |
| P1-8 ICS 完整欄位與正確時間 | 已勾選，Batch B 完成 |
| P1-4／5／6／9／10／11／12／14 | 尚未完成 |
| P2／P3 | 尚未完成 |

---

## 7. 結論

**Batch B PASS。**

P1-7 與 P1-8 已完成：

- 下次執行時間現在會正確考慮每日／每週／每月、執行時間與跨日／跨週／跨月邊界。
- KPI 顯示完整日期、星期與時間。
- `.ics` 使用未來時間、完整基本欄位與正確 RRULE，不再有硬編碼日期。

剩餘風險主要是外部行事曆相容性與 `VTIMEZONE`，不阻擋 Batch B 驗收；建議在 P2／P3 補上實際匯入測試與時區區塊。

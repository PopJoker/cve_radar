# CVE Radar Batch A 驗收報告

- **報告時間**：2026-12-10 07:55（本地時間）
- **批次範圍**：`TODO.md` P1-1、P1-2、P1-3、P1-13
- **變更檔案**：`index.html`、`radar.css`、`TODO.md`
- **結論**：**Batch A 通過**。4 個項目已完成，沒有發現 JS 例外、console error 或版面溢出；P1 其餘項目仍待後續批次處理。

---

## 1. 本批完成項目

| TODO | 項目 | 狀態 |
|---|---|---|
| P1-1 | `/radar.css` 改相對路徑 | 完成 |
| P1-2 | 移除多餘的 2 個 `</div>` | 完成 |
| P1-3 | 分頁切換只 toggle class，同步 ARIA | 完成，另補 tab 鍵盤導覽 |
| P1-13 | 淺色主題移除白色方塊、恢復語意色 | 完成 |

---

## 2. 實作內容

### 2.1 CSS 相對路徑

`index.html:16`：

```html
<link rel="stylesheet" href="./radar.css" />
```

同時確認：

- HTTP 靜態伺服器下 CSS 正常載入。
- `file:///C:/Users/User/Desktop/cve_radar/index.html` 下 CSS 仍正常載入。
- `.app-shell` 的 computed `display` 為 `grid`，證明 `radar.css` 確實生效，而非只靠 inline style。

### 2.2 HTML 結構

原檔案有 4 個連續 `</div>`，但實際只需要關閉 `.workspace` 與 `.app-shell` 兩個容器。已移除多餘的 2 個結束標籤。

修正後：

- `<div>`：**160 個開始、160 個結束**，差額 0。
- `<section>`：**4 個開始、4 個結束**，差額 0。
- Chrome DOM 可正常建立，引導 Modal 位於 `body` 層級，沒有被錯誤包進 `.app-shell`。

> 本批以標籤計數＋Chrome DOM 渲染驗證取代完整 HTML validator；P3 再補 `html-validate`。

### 2.3 Tabs 與 ARIA

HTML 改為標準 tab pattern：

- `.side-nav`：`role="tablist"`、`aria-orientation="vertical"`。
- 4 個按鈕：`role="tab"`、`aria-controls`、`aria-selected`、`aria-current`、`tabindex`。
- 4 個 panel：`role="tabpanel"`、`aria-labelledby`、`tabindex="0"`。

JavaScript 新增 `activateTab()`：

```js
function activateTab(target, focusTab = false) {
  tabButtons.forEach(btn => {
    const active = btn.dataset.tab === target;
    btn.classList.toggle('border-cyan-400', active);
    btn.classList.toggle('text-cyan-300', active);
    btn.setAttribute('aria-selected', String(active));
    btn.setAttribute('aria-current', active ? 'page' : 'false');
    btn.tabIndex = active ? 0 : -1;
    if (active && focusTab) btn.focus();
  });
  tabViews.forEach(view => {
    const active = view.id === `view-${target}`;
    view.classList.toggle('hidden', !active);
    view.setAttribute('aria-hidden', String(!active));
  });
}
```

重點：

- **不再覆寫整個 `className`**，只 toggle `border-cyan-400`／`text-cyan-300`。
- 同步 `aria-selected`、`aria-current`、`tabindex`。
- 同步 panel 的 `hidden` class 與 `aria-hidden`。
- 新增 `ArrowUp`／`ArrowDown`／`ArrowLeft`／`ArrowRight`／`Home`／`End` 鍵盤導覽。

### 2.4 淺色主題

`radar.css:36` 移除：

```css
html.theme-light #view-dashboard>div:first-child>div{background:#fff!important}
```

移除後，intro 區塊回歸透明背景，不再出現突兀的白色方塊。

`radar.css:37` 將四級嚴重度改為各自語意色：

| 嚴重度 | 淺色主題色 | 白底對比 | 淡色 badge 底對比 |
|---|---|---:|---:|
| CRITICAL / rose | `#b42318` | 6.57:1 | 5.06:1 |
| HIGH / orange | `#9a3412` | 7.31:1 | 5.95:1 |
| MEDIUM / amber | `#92400e` | 7.09:1 | 6.10:1 |
| LOW / emerald | `#065f46` | 7.68:1 | 6.36:1 |

> 對比計算方式：WCAG relative luminance；badge 底色以 `bg-*-500/20` 與白色混合後計算。四級皆高於一般文字 4.5:1 門檻。

---

## 3. 測試方法

### 3.1 靜態檢查

1. 以 Node 抽出 `index.html` 的兩個 inline script。
2. 分別執行 `node --check`：
   - `inline-1.js`：通過。
   - `inline-2.js`：通過。
3. 以正規表達式統計 HTML 容器：
   - `div` 160/160。
   - `section` 4/4。
4. 以 Chrome DOM 檢查：
   - 重複 ID：0。
   - `aria-controls` 指向不存在的 panel：0。
   - `aria-labelledby` 指向不存在的 tab：0。

### 3.2 瀏覽器自動化

環境：

- Chrome Headless **158.0.8127.108**
- Chrome DevTools Protocol（CDP）
- 靜態伺服器：`http://127.0.0.1:8765/`
- 視窗：1440 × 1000、390 × 844
- 使用全新 profile，確認 onboarding 正常出現後關閉，再載入離線範例資料。

測試流程：

1. 檢查 CSS link、`radar.css` stylesheet 是否載入。
2. 點擊「追蹤項目」tab，檢查：
   - active class 是否只出現在正確按鈕。
   - `aria-selected`／`aria-current`／`tabindex` 是否同步。
   - 是否還有舊的 `border-b-2`、`px-3` 等被覆寫的 class。
   - panel 的 `hidden`／`aria-hidden` 是否正確。
3. 將焦點放在「追蹤項目」，送出 `ArrowDown`，確認焦點與選取移到「排程與自動化」。
4. 切回 dashboard，載入範例資料。
5. 切換淺色主題，讀取 severity badge 的 computed color 與 intro 背景。
6. 另建 temporary span 測 `text-emerald-300`，補足範例資料沒有 LOW 的情況。
7. 切到 390 × 844，檢查頁面水平溢出與表格內部捲動。
8. 導覽至 `file://` 版本，確認相對 CSS 仍載入。
9. 收集 console error 與 `Runtime.exceptionThrown`。

### 3.3 視覺檢查

以 CDP 擷取三張截圖：

- `batchA-dark.png`：1440 × 1000 深色主題。
- `batchA-light.png`：1440 × 1000 淺色主題。
- `batchA-mobile-light.png`：390 × 844 淺色主題。

截圖確認：

- 側欄 tab 沒有變成橫向分頁樣式。
- 淺色主題卡片、文字、圖表正常。
- intro 不再有白色方塊。
- 行動版 4 個 tab 仍可辨識，頁面沒有水平溢出。

> 截圖與測試腳本位於暫存目錄，未納入專案；本報告只記錄結果。

---

## 4. 測試結果

| 驗收項目 | 結果 | 證據 |
|---|---|---|
| CSS 相對路徑（HTTP） | **PASS** | `cssHref="./radar.css"`、`cssLoaded=true`、`.app-shell display=grid` |
| CSS 相對路徑（`file://`） | **PASS** | `cssHref="./radar.css"`、`cssLoaded=true`、`.app-shell display=grid` |
| HTML `div` 平衡 | **PASS** | 160 開始 / 160 結束 |
| HTML `section` 平衡 | **PASS** | 4 開始 / 4 結束 |
| 重複 ID | **PASS** | 0 個 |
| `aria-controls`／`aria-labelledby` 參照 | **PASS** | 0 個失效參照 |
| Tab 初始狀態 | **PASS** | dashboard `aria-selected=true`、`aria-current=page`、`tabindex=0`；其餘 `false`／`-1` |
| Tab 點擊切換 | **PASS** | watchlist 取得 active class；dashboard 移除；panel 正確顯示／隱藏 |
| Tab class 未被覆寫 | **PASS** | 所有 tab 都沒有 `border-b-2`、`px-3` 等舊 class |
| Tab 鍵盤導覽 | **PASS** | 焦點在 watchlist 時按 `ArrowDown`，焦點與選取移到 schedule |
| 淺色主題 severity 色 | **PASS** | rose `rgb(180,35,24)`、orange `rgb(154,52,18)`、amber `rgb(146,64,14)`、emerald `rgb(6,95,70)` |
| 淺色主題白色方塊 | **PASS** | intro 與 intro-copy 背景皆 `rgba(0,0,0,0)` |
| 1440px 水平溢出 | **PASS** | `pageOverflow=0` |
| 390px 水平溢出 | **PASS** | `pageOverflow=0` |
| 390px 表格內部捲動 | **PASS** | `clientWidth=368`、`scrollWidth=970`、`overflow-x=auto` |
| JS 例外 | **PASS** | 0 個 |
| Console error | **PASS** | 0 個 |
| 視覺檢查 | **PASS** | 深色／淺色／行動版截圖皆正常 |

---

## 5. 審核與風險

### 5.1 通過原因

- 修改範圍集中，沒有改動 NVD 查詢、資料夾同步、排程或資料模型，降低回歸風險。
- Tab 切換不再覆寫 `className`，保留 `.tab-btn` 的原始 sidebar 樣式。
- ARIA 狀態與 panel 顯示狀態同步，且所有 `aria-controls`／`aria-labelledby` 都能解析。
- 淺色主題四級色都通過白底與淡色 badge 底對比檢查，沒有只「看起來有顏色」但對比不足。
- `file://` 與 HTTP 都已實測，CSS 相對路徑不是只在開發伺服器有效。

### 5.2 已知限制／不在本批範圍

- 本批沒有處理 P1 的資料夾、排程、CVE 模型、匯入驗證、備份 Key 等項目。
- Tabs 已補標準角色與鍵盤導覽，但 P2 的引導 Modal 焦點鎖定／Esc／焦點返回、Toast `aria-live`、圖表替代內容仍未完成。
- 行動版「設定與資料匯入」、「連結本機資料夾」入口仍被隱藏（P2）。
- Toast 仍固定在右下，可能遮住分頁列（P2）。
- 淺色主題只修 severity 色與白色方塊；其他淺色主題細節仍建議在後續批次一起做視覺回歸。

### 5.3 後續建議

1. 進入 **Batch B：排程計算、KPI、ICS**。
2. Batch B 完成後，再處理 Batch C 的資料夾與 IndexedDB（需要一次真實資料夾授權手動驗證）。
3. Batch D 完成後，再跑完整 P1 驗收（包含重新載入、資料夾增減頁、匯入匯出、已處理往返）。

---

## 6. 結論

**Batch A 可以視為完成並通過驗收。**

- 4 個 P1 項目已完成。
- 沒有 JS 例外、console error、HTML 容器不平衡或頁面水平溢出。
- 深色／淺色／行動版視覺檢查正常。
- 尚未完成的是 P1-4～P1-12、P1-14，以及 P2／P3；不影響本批結論。

import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const STORAGE_KEY = 'cve_radar_state_v1';

async function closeOnboarding(page) {
  const onboarding = page.locator('#onboardingModal');
  if (await onboarding.isVisible()) await page.locator('#btnCloseOnboarding').click();
}

test('首次載入：0 個 JS 例外、必要資源載入、引導 Modal 正常', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await expect(page.locator('#onboardingModal')).toBeVisible();
  const assets = await page.evaluate(() => ({
    chart: typeof window.Chart !== 'undefined',
    lucide: typeof window.lucide !== 'undefined',
    tailwindApplied: getComputedStyle(document.querySelector('.glass-card')).borderRadius !== '0px'
  }));
  expect(assets).toEqual({ chart: true, lucide: true, tailwindApplied: true });
  await page.locator('#btnCloseOnboarding').click();
  await expect(page.locator('#onboardingModal')).toBeHidden();
  expect(errors).toEqual([]);
});

test('1440px 與 390px：無頁面水平溢出，表格可內部捲動', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/');
    await closeOnboarding(page);
    await page.locator('[data-tab="dashboard"]').click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow, `${width}px 頁面溢出`).toBeLessThanOrEqual(0);
    if (width === 390) {
      const table = await page.evaluate(() => {
        const region = document.querySelector('.table-scroll-region');
        return {
          client: region.clientWidth,
          scroll: region.scrollWidth,
          overflowX: getComputedStyle(region).overflowX
        };
      });
      expect(table.scroll).toBeGreaterThan(table.client);
      expect(table.overflowX).toBe('auto');
    }
  }
});

test('深／淺色主題與 Modal', async ({ page }) => {
  await page.goto('/');
  await closeOnboarding(page);
  await page.locator('#btnLoadSampleCves').click();
  await page.locator('#btnThemeToggle').click();
  await expect(page.locator('html')).toHaveClass(/theme-light/);
  const rose = await page.evaluate(() => getComputedStyle(document.querySelector('.text-rose-400')).color);
  expect(rose).toBe('rgb(180, 35, 24)');
  await expect(page.locator('#severityChart')).toBeVisible();
  await page.locator('#cveTableBody .btn-detail').first().click();
  await expect(page.locator('#cveDetailModal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#cveDetailModal')).toBeHidden();
  await page.locator('#btnThemeToggle').click();
  await expect(page.locator('html')).not.toHaveClass(/theme-light/);
});

test('匯入／匯出、排程與已處理標記往返', async ({ page }) => {
  await page.goto('/');
  await closeOnboarding(page);

  // 排程儲存
  await page.locator('#tab-schedule').click();
  await page.fill('#schedTime', '23:45');
  await page.locator('#btnSaveSchedule').click();

  // 載入範例並標記第一筆已處理
  await page.locator('#tab-dashboard').click();
  await page.locator('#btnLoadSampleCves').click();
  await page.locator('#cveTableBody .btn-detail').first().click();
  const ackId = await page.locator('#detailCveId').textContent();
  await page.locator('#btnToggleAck').click();
  await page.locator('#btnCloseDetail').click();

  // 匯出備份不含 API Key
  await page.locator('#tab-storage').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#btnExportAllJson').click()]);
  const backup = fs.readFileSync(await download.path(), 'utf8');
  expect(backup).not.toContain('nvdApiKey');

  // 重新載入後排程與已處理狀態仍在
  await page.reload();
  await page.locator('#tab-schedule').click();
  await expect(page.locator('#schedTime')).toHaveValue('23:45');
  await page.locator('#tab-dashboard').click();
  const ackRow = page.locator('#cveTableBody tr', { hasText: ackId });
  await expect(ackRow).toContainText('已處理');

  // 匯入只含 watchlist 的 JSON
  await page.locator('#tab-storage').click();
  await page.locator('#fileInputStorage').setInputFiles({
    name: 'import.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ watchlist: [{ id: 'wl-imp', keyword: 'zlib', tag: 'lib', minSeverity: 'ALL', enabled: true }] })
    )
  });
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key)).watchlist.some((w) => w.keyword === 'zlib'),
        STORAGE_KEY
      )
    )
    .toBe(true);
});

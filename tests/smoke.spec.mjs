import { test, expect } from './fixtures.mjs';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
});

test('首頁載入、導覽與基本互動', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    // 測試刻意以 stub 攔截 CDN，SRI 擋下 stub 的資源錯誤不算應用程式錯誤。
    if (msg.type() === 'error' && !/integrity|Failed to load resource/i.test(msg.text())) errors.push(msg.text());
  });

  await page.goto('/');
  await expect(page).toHaveTitle(/CVE Radar/);
  await expect(page.locator('#view-dashboard')).toBeVisible();

  // 關閉引導 Modal（若有）
  const onboarding = page.locator('#onboardingModal');
  if (await onboarding.isVisible()) {
    await page.locator('#btnCloseOnboarding').click();
  }

  // 載入離線範例並確認表格有資料
  await page.locator('#btnLoadSampleCves').click();
  await expect(page.locator('#cveTableBody tr').first()).toContainText('CVE-');

  // 切換追蹤項目分頁
  await page.locator('#tab-watchlist').click();
  await expect(page.locator('#view-watchlist')).toBeVisible();

  expect(errors).toEqual([]);
});

test('行動版 390px 無頁面水平溢出', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const onboarding = page.locator('#onboardingModal');
  if (await onboarding.isVisible()) {
    await page.locator('#btnCloseOnboarding').click();
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('axe 無 critical 無障礙違規', async ({ page }) => {
  await page.goto('/');
  const onboarding = page.locator('#onboardingModal');
  if (await onboarding.isVisible()) {
    await page.locator('#btnCloseOnboarding').click();
  }
  const results = await new AxeBuilder({ page }).analyze();
  const critical = results.violations.filter((v) => v.impact === 'critical');
  expect(
    critical,
    JSON.stringify(
      critical.map((v) => ({ id: v.id, help: v.help })),
      null,
      2
    )
  ).toEqual([]);
});

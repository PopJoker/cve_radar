import { test as base, expect } from '@playwright/test';

// 以本機 stub 取代外部 CDN，讓測試不依賴網路。
const CDN_PATTERN = /(cdn\.jsdelivr\.net|unpkg\.com)/;

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(CDN_PATTERN, (route) => {
      const isChart = route.request().url().includes('chart');
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: isChart
          ? 'window.Chart = class { constructor() {} destroy() {} };'
          : 'window.lucide = { createIcons() {} };'
      });
    });
    await use(page);
  }
});

export { expect };

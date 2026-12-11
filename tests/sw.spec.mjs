import { test, expect } from '@playwright/test';

// 此檔需要真正的 Service Worker，覆寫全域的 block 設定。
test.use({ serviceWorkers: 'allow' });

test('Service Worker 註冊、啟用並快取應用外殼', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(
    async () => {
      if (!('serviceWorker' in navigator)) return false;
      const registration = await navigator.serviceWorker.getRegistration();
      return !!(registration && registration.active);
    },
    null,
    { timeout: 10000 }
  );

  const cachedPaths = await page.evaluate(async () => {
    const keys = await caches.keys();
    const shellKey = keys.find((key) => key.includes('shell'));
    if (!shellKey) return [];
    const cache = await caches.open(shellKey);
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });

  expect(cachedPaths).toEqual(expect.arrayContaining(['/', '/index.html', '/radar.css', '/tailwind.css']));
});

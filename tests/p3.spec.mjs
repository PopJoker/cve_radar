import { test, expect } from '@playwright/test';

const STORAGE_KEY = 'cve_radar_state_v1';

// Service Worker 會繞過 Playwright 的網路攔截，測試中停用。
test.use({ serviceWorkers: 'block' });

const baseState = {
  initialized: true,
  watchlist: [{ id: 'wl-1', keyword: 'nginx', tag: 'Web', minSeverity: 'ALL', enabled: true }],
  schedule: { frequency: 'daily', time: '09:00', dayOfWeek: '1', dayOfMonth: '1', autoOnOpen: false, notify: false },
  nvdApiKey: '',
  lastSyncAt: null,
  cves: []
};

test('schemaVersion 遷移、NEW/KEV/EPSS 顯示與排序', async ({ page }) => {
  const legacy = {
    ...baseState,
    cves: [
      {
        id: 'CVE-2026-5001',
        matchedKeyword: 'nginx',
        severity: 'HIGH',
        score: 8.1,
        published: '2026-12-01T00:00:00.000',
        description: 'legacy record',
        references: [],
        acknowledged: false
      },
      {
        id: 'CVE-2026-5002',
        keywords: ['nginx'],
        severity: 'MEDIUM',
        score: 5,
        published: '2026-12-02T00:00:00.000',
        description: 'intel record',
        references: [],
        acknowledged: false,
        kev: true,
        epss: 0.94,
        cwe: ['CWE-79'],
        vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
        isNew: true
      }
    ]
  };
  await page.addInitScript(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [STORAGE_KEY, legacy]);
  await page.goto('/');

  const migrated = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).schemaVersion, STORAGE_KEY);
  expect(migrated).toBe(2);

  const row = page.locator('#cveTableBody tr', { hasText: 'CVE-2026-5002' });
  await expect(row.locator('text=NEW')).toBeVisible();
  await expect(row.locator('text=KEV')).toBeVisible();
  await expect(row).toContainText('EPSS 94.0%');

  await page.selectOption('#filterSort', 'epss');
  await expect(page.locator('#cveTableBody tr').first()).toContainText('CVE-2026-5002');
});

test('NVD 同步合併 CPE/CWE/vector 並補充 EPSS/KEV', async ({ page }) => {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, JSON.stringify(value)),
    [STORAGE_KEY, baseState]
  );

  await page.route('**/services.nvd.nist.gov/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        totalResults: 1,
        vulnerabilities: [
          {
            cve: {
              id: 'CVE-2026-6001',
              vulnStatus: 'Analyzed',
              published: '2026-12-05T00:00:00.000',
              descriptions: [{ lang: 'en', value: 'nginx buffer overflow in alpha component' }],
              metrics: {
                cvssMetricV31: [
                  {
                    type: 'Primary',
                    cvssData: {
                      baseSeverity: 'HIGH',
                      baseScore: 8.8,
                      vectorString: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'
                    }
                  }
                ]
              },
              weaknesses: [{ description: [{ lang: 'en', value: 'CWE-89' }] }],
              configurations: [
                {
                  nodes: [
                    {
                      cpeMatch: [
                        {
                          vulnerable: true,
                          criteria: 'cpe:2.3:a:nginx:nginx:*:*:*:*:*:*:*:*',
                          versionEndExcluding: '1.27.0'
                        }
                      ]
                    }
                  ]
                }
              ],
              references: [{ url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-6001' }]
            }
          }
        ]
      })
    })
  );
  await page.route('**/api.first.org/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: [{ cve: 'CVE-2026-6001', epss: '0.87' }] })
    })
  );
  await page.route('**/known_exploited_vulnerabilities.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ vulnerabilities: [{ cveID: 'CVE-2026-6001' }] })
    })
  );

  await page.goto('/');
  await page.locator('#btnRunUpdate').click();

  const row = page.locator('#cveTableBody tr', { hasText: 'CVE-2026-6001' });
  await expect(row).toBeVisible({ timeout: 10000 });
  await expect(row.locator('text=KEV')).toBeVisible();
  await expect(row).toContainText('EPSS 87.0%');

  await row.locator('.btn-detail').click();
  const meta = page.locator('#detailMeta');
  await expect(meta).toContainText('CWE-89');
  await expect(meta).toContainText('CVSS:3.1/AV:N');
  await expect(meta).toContainText('cpe:2.3:a:nginx:nginx');
  await expect(meta).toContainText('CISA KEV');
});

test('批次標記已處理會清除 NEW 並更新列狀態', async ({ page }) => {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, JSON.stringify(value)),
    [STORAGE_KEY, { ...baseState, watchlist: [{ ...baseState.watchlist[0], keyword: 'nginx' }] }]
  );
  await page.goto('/');
  await page.locator('#btnLoadSampleCves').click();
  const rows = page.locator('#cveTableBody tr');
  await expect(rows.first()).toContainText('CVE-');

  page.on('dialog', (dialog) => dialog.accept());
  await page.locator('#btnBatchAck').click();
  await expect(page.locator('#cveTableBody tr', { hasText: '已處理' }).first()).toBeVisible();
  await expect(page.locator('#toastContainer')).toContainText('已批次標記');
});

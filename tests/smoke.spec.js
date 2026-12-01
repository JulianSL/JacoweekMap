// Smoke test for the main flows at phone size. It checks behaviour, not pixels.
const { test, expect } = require('@playwright/test');

// Collect page errors and failed same-origin requests for every test
test.beforeEach(async ({ page }, info) => {
  info.problems = [];
  page.on('pageerror', e => info.problems.push('page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') info.problems.push('console: ' + m.text()); });
  page.on('response', r => {
    if (r.url().startsWith('http://127.0.0.1') && r.status() >= 400) info.problems.push(`HTTP ${r.status()} ${r.url()}`);
  });
  await page.goto('/');
  await expect(page.locator('#plan .booth').first()).toBeVisible();
});
test.afterEach(async ({}, info) => {
  expect(info.problems, 'no errors or missing files').toEqual([]);
});

const tapBooth = async (page, code) => {
  // Centre the booth on screen, then tap it like a finger would
  await page.evaluate(c => window.JCW_APP.selectBooth(c), code);
  await page.locator('[data-act=close-card]').click();
  const box = await page.locator(`.booth[data-codes~="${code}"], .booth[data-code="${code}"]`).first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

test('map renders booths with names at the default zoom', async ({ page }) => {
  expect(await page.locator('#plan .booth').count()).toBeGreaterThan(200);
  await expect(page.locator('#map-svg')).toHaveClass(/names/);
  expect(await page.locator('.booth[data-codes*="|"]').count(), 'merged multi-booth cells').toBeGreaterThan(30);
});

test('tap a booth, open details, add to the Visit List', async ({ page }) => {
  await tapBooth(page, 'C89');
  await expect(page.locator('#sheet')).toContainText('Common Grounds');
  await page.getByRole('button', { name: 'Details' }).click();
  const detail = page.locator('#detail');
  await expect(detail.locator('h1')).toHaveText(/Common Grounds/i);
  await expect(detail.locator('.detail-banner img')).toHaveJSProperty('complete', true);
  await expect(detail.locator('.avatar.lg.photo img')).toBeVisible();
  await detail.getByRole('button', { name: 'Add to Visit List' }).click();
  await expect(page.locator('#tab-badge')).toHaveText('1');
});

test('search shows results with Instagram avatars', async ({ page }) => {
  await page.locator('[data-act=open-search]').click();
  await page.locator('#q').fill('roast');
  const rows = page.locator('#results .ex-row');
  expect(await rows.count()).toBeGreaterThan(20);
  const first = rows.first().locator('.avatar.photo img');
  await expect(first).toBeVisible();
  expect(await first.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
});

test('category chip on the map dims other booths', async ({ page }) => {
  await page.locator('#sheet [data-act=map-cat][data-cat=Equipment]').click();
  await expect(page.locator('#sheet')).toContainText(/\d+ highlighted/);
  expect(await page.locator('#plan .booth.dimmed').count()).toBeGreaterThan(100);
  await page.locator('#sheet [data-act=map-cat][data-cat=All]').click();
  await expect(page.locator('#plan .booth.dimmed')).toHaveCount(0);
});

test('swipe left on a browse row saves it, swipe again removes it', async ({ page }) => {
  await page.locator('[data-act=browse]').click();
  await expect(page.locator('.index-rail')).toHaveCount(0);
  const wrap = page.locator('#results .ex-swipe').first();
  const settled = async () => {   // wait for the sheet to finish sliding up
    let a = await wrap.boundingBox(), b;
    for (;;) { await page.waitForTimeout(100); b = await wrap.boundingBox(); if (b.y === a.y) return b; a = b; }
  };
  const swipeLeft = async () => {
    const box = await settled();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width - 40, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + box.width - 40 - i * 18, y);
    await page.mouse.up();
  };
  await swipeLeft();
  await expect(page.locator('#tab-badge')).toHaveText('1');
  await expect(wrap).toHaveClass(/saved/);
  await expect(wrap.locator('.saved-ic')).toBeVisible();
  await expect(page.locator('#detail')).toBeHidden();   // the swipe didn't also open the row
  await swipeLeft();
  await expect(page.locator('#tab-badge')).toBeHidden();
  await expect(wrap).not.toHaveClass(/saved/);
  // A short drag does nothing
  const box = await settled();
  await page.mouse.move(box.x + box.width - 40, box.y + 30); await page.mouse.down();
  await page.mouse.move(box.x + box.width - 80, box.y + 30, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(400);
  await expect(page.locator('#tab-badge')).toBeHidden();
});

test('legend folds and unfolds',async ({ page }) => {
  const legend = page.locator('#legend');
  const toggle = page.locator('#legend-toggle');
  const open = !(await legend.evaluate(l => l.classList.contains('closed')));
  await toggle.click();
  await expect(legend).toHaveClass(open ? /closed/ : /^(?!.*closed)/);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', String(open));
});

test('saved entries for exhibitors missing from the data are kept, not deleted', async ({ page }) => {
  // A visitor saved an exhibitor whose ID later disappeared from the refreshed data
  await page.evaluate(() => localStorage.setItem('jcw-booth-finder.v1', JSON.stringify({
    visit: { 'gone-exhibitor': { t: 1, v: true } },
    wish: { 'gone-exhibitor': [{ id: 'x1', text: 'Beans I wanted', done: false }] },
  })));
  await page.reload();
  // It is hidden from the Visit List...
  await page.locator('.tab[data-tab=list]').click();
  await expect(page.locator('.visit-row')).toHaveCount(0);
  // ...and still saved after the app writes new data
  await page.locator('.tab[data-tab=map]').click();
  await tapBooth(page, 'C89');
  await page.locator('#sheet').getByRole('button', { name: 'Add to Visit List' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('jcw-booth-finder.v1')));
  expect(saved.visit['gone-exhibitor']).toBeTruthy();
  expect(saved.wish['gone-exhibitor'][0].text).toBe('Beans I wanted');
  expect(Object.keys(saved.visit)).toHaveLength(2);
  expect(saved.schema).toBe(1);
});

test('Visit List: mark visited, wishlist survives a reload', async ({ page }) => {
  await tapBooth(page, 'C89');
  await page.getByRole('button', { name: 'Details' }).click();
  await page.locator('#detail').getByRole('button', { name: 'Add to Visit List' }).click();
  await page.locator('#wish-input').fill('Seasonal espresso blend, 250g');
  await page.locator('#wish-input').press('Enter');
  await expect(page.locator('.wish-item')).toHaveCount(1);
  await page.locator('#detail [data-act=back]').click();
  await page.locator('.tab[data-tab=list]').click();
  await expect(page.locator('.visit-row')).toHaveCount(1);
  await expect(page.locator('.visit-row')).toContainText('1 to buy');
  await page.locator('.visit-row [data-act=toggle-visited]').click();
  await expect(page.locator('.visit-row.done')).toHaveCount(1);
  await page.reload();
  await page.locator('.tab[data-tab=list]').click();
  await expect(page.locator('.visit-row.done')).toHaveCount(1);
});

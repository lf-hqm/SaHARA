import { test, expect, type Page } from '@playwright/test';
const accounts = [
  ['Graduate/Student', 'aisyah.stem@gmail.com', 'Sahara2026!', 'graduate'],
  ['I am a Career Centre Officer', 'admin.cedec@ums.edu.my', 'Cedec2026!', 'cedec_admin'],
  ['I am an Industry Employer', 'hr@kibingsolar.my', 'Kibing2026!', 'employer'],
];
async function checkLandingImages(p: Page) {
  await p.waitForFunction(() => {
    const photos = [...document.images].filter((image) => image.src.includes('/assets/aistudio/image_'));
    return photos.length >= 3 && photos.every((image) => image.complete && image.naturalWidth > 0);
  });
}
async function dismiss(p: Page) {
  const skip = p.getByRole('button', { name: 'Skip Tour', exact: true });
  await skip.waitFor({ timeout: 4000 });
  await skip.click();
}
async function verifyViewport(p: Page) {
  const bad = await p.evaluate(() =>
    Array.from(document.querySelectorAll('main,header,nav.fixed,.role-portal,body'))
      .filter((e) => e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.tagName, e.scrollWidth, e.clientWidth]),
  );
  expect.soft(bad).toEqual([]);
}
for (const [label, email, password, role] of accounts) {
  test('sign in, all role tabs, language, session and logout — ' + role, async ({ page: p }) => {
    const errors: string[] = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    p.on('requestfailed', (r) => errors.push(r.url() + ' ' + r.failure()?.errorText));
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    await p.goto('/');
    await checkLandingImages(p);
    await p.waitForLoadState('networkidle');
    await p.getByRole('button', { name: 'Sign In', exact: true }).first().click();
    await p
      .locator('section[aria-labelledby=role-selection-heading]')
      .getByText(label, { exact: true })
      .click();
    await p.locator('#login-email').fill(email);
    await p.locator('#login-password').fill(password);
    await p.locator('form button[type=submit]').first().click();
    await dismiss(p);
    const user = async () => (await (await p.request.get('/api/auth/me')).json()).user;
    expect((await user()).role).toBe(role);
    await expect(p.locator('.hire-summary')).toBeVisible();
    await p.waitForLoadState('networkidle');
    await p.reload();
    await expect(p.locator('.hire-summary')).toBeVisible();
    expect((await user()).role).toBe(role);
    const nav = p.locator('aside nav button');
    const n = await nav.count();
    expect(n).toBeGreaterThanOrEqual(7);
    for (let i = 0; i < n; i++) {
      await nav.nth(i).click();
      await expect(nav.nth(i)).toHaveAttribute('aria-current', 'page');
      await expect(p.locator('main')).not.toBeEmpty();
      await p.waitForLoadState('networkidle');
      await verifyViewport(p);
      for (const width of [320, 390, 768]) {
        await p.setViewportSize({ width, height: width === 390 ? 844 : 840 });
        await verifyViewport(p);
      }
      await p.setViewportSize({ width: 1440, height: 900 });
    }
    await nav.first().click();
    await p.locator('aside').getByText('BM', { exact: true }).click();
    await expect(p.locator('.hire-summary')).toContainText('Permohonan');
    await p.setViewportSize({ width: 360, height: 780 });
    await verifyViewport(p);
    await p.setViewportSize({ width: 1440, height: 940 });
    await p.locator('aside').getByText('EN', { exact: true }).click();
    if (role === 'cedec_admin') {
      await nav.filter({ hasText: 'Reports' }).click();
      const download = p.waitForEvent('download');
      await p.getByRole('button', { name: 'Download Report', exact: true }).click();
      expect((await download).suggestedFilename()).toMatch(/\.csv$/i);
    }
    if (role === 'graduate') {
      await nav.filter({ hasText: 'My Profile' }).click();
      await p.locator('#prof-headline').fill('Software engineering graduate');
      await p.getByRole('button', { name: 'Save Section Changes' }).last().click();
      await expect(p.getByText(/Extended profile details saved/i).first()).toBeVisible();
      await nav.filter({ hasText: 'Employment Status' }).click();
      await p.getByRole('radio').nth(1).click();
      await p.getByRole('button', { name: 'Save Changes', exact: true }).click();
      await expect(p.getByText('Your employment status has been updated.').first()).toBeVisible();
      await nav.filter({ hasText: 'My Résumé' }).click();
      await expect(p.locator('[data-resume-sheet]')).toContainText('Software engineering graduate');
      const download = p.waitForEvent('download');
      await p.getByRole('button', { name: 'Download PDF', exact: true }).first().click();
      expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
      await p.evaluate(() => {
        window.print = () => {
          document.documentElement.dataset.printRequested = 'yes';
        };
      });
      await p.getByRole('button', { name: 'Print Résumé', exact: true }).first().click();
      await expect(p.locator('html')).toHaveAttribute('data-print-requested', 'yes');
    }
    await p.locator('aside').getByText('Sign Out', { exact: true }).click();
    await expect(p.locator('.role-portal')).toHaveCount(0);
    expect(await user()).toBeNull();
    // The landing page is remounted on logout. Let its original images finish before reloading.
    await checkLandingImages(p);
    await p.waitForLoadState('networkidle');
    await p.reload();
    await p.waitForLoadState('networkidle');
    await expect(p.getByRole('button', { name: 'Sign In', exact: true }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

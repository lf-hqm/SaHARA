import { test, expect } from '@playwright/test';
test('registration wizard validates confirmation and persists a graduate account', async ({
  page: p,
}) => {
  const failures: string[] = [];
  p.on('pageerror', (e) => failures.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') failures.push(m.text());
  });
  p.on('requestfailed', (r) => failures.push(r.url()));
  const click = (name: string) => p.getByRole('button', { name, exact: true }).first().click();
  const field = (key: string) => p.locator('#wiz-' + key);
  const fill = (key: string, value: string) => field(key).fill(value);
  await p.goto('/');
  await click('Create Free Graduate/Student Profile');
  await fill('name', 'Siti Example');
  await fill('email', 'siti@example.test');
  await fill('password', 'Example2026!');
  await fill('confirm-password', 'Wrong2026!');
  await fill('phone', '013-5558822');
  await click('Continue');
  await expect(field('confirm-password')).toHaveAttribute('aria-invalid', 'true');
  await fill('confirm-password', 'Example2026!');
  await click('Continue');
  await fill('institution', 'Sample College');
  await fill('faculty', 'Engineering');
  await field('qual').selectOption('TVET Diploma');
  await fill('programme', 'Solar Engineering');
  await field('year').selectOption('2026');
  await field('transcript').selectOption({ index: 1 });
  await click('Continue');
  await fill('tech-skills', 'Testing');
  await field('tech-skills').press('Enter');
  await p.locator('main input[type=checkbox]').nth(0).check();
  await p.locator('main input[type=checkbox]').nth(1).check();
  await click('Continue');
  await p.locator('input[name=wizard-employment-status]').first().check();
  await fill('pref-field', 'Solar energy');
  await field('pref-location').selectOption({ index: 1 });
  await field('availability').selectOption({ index: 1 });
  await click('Continue');
  await field('account-consent').check();
  await click('Complete My Profile');
  await click('Go to My Dashboard');
  await click('Skip Tour');
  await expect(p.locator('aside')).toContainText('Siti Example');
  await p.reload();
  await expect(p.locator('aside')).toContainText('Siti Example');
  expect(failures).toEqual([]);
});
test('recruitment service failure leaves legacy tabs usable and can be retried', async ({ page: p }) => {
  await p.request.post('/api/auth/demo', {
    data: { role: 'graduate' },
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  await p.route(
    '**/api/recruitment',
    (r) => r.fulfill({ status: 503, json: { error: 'Unavailable' } }),
    { times: 1 },
  );
  await p.goto('/');
  await p.getByText('Skip Tour', { exact: true }).click();
  await expect(p.locator('aside nav').getByText('My Profile')).toBeVisible();
  await p.getByRole('alert').getByText('Refresh', { exact: true }).click();
  await expect(p.locator('.hire-summary')).toBeVisible();
});

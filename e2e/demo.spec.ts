import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('public demo, privacy, eight PDF downloads, saved design, role switch and reset', async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  p.on('requestfailed', (r) => errors.push(r.url()));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  p.on('pageerror', (e) => errors.push(e.message));
  const click = async (name: string) => p.getByRole('button', { name, exact: true }).first().click();
  await p.goto('/');
  await click('Try Live Demo');
  await click('Launch Graduate/Student Demo');
  await click('Skip Tour');
  await p.locator('aside nav').getByText('Help & Settings').click();
  const toggle = p.locator('main input[type=checkbox]').first();
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toBeEnabled();
  await p.locator('aside nav').getByText('My Résumé').click();
  const choices = p.locator('[data-template-card]');
  await expect(choices).toHaveCount(8);
  for (let i = 0; i < 8; i++) {
    await choices.nth(i).click();
    await expect(choices.nth(i)).toHaveAttribute('aria-checked', 'true');
    const save = p.waitForEvent('download', { timeout: 12000 });
    await click('Download PDF');
    const file = await save;
    const bytes = await readFile(await file.path());
    expect(bytes.length).toBeGreaterThan(5000);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  }
  const persisted = p.waitForResponse(
    (r) => r.request().method() === 'PATCH' && r.url().includes('resume-preferences'),
    { timeout: 10000 },
  );
  await click('Save Preferences');
  expect((await persisted).ok()).toBeTruthy();
  await p.reload();
  await p.locator('aside nav').getByText('My Résumé').click();
  await expect(choices.last()).toHaveAttribute('aria-checked', 'true');
  await p.locator('aside nav').getByText('Help & Settings').click();
  await expect(toggle).not.toBeChecked();
  await click('Switch Demo Role');
  await p.getByRole('menuitemradio', { name: 'Industry Employer' }).click();
  await click('Skip Tour');
  await click('Manage recruitment');
  await click('New advertisement');
  await p.getByLabel('Job title').fill('Disposable draft');
  await click('Save draft');
  await expect(p.getByText('Disposable draft')).toBeVisible();
  await click('Reset Demo Data');
  await expect(p.getByText('Demo data has been reset to its initial fictional records.')).toBeVisible();
  await click('Manage recruitment');
  await expect(p.getByText('Disposable draft')).toHaveCount(0);
  await click('Exit Demo');
  await expect(p.locator('.role-portal')).toHaveCount(0);
  expect(errors).toEqual([]);
});

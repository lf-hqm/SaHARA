import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const role = async (p: Page, role: string) => {
  if (p.url() !== 'about:blank') await p.waitForLoadState('networkidle');
  const res = await p.request.post('/api/auth/demo', {
    data: { role },
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  expect(res.status()).toBe(200);
  await p.goto('/');
  await expect(p.locator('.hire-summary')).toBeVisible();
  const skip = p.getByRole('button', { name: 'Skip Tour', exact: true });
  if (
    (await skip.isVisible({ timeout: 1500 })) ||
    (await skip.waitFor({ timeout: 1250 }).then(
      () => true,
      () => false,
    ))
  )
    await skip.click();
  await expect(p.locator('aside nav button[aria-current]')).toHaveCount(1);
};
function monitor(p: Page) {
  const issues: string[] = [];
  p.on('pageerror', (e) => issues.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text());
  });
  p.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.url() + ' ' + r.status());
  });
  p.on('requestfailed', (r) => issues.push(r.url() + ' ' + r.failure()?.errorText));
  return issues;
}
async function narrow(p: Page) {
  await p.setViewportSize({ width: 360, height: 800 });
  const out = await p.evaluate(() =>
    [...document.querySelectorAll('main,header,nav.fixed,body')]
      .filter((el) => el.scrollWidth > el.clientWidth + 2)
      .map((el) => [el.nodeName, el.scrollWidth, el.clientWidth]),
  );
  expect(out).toEqual([]);
  await p.setViewportSize({ width: 1440, height: 940 });
}
test('advertise, request, refer, apply, review, interview and place', async ({ page: p }) => {
  const problems = monitor(p);
  p.on('dialog', (dialog) => dialog.accept());
  const btn = (name: string) => p.getByRole('button', { name, exact: true });
  const click = (name: string) => btn(name).click();
  const text = (name: string) => p.getByText(name, { exact: true });
  const fill = (name: string, v: string) => p.getByLabel(name).first().fill(v);
  const list = (name: string) => p.locator('.hire-list').filter({ hasText: name }).first();
  const title = 'Field support technician';
  await role(p, 'employer');
  await click('Manage recruitment');
  await click('New advertisement');
  await fill('Job title', title);
  await p.getByLabel('Opportunity type').selectOption('Internship');
  await fill('Workplace location', 'Tawau');
  await fill('Application deadline', '2099-10-01');
  await fill('Job description', 'Install and test photovoltaic systems.');
  await fill('Daily responsibilities', 'Inspect modules and verify readings.');
  await fill('Specific requirements', 'Read technical manuals.');
  await fill('Qualification', 'Diploma');
  await fill('Skills and competencies', 'Electrical testing');
  await click('Add question');
  await fill('Question text', 'Available to work in Tawau?');
  await p.getByText('Required', { exact: true }).click();
  await narrow(p);
  await click('Save draft');
  await list(title).click();
  await click('Publish');
  await expect(list(title)).toContainText('Published');
  await click('Hiring Requests');
  await expect(p.locator('#req-lang')).toHaveCount(0);
  await p.locator('#req-title').fill('Plant technician');
  await p.locator('#req-intake').fill('2099-11-05');
  await fill('Workplace location', 'Tawau');
  await click('Submit');
  await expect(p.locator('h3').filter({ hasText: 'Plant technician' })).toBeVisible();
  await role(p, 'cedec_admin');
  await p.getByText(/Vacancy announcements/).click();
  const poster = p.waitForEvent('download');
  await click('Download poster');
  expect((await poster).suggestedFilename()).toMatch(/\.png$/);
  await p.locator('aside nav').getByText('Employer Requests').click();
  const task = p.locator('article').filter({ hasText: 'Plant technician' });
  await task.locator('summary').click();
  await expect(task).toContainText('Tawau');
  await task.locator('select').selectOption('Matching In Progress');
  await expect(task.locator('select')).toHaveValue('Matching In Progress');
  await task.locator('button').last().click();
  await p.locator('.hire-checklist input').nth(0).check();
  await p.locator('.hire-checklist input').nth(1).check();
  await click('Review and refer (2)');
  await expect(p.getByText(/2 sent · 0 skipped · 0 failed/)).toBeVisible();
  await role(p, 'graduate');
  await click('Browse opportunities');
  await list(title).click();
  await click('Save opportunity');
  await expect(btn('Remove bookmark')).toBeVisible();
  await p.getByLabel('Yes', { exact: true }).check();
  await click('Review résumé');
  await expect(p.locator('[data-resume-sheet]')).toContainText('Aisyah');
  await narrow(p);
  await p.getByLabel('I authorise sharing').check();
  await click('Submit application');
  await expect(p.getByText(/Application submitted\./)).toBeVisible();
  await role(p, 'employer');
  await click('Manage recruitment');
  await click('Applicants');
  await fill('Answer contains', 'No');
  await expect(list('Aisyah')).toHaveCount(0);
  await fill('Answer contains', 'Yes');
  await list('Aisyah').click();
  await click('View résumé');
  await expect(p.locator('[data-resume-sheet]')).toContainText('Aisyah');
  const download = p.waitForEvent('download');
  await click('Download résumé');
  const file = await download;
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe('%PDF-');
  await click('Hide résumé');
  const status = p.getByLabel('Recruitment status');
  async function change(state: string) {
    await status.selectOption(state);
    if (state === 'Interview scheduled') {
      await fill('Date and time', '2099-12-01T10:00');
      await fill('Meeting link', 'https://example.org/meeting');
      await fill('Instructions for candidate', 'Bring your portfolio.');
    }
    await click('Save review');
    await expect(p.locator('.hire-history li').last()).toContainText(state);
  }
  await change('Shortlisted');
  await change('Interview scheduled');
  await role(p, 'graduate');
  await click('Browse opportunities');
  await p.locator('.hire-tabs button').nth(1).click();
  await list(title).click();
  await expect(text('Bring your portfolio.')).toBeVisible();
  await click('Mark as read');
  await expect(btn('Mark as read')).toHaveCount(0);
  await role(p, 'employer');
  await click('Manage recruitment');
  await click('Applicants');
  await list('Aisyah').click();
  await change('Offered');
  await change('Placed');
  await expect(btn('View résumé')).toHaveCount(0);
  await role(p, 'cedec_admin');
  await expect(
    p.locator('.hire-metrics div').filter({ hasText: 'Placements' }).locator('dd'),
  ).toHaveText('1');
  await expect(p.locator('.hire-summary')).toContainText('Internship and training placements 1');
  await p.getByText('Current recruitment stages').click();
  await expect(p.locator('meter[aria-label="Placed"]')).toHaveAttribute('value','1');
  expect(problems).toEqual([]);
});

test('independent referral sharing and revocation', async ({ page: p }) => {
  const problems = monitor(p);
  p.on('dialog', (d) => d.accept());
  await role(p, 'graduate');
  await p.locator('aside nav').getByText('My Referrals').click();
  await p.locator('article summary').first().click();
  await p.getByText('Review résumé', { exact: true }).click();
  await p.getByLabel('I authorise sharing').check();
  await p.getByText('Share résumé', { exact: true }).click();
  await expect(p.getByText('Revoke résumé access')).toBeVisible();
  await role(p, 'employer');
  await p.locator('aside nav').getByText('Candidate Referrals').click();
  const card = p.locator('article').filter({ hasText: 'Aisyah' });
  await card.locator('summary').click();
  await card.getByText('View résumé').click();
  await expect(p.locator('[data-resume-sheet]')).toContainText('Aisyah');
  await card.locator('select[id^=emp-status]').selectOption('Interview Scheduled');
  await expect(card.locator('select[id^=emp-status]')).toHaveValue('Interview Scheduled');
  await card.locator('summary').click();
  await card.getByLabel('Date and time').fill('2099-12-01T12:00');
  await card.getByLabel('Meeting link').fill('https://example.org/other');
  await card.getByLabel('Private employer notes').fill('Confidential note');
  await card.getByText('Save review').click();
  await expect(card.getByText('https://example.org/other')).toBeVisible();
  await role(p, 'graduate');
  await p.locator('aside nav').getByText('My Referrals').click();
  await p.locator('article summary').first().click();
  await expect(p.getByText('Confidential note')).toHaveCount(0);
  await expect(p.getByText('https://example.org/other')).toBeVisible();
  await p.getByText('Revoke résumé access').click();
  await expect(p.getByText('Review résumé')).toBeVisible();
  await role(p, 'employer');
  await p.locator('aside nav').getByText('Candidate Referrals').click();
  await card.locator('summary').click();
  await expect(card.getByText('No shared résumé.')).toBeVisible();
  expect(problems).toEqual([]);
});

import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:4000';

test.describe('Krikbuzz Live broadcast match centre', () => {
  test('home opens directly on live match, links credits and practice ground', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/`);

    await expect(page.getByRole('button', { name: /watch live/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /open practice ground/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /credits/i })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });

  test('fan signup, watch live match, predict, chat, and ask on mobile viewport', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const email = `e2e-${Date.now()}@example.com`;

    await page.goto(`${BASE_URL}/signup`);
    await page.getByLabel('Display Name').fill('E2E Fan');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('Password123!');

    // Password visibility toggle works
    await page.getByRole('button', { name: /show password/i }).click();
    await expect(page.getByLabel('Password')).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: /hide password/i }).click();

    await page.getByRole('button', { name: /create fan account/i }).click();
    await page.waitForURL('**/match/demo');
    await expect(page.getByText(/Live/i).first()).toBeVisible();

    // Switch to Predict tab, verify countdown label, and submit a prediction
    await page.getByRole('button', { name: 'Predict' }).click();
    await expect(page.getByText(/Locks (in \d+ ball|on next)/i)).toBeVisible();
    await page.getByRole('button', { name: /6–10 runs/i }).click();
    await expect(page.getByText(/Locked in /i)).toBeVisible();

    // Switch to Chat tab and send a message
    await page.getByRole('button', { name: 'Chat' }).click();
    await page.getByLabel('Chat message').fill('Great start from Bengaluru!');
    await page.getByRole('button', { name: 'Send chat message' }).click();
    await expect(page.getByText('Great start from Bengaluru!')).toBeVisible();

    // Switch to Ask tab and ask a grounded question (with verified data table)
    await page.getByRole('button', { name: 'Ask' }).click();
    await page.getByRole('button', { name: 'Who is the top scorer?' }).click();
    await expect(page.getByText(/Verified • top_scorer/i)).toBeVisible();
    await expect(page.locator('table').first()).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });
});

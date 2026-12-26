import { expect, type Page } from '@playwright/test';

export async function pickTenant(page: Page, name: 'Brightside Dental' | 'Luma Hair Studio') {
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await expect(page.getByTestId('active-tenant')).toHaveText(name);
}

/** Sends a message and returns the locator of the agent reply it produced. */
export async function send(page: Page, text: string) {
  const before = await page.getByTestId('agent-reply').count();
  await page.getByLabel('Message the agent').fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
  const reply = page.getByTestId('agent-reply').nth(before);
  await expect(reply).toBeVisible();
  await expect(reply.getByTestId('reply-text')).not.toBeEmpty();
  return reply;
}

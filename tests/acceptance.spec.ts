import { test, expect } from '@playwright/test';
import { pickTenant, send } from './helpers';

test('AC1 (FR1): switching tenants changes services, staff and FAQ the agent answers from, on the same chat', async ({ page }) => {
  await page.goto('/');
  await pickTenant(page, 'Luma Hair Studio');
  const kb = page.getByTestId('tenant-knowledge');
  await expect(kb).toContainText('Balayage');
  await expect(kb).toContainText('Maya Chen');

  // The salon has no whitening entry: the agent must not invent one.
  const salonReply = await send(page, 'do you offer teeth whitening and how much?');
  await expect(salonReply.getByTestId('intent-badge')).toHaveText('support-question');
  await expect(salonReply.getByTestId('citation')).toHaveCount(0);
  await expect(salonReply.getByTestId('reply-text')).toContainText("isn't in Luma Hair Studio's knowledge base");

  // Same chat, switch tenant — the earlier message is still on screen.
  await pickTenant(page, 'Brightside Dental');
  await expect(kb).toContainText('Teeth whitening');
  await expect(kb).toContainText('Dr. Lee');
  await expect(kb).not.toContainText('Balayage');
  await expect(page.getByTestId('agent-reply')).toHaveCount(1);

  const dentalReply = await send(page, 'do you offer teeth whitening and how much?');
  await expect(dentalReply.getByTestId('citation')).toContainText('Do you offer teeth whitening?');
  await expect(dentalReply.getByTestId('reply-text')).toContainText('$350');
  await expect(dentalReply.getByTestId('reply-tenant')).toHaveText('Brightside Dental');
});

test('AC2 (FR3, FR4): booking message shows a booking badge and a validated confirmation', async ({ page }) => {
  await page.goto('/');
  await pickTenant(page, 'Brightside Dental');
  const reply = await send(page, 'book a cleaning with Dr. Lee Friday 2pm');
  await expect(reply.getByTestId('intent-badge')).toHaveText('booking');
  const tool = reply.getByTestId('tool-result');
  await expect(tool).toContainText('Booking confirmed');
  await expect(tool).toContainText('Cleaning');
  await expect(tool).toContainText('Dr. Lee');
  await expect(tool).toContainText('Friday 14:00');
});

test('AC2 edge (FR4): a slot not in the tenant seed is refused with a clear reason', async ({ page }) => {
  await page.goto('/');
  await pickTenant(page, 'Brightside Dental');
  const reply = await send(page, 'book a cleaning with Dr. Lee Sunday 9am');
  await expect(reply.getByTestId('intent-badge')).toHaveText('booking');
  const tool = reply.getByTestId('tool-result');
  await expect(tool).toContainText('Booking refused');
  await expect(tool).toContainText('Dr. Lee has no opening on Sunday 09:00');
  await expect(tool).toContainText('Friday 14:00'); // suggests real alternatives
  await expect(page.getByTestId('my-bookings')).toContainText('No bookings yet');

  // Staff who does not perform the service is also refused.
  const wrongStaff = await send(page, 'book teeth whitening with Dr. Lee Friday 2pm');
  await expect(wrongStaff.getByTestId('tool-result')).toContainText("Dr. Lee doesn't perform Teeth whitening");
});

test('AC3 (FR5): a pricing/FAQ question is answered with a citation to the matching FAQ entry', async ({ page }) => {
  await page.goto('/');
  await pickTenant(page, 'Luma Hair Studio');
  const reply = await send(page, "What's your cancellation policy?");
  await expect(reply.getByTestId('intent-badge')).toHaveText('support-question');
  await expect(reply.getByTestId('citation')).toContainText('What is your cancellation policy?');
  await expect(reply.getByTestId('citation')).toContainText('Luma Hair Studio FAQ');
  await expect(reply.getByTestId('reply-text')).toContainText('24 hours');
});

test('AC4 (FR6): a confirmed booking survives a full page refresh and is scoped to its tenant', async ({ page }) => {
  await page.goto('/');
  await pickTenant(page, 'Brightside Dental');
  await send(page, 'book a cleaning with Dr. Lee Friday 2pm');
  const panel = page.getByTestId('my-bookings');
  await expect(panel).toContainText('Cleaning · Dr. Lee · Friday 14:00');

  await page.reload();
  await pickTenant(page, 'Brightside Dental');
  await expect(panel).toContainText('Cleaning · Dr. Lee · Friday 14:00');

  // Scoped to the current tenant.
  await pickTenant(page, 'Luma Hair Studio');
  await expect(panel).not.toContainText('Dr. Lee');
  await expect(panel).toContainText('No bookings yet');

  // The same slot cannot be double-booked by this visitor.
  await pickTenant(page, 'Brightside Dental');
  const again = await send(page, 'book a cleaning with Dr. Lee Friday 2pm');
  await expect(again.getByTestId('tool-result')).toContainText('already booked');
});

test('AC4 extra (FR3, FR6): rescheduling moves an existing booking to a new valid slot', async ({ page }) => {
  await page.goto('/');
  await pickTenant(page, 'Luma Hair Studio');
  await send(page, 'Book a haircut with Maya on Thursday at 10am');
  const reply = await send(page, 'Can I reschedule my haircut to Saturday 11am?');
  await expect(reply.getByTestId('intent-badge')).toHaveText('reschedule');
  await expect(reply.getByTestId('tool-result')).toContainText('Rescheduled');
  const panel = page.getByTestId('my-bookings');
  await expect(panel).toContainText('Haircut & style · Maya Chen · Saturday 11:00');
  await expect(panel).not.toContainText('Thursday 10:00');
  await page.reload();
  await pickTenant(page, 'Luma Hair Studio');
  await expect(panel).toContainText('Saturday 11:00');
});

test('AC5 (FR7): with no API key the agent still classifies intents and replies from seed data', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByTestId('llm-mode')).toContainText('No key');
  await pickTenant(page, 'Brightside Dental');

  const r1 = await send(page, 'hi there');
  await expect(r1.getByTestId('intent-badge')).toHaveText('other');
  const r2 = await send(page, 'Do you accept insurance?');
  await expect(r2.getByTestId('intent-badge')).toHaveText('support-question');
  await expect(r2.getByTestId('citation')).toBeVisible();
  await expect(r2.getByTestId('byok-hint')).toHaveText(
    'Choose a provider and paste your API key in Settings to enable live AI.',
  );
  await expect(page.getByText(/error/i)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('BYOK: settings saves one JSON blob and the chat uses the visitor model (mock provider)', async ({ page }) => {
  await page.goto('/settings');
  await page.getByLabel('Provider').selectOption('OpenAI');
  await expect(page.getByLabel('OpenAI API key')).toBeVisible();
  await expect(page.getByLabel('Model')).toHaveValue('gpt-4o-mini');
  await page.getByLabel('Provider').selectOption('Google');
  await expect(page.getByLabel('Model')).toHaveValue('gemini-2.0-flash');
  await page.getByLabel('Google API key').fill('AIza-test');
  await page.getByRole('button', { name: 'Save' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('byok') || 'null'));
  expect(saved).toEqual({ provider: 'google', apiKey: 'AIza-test', model: 'gemini-2.0-flash' });
  await page.getByRole('button', { name: 'Clear' }).click();
  expect(await page.evaluate(() => localStorage.getItem('byok'))).toBeNull();

  // Happy path with the deterministic mock model.
  await page.evaluate(() =>
    localStorage.setItem('byok', JSON.stringify({ provider: 'mock', apiKey: 'test', model: 'mock' })),
  );
  await page.goto('/');
  await expect(page.getByTestId('llm-mode')).toContainText('mock');
  await pickTenant(page, 'Brightside Dental');
  const reply = await send(page, 'do you offer teeth whitening and how much?');
  await expect(reply.getByTestId('reply-text')).toContainText('[mock model]');
  await expect(reply.getByTestId('reply-text')).toContainText('$350');
  await expect(reply.getByTestId('reply-source')).toContainText('your mock key');
  await expect(reply.getByTestId('byok-hint')).toHaveCount(0);
});

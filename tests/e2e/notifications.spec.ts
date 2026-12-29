import { expect, test } from '@playwright/test';
import { healthy, join } from './compte';
test('la page des notifications s’ouvre et propose de les activer', async ({ page }) => {
	await join(page, '06 844 00 01', 'Merveille Okemba', 'Brazzaville', '/notifications');
	await expect(page).toHaveURL(/\/notifications$/);
	await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
	await expect(page.locator('main')).toContainText(/téléphone|appareil/);
	await healthy(page);
	await page.screenshot({ path: 'test-results/ecrans/notifications.png', fullPage: true });
});

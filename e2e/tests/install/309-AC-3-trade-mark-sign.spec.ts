// AC-3 (scenario, @surface-app, project iphone): priitkustala/ai-news#309 (RLG-2), the Added scope of 2026-12-22.
// Given any screen of the app that writes the name Radarnik as text, when the reader looks at it, then the name is
// followed directly by the sign ™. The places are those of the settlement of this item: the app bar heading when
// the logo cannot load (test a) and the note shown when notifications are refused (test b). The install hint also
// carries the sign, but it is drawn for nobody today (71-AC-1 and 71-AC-2), so no screen shows it.
import { test as visitorTest, expect } from '@playwright/test';
import { test as readerTest } from '../../support/session';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { emulateHomeScreen, emulateNotifications, expectEmulatedNotifications } from '../../support/platform';

visitorTest.describe('a visitor whose logo cannot load', () => {
  // Service workers are blocked, so the request for the logo reaches the route and no stored copy answers it.
  visitorTest.use({ serviceWorkers: 'block' });

  visitorTest(
    '309-AC-3-a: the app bar heading writes Radarnik™ when the logo cannot load',
    { tag: ['@journey-install', '@surface-app', '@story-309'] },
    async ({ page }) => {
      // Given: a visitor whose request for the logo fails
      let logoRequests = 0;
      await page.route('**/radarnik/logo.png', (route) => {
        logoRequests += 1;
        return route.abort();
      });

      // When: the visitor opens /
      await page.goto('/');

      // Then: the logo was requested and failed, and the heading writes the name with the sign
      await expect.poll(() => logoRequests, { message: 'prerequisite: the logo request' }).toBeGreaterThanOrEqual(1);
      await expect(page.getByTestId('app-name'), 'first unmet step (309): Radarnik™ in the heading').toHaveText('Radarnik™');
    },
  );
});

readerTest(
  '309-AC-3-b: the note of refused notifications writes Radarnik™',
  { tag: ['@journey-install', '@surface-app', '@story-309'] },
  async ({ page }) => {
    // Given: the owner signed in, in the Home Screen web app, with notification permission refused
    const run = runMarker();
    seed('AC-14b', run);
    await emulateNotifications(page, 'refused', run);
    await emulateHomeScreen(page);

    // When: the owner opens the app
    await page.goto('/');
    await expectEmulatedNotifications(page, 'refused');

    // Then: the note tells the reader to allow notifications for Radarnik™
    const refused = page.getByTestId('notifications-refused');
    await expect(refused, 'prerequisite: the note of refused notifications').toBeVisible();
    await expect(refused, 'first unmet step (309): Radarnik™ in the note').toContainText('Radarnik™');
  },
);

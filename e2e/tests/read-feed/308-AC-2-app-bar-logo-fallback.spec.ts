// AC-2 (scenario, @surface-app, project iphone): priitkustala/ai-news#308 (RLG-1), criterion 2 (C2).
// Given a reader on the iPhone web app on the Feed tab, when the logo image cannot load, then the app bar
// heading shows the word Radarnik in 22 px bold, as today. The request for /radarnik/logo.png is aborted
// by a route and counted; service workers are blocked, so the request reaches the route and no stored
// copy answers it.
import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

test(
  '308-AC-2: the app bar shows the word Radarnik in 22 px bold when the logo cannot load',
  { tag: ['@journey-read-feed', '@surface-app', '@story-308'] },
  async ({ page }) => {
    // Given: a visitor whose request for the logo fails
    let logoRequests = 0;
    await page.route('**/radarnik/logo.png', (route) => {
      logoRequests += 1;
      return route.abort();
    });

    // When: the visitor opens / (Feed)
    await page.goto('/');
    await expect(page.getByTestId('feed-list'), 'prerequisite: the feed').toBeVisible();

    // Then: the logo was requested and failed, and the heading shows the word Radarnik in 22 px bold
    await expect.poll(() => logoRequests, { message: 'first unmet step (308): the logo request' }).toBeGreaterThanOrEqual(1);
    const heading = page.getByTestId('app-name');
    await expect(heading, 'the word Radarnik in the heading').toHaveText('Radarnik™');
    await expect(heading, 'the heading font size').toHaveCSS('font-size', '22px');
    await expect(heading, 'the heading font weight').toHaveCSS('font-weight', '700');
  },
);

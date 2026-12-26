// 214-AC-6 (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-6.
// Given the edition read once (seed radarnik-edition), then the browser offline (Playwright's offline emulation),
// when the reader taps Daily Debrief again, then the offline banner shows above the kept edition and no error state shows.
import { test, expect, type Locator } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

// The 6 stories of the run in edition order.
async function expectStories(panel: Locator, run: string, step: string): Promise<void> {
  const stories = panel.getByTestId('briefing-story');
  await expect(stories, `${step}: the 6 stories`).toHaveCount(6);
  const titles = await stories.getByTestId('briefing-story-title').allTextContents();
  expect(titles.length, `${step}: the story titles`).toBe(6);
  titles.forEach((title, index) => {
    expect(title.trim(), `${step}: story ${index + 1} in edition order`).toMatch(new RegExp(`^${run} yesterday story ${index + 1}\\b`));
  });
}

test(
  '214-AC-6: offline the banner shows above the kept edition and no error state',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page, context }) => {
    // Given: the edition read once
    const run = runMarker();
    seed('radarnik-edition', run);
    await useEditionSettings(page);
    await page.goto('/');
    const briefing = page.getByTestId('nav-briefing');
    await expect(briefing, 'first unmet step (214): the Daily Debrief tab').toBeVisible();
    await briefing.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'first unmet step (214): the Briefing panel').toBeVisible();
    await expectStories(panel, run, 'first unmet step (214): the edition read once');

    // Given: then the browser offline
    await context.setOffline(true);

    // When: the reader taps Feed, then Daily Debrief again
    await page.getByTestId('nav-feed').tap();
    await briefing.tap();

    // Then: the offline banner above the kept edition, and no error state
    const banner = panel.getByTestId('offline-banner');
    await expect(banner, 'first unmet step (214): the offline banner').toBeVisible();
    await expectStories(panel, run, 'first unmet step (214): the kept edition');
    await expect(panel.getByTestId('error-state'), 'first unmet step (214): no error state').toHaveCount(0);
    const bannerBox = await banner.boundingBox();
    const firstBox = await panel.getByTestId('briefing-story').first().boundingBox();
    expect(bannerBox, 'first unmet step (214): the banner has a box').not.toBeNull();
    expect(firstBox, 'first unmet step (214): the first kept story has a box').not.toBeNull();
    expect(bannerBox!.y + bannerBox!.height, 'first unmet step (214): the banner above the kept edition').toBeLessThanOrEqual(firstBox!.y);
  },
);

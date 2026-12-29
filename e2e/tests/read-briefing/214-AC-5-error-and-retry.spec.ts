// 214-AC-5 (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-5.
// Given the edition read once (seed radarnik-edition), then the data interface refusing connections, when the
// reader taps Daily Debrief again, then the error text and Retry show above the kept stories; with the data interface
// back, Retry reads the edition again: its 6 stories from a fresh read and no error state.
import { test, expect, type Locator, type Route } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { dataUrl } from '../../support/data';
import { useEditionSettings } from '../../support/edition-settings';

// The refusing route must see the data requests: with the client's service worker in control,
// WebKit's requests bypass page.route (S-09 finding B2, as 4-AC-18-a).
test.use({ serviceWorkers: 'block' });

// The error sentence of the approved copy: the error banner of v1 artboard 05 (05-feed-error.html).
const ERROR_SENTENCE = "Can't reach the news service. Showing saved items.";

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
  '214-AC-5: with the data interface failing the error and Retry show above the kept stories, and Retry reads again',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page }) => {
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

    // Given: then the data interface refusing connections; the route counts what it refuses
    let refused = 0;
    const refuse = (route: Route) => {
      refused += 1;
      return route.abort('connectionrefused');
    };
    await page.route(`${dataUrl()}/**`, refuse);

    // When: the reader taps Feed, then Daily Debrief again
    await page.getByTestId('nav-feed').tap();
    await briefing.tap();

    // Then: the error text and Retry above the kept stories; the route refused the read
    const error = panel.getByTestId('error-state');
    await expect(error, 'first unmet step (214): the error state').toBeVisible();
    await expect.poll(() => refused, { message: 'first unmet step (214): the read reached the refusing route' }).toBeGreaterThan(0);
    const retry = panel.getByTestId('retry');
    await expect(retry, 'first unmet step (214): Retry').toBeVisible();
    // The error sentence of the approved copy (v1 artboard 05, the error banner) and the visible label of Retry
    // (evaluation finding F-214-02 of round 1)
    await expect(error, 'first unmet step (214): the error sentence in the error state').toContainText(ERROR_SENTENCE);
    await expect(retry, 'first unmet step (214): the Retry label').toHaveText('Retry');
    await expectStories(panel, run, 'first unmet step (214): the kept stories');
    const errorBox = await error.boundingBox();
    const firstBox = await panel.getByTestId('briefing-story').first().boundingBox();
    expect(errorBox, 'first unmet step (214): the error state has a box').not.toBeNull();
    expect(firstBox, 'first unmet step (214): the first kept story has a box').not.toBeNull();
    expect(errorBox!.y + errorBox!.height, 'first unmet step (214): the error state above the kept stories').toBeLessThanOrEqual(firstBox!.y);

    // When: the data interface is back and the reader taps Retry
    await page.unroute(`${dataUrl()}/**`, refuse);
    const fresh = page.waitForResponse((response) => response.url().includes('/edition_published') && response.status() === 200);
    await retry.tap();

    // Then: a fresh read answered, its 6 stories and no error state
    await fresh;
    await expect(panel.getByTestId('error-state'), 'first unmet step (214): no error state after Retry').toHaveCount(0);
    await expectStories(panel, run, 'first unmet step (214): the stories of the fresh read');
  },
);

// AC-1 and AC-2 (scenario, @surface-app, project iphone): task priitkustala/ai-news-frontend#62, rows AC-1 and AC-2.
// Source: the item body of priitkustala/ai-news-frontend#62; the Given/When/Then is its rows AC-1 and AC-2.
// Given the paired backend seeded with the set second-page-source and an ingest run completed, when the owner
// opens the feed at iPhone size, then each item of fixture-page-two shows the day only and an item of a feed
// source shows date and time.
import { test, expect } from '../../support/session';
import { runDateToday, runMarker, shownTime } from '../../support/env';
import { ingest, seed } from '../../support/job';
import { expectedItems, itemWithTitle } from '../../support/feed';

test(
  'AC-1: each item of the second page source shows its publication day only',
  { tag: ['@journey-read-feed', '@surface-app', '@task-62'] },
  async ({ page }) => {
    // Given: the set second-page-source; the manifest names the second page source and its three items
    const run = runMarker();
    const manifest = seed('second-page-source', run);
    expect(manifest.page_source_id, 'prerequisite: the manifest names the second page source').toBe('fixture-page-two');
    const titles = expectedItems(manifest, 'page_titles').map(String);
    expect(titles.length, 'prerequisite: the manifest names the three page source items').toBe(3);

    // When: a run completes and the owner opens the feed at iPhone size
    const result = ingest(runDateToday());
    expect(result.report?.status, 'prerequisite (the run report): the run completes').toMatch(/^(completed|partial)$/);
    await page.goto('/');

    // Then: each item of fixture-page-two shows its day only (17 Oct 2026: the date part of
    // support/env.ts shownTime). The instant is the published_at the app received; the seed manifest
    // names none for page items, the page gives the day at ingest
    for (const title of titles) {
      const item = await itemWithTitle(page, title, 'first unmet step (62): the page source item');
      const time = item.getByTestId('feed-item-time');
      const instant = await time.getAttribute('datetime');
      expect(instant, 'the item carries its publication instant').toBeTruthy();
      await expect(time, 'the page source item shows its day only').toHaveText(shownTime(String(instant)).split(',')[0]);
    }
  },
);

test(
  'AC-2: an item of a feed source of the same run shows date and time',
  { tag: ['@journey-read-feed', '@surface-app', '@task-62'] },
  async ({ page }) => {
    // Given: the same set and run as AC-1; the manifest names the items of its feed sources
    const run = runMarker();
    const manifest = seed('second-page-source', run);
    expect(manifest.page_source_id, 'prerequisite: the manifest names the second page source').toBe('fixture-page-two');
    const titles = expectedItems(manifest, 'page_titles').map(String);
    expect(titles.length, 'prerequisite: the manifest names the three page source items').toBe(3);

    // When: a run completes and the owner opens the feed at iPhone size
    const result = ingest(runDateToday());
    expect(result.report?.status, 'prerequisite (the run report): the run completes').toMatch(/^(completed|partial)$/);
    await page.goto('/');

    // Then: each item of a feed source shows its published_at as date and time. The screen is the oracle:
    // the manifest of second-page-source names the page source and its titles only, no feed items
    await itemWithTitle(page, titles[0], 'first unmet step (62): the feed is shown');
    let count = 0;
    for (const item of await page.getByTestId('feed-item').all()) {
      const source = (await item.getByTestId('feed-item-source').allTextContents())[0]?.trim();
      if (source === 'Fixture Page Two' || source === 'Anthropic News') continue;
      const time = item.getByTestId('feed-item-time');
      const instant = await time.getAttribute('datetime');
      if (!instant) continue;
      await expect(time, 'a feed source item shows date and time').toHaveText(shownTime(String(instant)));
      count += 1;
    }
    expect(count, 'prerequisite: the feed shows an item of a feed source').toBeGreaterThan(0);
  },
);

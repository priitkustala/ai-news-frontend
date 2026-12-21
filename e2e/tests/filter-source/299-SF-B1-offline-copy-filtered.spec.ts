// 299-SF-B1 (scenario, @surface-app, project iphone): priitkustala/ai-news#299 (SFB-1), criterion SF-B1 (spec.md,
// Behaviour: the kept copy the feed shows when it is offline is filtered the same way).
// Given a signed-out reader on the iPhone web app who has switched MIT News AI topic off and whose phone holds the
// kept copy of a feed with stories of MIT News AI topic, when they open the Feed tab offline, then the Offline
// banner shows over the kept copy, no story of MIT News AI topic is in it, and the Sources button reads Sources
// 1 off. The browser context goes offline after the first load.
import { test, expect } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { reopen } from '../../support/feed';
import {
  MIT_NEWS, expectShownTitles, manifestStories, settledTitles, shownSources, sourcesButton, switchOff, titlesOf,
} from '../../support/source-filter';

test(
  '299-SF-B1: offline, the kept copy leaves MIT News AI topic out and the Sources button reads Sources 1 off',
  { tag: ['@journey-filter-source', '@surface-app', '@story-299'] },
  async ({ page, context }) => {
    // Given: a signed-out reader whose phone keeps the copy of a feed with stories of MIT News AI topic,
    // and who has switched MIT News AI topic off
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');
    const mitNews = titlesOf(stories, MIT_NEWS);
    await page.goto('/');
    const before = await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    const expected = before.filter((title) => !mitNews.includes(title));
    expect(expected.length, 'stories of other sources are in the feed').toBeGreaterThan(0);
    await switchOff(page, MIT_NEWS, 'Given');
    // the service worker controls the page before the network goes (owner decision 2026-11-07)
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');

    // When: they open the Feed tab offline
    await context.setOffline(true);
    await reopen(page, 'prerequisite (4): the app reopens offline from its cache');

    // Then: the Offline banner over the kept copy, no story of MIT News AI topic, Sources 1 off
    await expect(page.getByTestId('offline-banner'), 'Then: the Offline banner').toBeVisible();
    await expectShownTitles(page, expected, `Then: the kept copy without ${MIT_NEWS}`);
    const sources = await shownSources(page);
    expect(sources.length, 'Then: the kept copy shows sources').toBeGreaterThan(0);
    expect(sources, `Then: no story of ${MIT_NEWS}`).not.toContain(MIT_NEWS);
    await expect(await sourcesButton(page), 'Then: the Sources button reads Sources 1 off').toHaveText('Sources 1 off');
  },
);

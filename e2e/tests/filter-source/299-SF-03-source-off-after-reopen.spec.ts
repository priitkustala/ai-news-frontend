// 299-SF-03 (scenario, @surface-app, project iphone): priitkustala/ai-news#299 (SFB-1), criterion SF-03.
// Given a signed-out reader on the iPhone web app on the Feed tab, with the All category chosen and no other
// source switched off, who switches MIT News AI topic off in the Sources list, when they look at the feed at once,
// and again after they close the app and reopen it, then both times no story of MIT News AI topic is in the
// feed, stories of MIT Technology Review AI and of every other source still show, the Sources button reads
// Sources 1 off, and the Sources list, opened again after the reopening, shows MIT News AI topic Off (W-02,
// W-11). The reopening closes the page and opens a new page in the same browser context (the storage stays).
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import {
  MIT_NEWS, MIT_REVIEW, expectOptionState, expectShownTitles, manifestStories, openSources, settledTitles, shownSources,
  sourceOption, sourcesButton, switchOff, titlesOf,
} from '../../support/source-filter';

// The feed with MIT News AI topic left out: exactly the titles expected, no story of it, the Sources button
// reading Sources 1 off.
async function expectLeftOut(page: Page, expected: string[], why: string): Promise<void> {
  await expectShownTitles(page, expected, `${why}: every story but those of ${MIT_NEWS}`);
  const sources = await shownSources(page);
  expect(sources.length, `${why}: the feed shows sources`).toBeGreaterThan(0);
  expect(sources, `${why}: no story of ${MIT_NEWS}`).not.toContain(MIT_NEWS);
  expect(sources, `${why}: stories of ${MIT_REVIEW} still show`).toContain(MIT_REVIEW);
  const button = await sourcesButton(page);
  await expect(button, `${why}: the Sources button reads Sources 1 off`).toHaveText('Sources 1 off');
  await expect(button.getByTestId('source-filter-off-count'), `${why}: the number off`).toHaveText('1 off');
}

test(
  '299-SF-03: MIT News AI topic switched off stays out of the feed at once and after the app is reopened',
  { tag: ['@journey-filter-source', '@surface-app', '@story-299'] },
  async ({ page, context }) => {
    // Given: a signed-out reader, All chosen, nothing else switched off
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');
    const mitNews = titlesOf(stories, MIT_NEWS);
    titlesOf(stories, MIT_REVIEW);
    await page.goto('/');
    const before = await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    const expected = before.filter((title) => !mitNews.includes(title));
    expect(expected.length, 'stories of other sources are in the feed').toBeGreaterThan(0);

    // When: they switch MIT News AI topic off and look at the feed at once
    await switchOff(page, MIT_NEWS, 'When');

    // Then: at once
    await expectLeftOut(page, expected, 'Then, at once');

    // When: they close the app and reopen it (a new page in the same browser context)
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto('/');

    // Then: after the reopening, and the Sources list shows MIT News AI topic Off
    await expectLeftOut(reopened, expected, 'Then, after the reopening');
    const list = await openSources(reopened);
    await expectOptionState(await sourceOption(list, MIT_NEWS, 'Then, after the reopening'), false, `Then, after the reopening: ${MIT_NEWS}`);
    await expectOptionState(await sourceOption(list, MIT_REVIEW, 'Then, after the reopening'), true, `Then, after the reopening: ${MIT_REVIEW}`);
  },
);

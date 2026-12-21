// 299-SF-02 (scenario, @surface-app, project iphone): priitkustala/ai-news#299 (SFB-1), criterion SF-02.
// Given a signed-out reader on the iPhone web app on the Feed tab, who has not switched any source off on this
// phone yet and has the All category chosen, whose feed holds stories of MIT News AI topic and of MIT Technology
// Review AI, when they tap Sources, then a list opens under the category buttons with one line per source that
// has stories in the feed, A to Z by the name the stories show, each switched On, and MIT News AI topic and MIT
// Technology Review AI are two separate lines (W-06, W-11).
import { test, expect } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { categoryOption } from '../../support/feed';
import {
  MIT_NEWS, MIT_REVIEW, expectOptionState, manifestStories, openSources, optionNames, settledTitles, shownSources, titlesOf,
} from '../../support/source-filter';

test(
  '299-SF-02: tapping Sources opens one line per source of the feed, A to Z, each On, the two MIT sources apart',
  { tag: ['@journey-filter-source', '@surface-app', '@story-299'] },
  async ({ page }) => {
    // Given: a signed-out reader, nothing switched off, All chosen, a feed with stories of both MIT sources
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');
    titlesOf(stories, MIT_NEWS);
    titlesOf(stories, MIT_REVIEW);
    await page.goto('/');
    await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    await expect(await categoryOption(page, 'All', 'prerequisite (2): the All category'), 'All is chosen').toHaveAttribute('aria-pressed', 'true');
    const feedSources = await shownSources(page);
    expect(feedSources, 'the feed shows both MIT sources').toEqual(expect.arrayContaining([MIT_NEWS, MIT_REVIEW]));

    // When: they tap Sources
    const list = await openSources(page);

    // Then: the list stands under the category buttons and above the stories
    const row = await page.getByTestId('category-filter').boundingBox();
    const box = await list.boundingBox();
    const first = await page.getByTestId('feed-list').getByTestId('feed-item').first().boundingBox();
    expect(row, 'Then: the row of category buttons has a box').not.toBeNull();
    expect(box, 'Then: the Sources list has a box').not.toBeNull();
    expect(first, 'Then: the first story has a box').not.toBeNull();
    expect(box!.y, 'Then: the list starts under the category buttons').toBeGreaterThanOrEqual(row!.y + row!.height - 1);
    expect(first!.y, 'Then: the stories are pushed down under the list').toBeGreaterThanOrEqual(box!.y + box!.height - 1);

    // Then: one line per source with stories in the feed, A to Z, the two MIT sources apart
    const names = await optionNames(list);
    expect(names.length, 'Then: the list has lines').toBeGreaterThan(0);
    expect([...names].sort(), 'Then: one line per source that has stories in the feed').toEqual([...feedSources].sort());
    expect(names, 'Then: A to Z by the name the stories show').toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(new Set(names).size, 'Then: each source once').toBe(names.length);
    expect(names, 'Then: MIT News AI topic and MIT Technology Review AI are two lines').toEqual(expect.arrayContaining([MIT_NEWS, MIT_REVIEW]));

    // Then: each line is switched On
    const options = list.getByTestId('source-option');
    await expect(options, 'Then: one switch per line').toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
      await expectOptionState(options.nth(index), true, `Then: ${name}`);
      const line = await options.nth(index).boundingBox();
      expect(line, `Then: the line of ${name} has a box`).not.toBeNull();
      expect(line!.height, `Then: the line of ${name} is at least 44 px high`).toBeGreaterThanOrEqual(44);
    }
  },
);

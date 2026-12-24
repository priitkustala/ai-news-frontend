// 300-SF-04 (scenario, @surface-app, project iphone): priitkustala/ai-news#300 (SFB-2), criterion SF-04.
// Given a signed-in reader on the iPhone web app on the Feed tab who has switched MIT News AI topic off, when
// they tap the Research category button, then the feed shows only the Research stories whose source is not
// MIT News AI topic, and every category count, All included, counts only the stories of the sources still on,
// so that the Research count equals the number of stories shown (W-03, W-07).
import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../../support/session';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { categoryOption } from '../../support/feed';
import { MIT_NEWS, manifestStories, settledTitles, shownSources, shownTitles, switchOff, titlesOf } from '../../support/source-filter';

// Taps chip, waits until feed-list has drawn its rows or the Empty state, and returns the chip's
// category-count and the number of feed-item shown (0 when the Empty state shows).
async function countAndShown(page: Page, chip: Locator, why: string): Promise<{ count: number; shown: number }> {
  await chip.tap();
  await expect(chip, `${why}: the chip is pressed`).toHaveAttribute('aria-pressed', 'true');
  const list = page.getByTestId('feed-list');
  await expect(list, `${why}: the list has settled`).not.toHaveAttribute('aria-busy', 'true');
  const items = list.getByTestId('feed-item');
  const shown = await items.count();
  if (shown === 0) await expect(page.getByTestId('empty-state'), `${why}: no story, so the Empty state shows`).toBeVisible();
  const text = (await chip.getByTestId('category-count').innerText()).trim();
  expect(text, `${why}: the category-count is a number`).toMatch(/^\d+$/);
  return { count: Number(text), shown };
}

test(
  '300-SF-04: with MIT News AI topic off, Research shows its other stories and every count counts the stories shown',
  { tag: ['@journey-filter-source', '@surface-app', '@story-300'] },
  async ({ page }) => {
    // Given: a signed-in reader on the Feed tab with the set source-filter, MIT News AI topic switched off
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');
    const mitNews = titlesOf(stories, MIT_NEWS);
    const research = stories.filter((story) => story.category === 'research').map((story) => story.title);
    const researchOn = research.filter((title) => !mitNews.includes(title));
    expect(research.some((title) => mitNews.includes(title)), 'the set has Research stories of MIT News AI topic').toBe(true);
    await page.goto('/');
    await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    await switchOff(page, MIT_NEWS, 'Given');

    // When: they tap the Research category button
    const chip = await categoryOption(page, 'Research', 'prerequisite (2): the Research category');
    const { count, shown } = await countAndShown(page, chip, 'When: Research');

    // Then: only the Research stories whose source is not MIT News AI topic
    const titles = await settledTitles(page, researchOn, 'Then: Research without MIT News AI topic');
    expect(titles.length, 'Then: Research shows stories').toBeGreaterThan(0);
    expect(titles.filter((title) => !research.includes(title)), 'Then: every story shown is a Research story').toEqual([]);
    const sources = await shownSources(page);
    expect(sources.length, 'Then: the stories shown name their sources').toBeGreaterThan(0);
    expect(sources, `Then: no story of ${MIT_NEWS}`).not.toContain(MIT_NEWS);

    // Then: the Research count equals the number of stories shown
    expect(count, 'Then: the Research count equals the stories shown').toBe(shown);
    expect(shown, 'Then: the stories shown under Research').toBe((await shownTitles(page)).length);

    // Then: every category count, All included, equals the stories shown under its chip
    const names = (await page.getByTestId('category-option').allTextContents()).map((name) => name.trim());
    expect(names.length, 'Then: the category buttons').toBeGreaterThan(0);
    expect(names[0], 'Then: All is a category button').toMatch(/^All\b/);
    for (const [index, name] of names.entries()) {
      const option = page.getByTestId('category-option').nth(index);
      const reading = await countAndShown(page, option, `Then: ${name}`);
      expect(reading.count, `Then: the count of ${name} equals the stories shown under it`).toBe(reading.shown);
    }
  },
);

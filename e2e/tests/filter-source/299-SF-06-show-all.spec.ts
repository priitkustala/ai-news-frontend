// 299-SF-06 (scenario, @surface-app, project iphone): priitkustala/ai-news#299 (SFB-1), criterion SF-06.
// Given a signed-out reader on the iPhone web app on the Feed tab with one or more sources switched off and a
// category chosen (All or Research), when they open the Sources list and tap Show all sources, then every line
// reads On, the Sources button reads Sources with no number, the chosen category stays chosen, and the feed
// shows every story of that category from every source (under All, every story) (W-07, W-11).
// This scenario takes Research, the case where the category and the source choice apply together.
import { test, expect } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { categoryOption } from '../../support/feed';
import {
  MIT_NEWS, MIT_REVIEW, expectOptionState, manifestStories, openSources, optionNames, settledTitles,
  sourcesButton, switchOff, titlesOf,
} from '../../support/source-filter';

test(
  '299-SF-06: Show all sources switches every source on and keeps Research chosen with all its stories',
  { tag: ['@journey-filter-source', '@surface-app', '@story-299'] },
  async ({ page }) => {
    // Given: a signed-out reader with MIT News AI topic switched off and Research chosen
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');
    const research = stories.filter((story) => story.category === 'research').map((story) => story.title);
    const mitNews = titlesOf(stories, MIT_NEWS);
    expect(research.some((title) => mitNews.includes(title)), 'the set has Research stories of MIT News AI topic').toBe(true);
    expect(titlesOf(stories, MIT_REVIEW).some((title) => research.includes(title)), 'and of MIT Technology Review AI').toBe(true);
    await page.goto('/');
    await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    await switchOff(page, MIT_NEWS, 'Given');
    const chip = await categoryOption(page, 'Research', 'prerequisite (2): the Research category');
    await chip.tap();
    await expect(chip, 'Given: Research is chosen').toHaveAttribute('aria-pressed', 'true');
    const kept = await settledTitles(page, research.filter((title) => !mitNews.includes(title)), 'Given: Research');
    expect(kept.filter((title) => mitNews.includes(title)), 'Given: Research without MIT News AI topic').toEqual([]);

    // When: they open the Sources list and tap Show all sources
    const list = await openSources(page);
    await list.getByTestId('source-filter-show-all').tap();

    // Then: every line reads On
    const names = await optionNames(list);
    expect(names.length, 'Then: the list has lines').toBeGreaterThan(0);
    expect(names, `Then: the list holds ${MIT_NEWS}`).toContain(MIT_NEWS);
    const options = list.getByTestId('source-option');
    for (const [index, name] of names.entries()) await expectOptionState(options.nth(index), true, `Then: ${name}`);

    // Then: the Sources button reads Sources with no number, Research stays chosen
    const button = await sourcesButton(page);
    await expect(button, 'Then: the Sources button reads Sources').toHaveText('Sources');
    await expect(button.getByTestId('source-filter-off-count'), 'Then: no number off').toHaveCount(0);
    await expect(chip, 'Then: Research stays chosen').toHaveAttribute('aria-pressed', 'true');

    // Then: every Research story from every source, as many as the Research category counts
    await settledTitles(page, research, 'Then: every Research story of the set');
    const count = Number((await chip.getByTestId('category-count').textContent())?.trim());
    expect(count, 'Then: the Research count').toBeGreaterThan(0);
    await expect(page.getByTestId('feed-list').getByTestId('feed-item'), 'Then: every Research story the category counts').toHaveCount(count);
  },
);

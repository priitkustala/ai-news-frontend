// 300-BTN-1 (scenario, @surface-app, project iphone): priitkustala/ai-news#300, Added scope (2026-12-22), first criterion.
// Given the Feed tab with stories, when the reader looks at the filter row, then the first button reads All
// with the number of all shown stories, the category buttons follow it, and the Sources button is the last
// control, on its own row below them.
import { test, expect } from '../../support/session';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { manifestStories, settledTitles } from '../../support/source-filter';

test(
  '300-BTN-1: All comes first with the count of all shown stories and the Sources button is last, below every category button',
  { tag: ['@journey-filter-source', '@surface-app', '@story-300'] },
  async ({ page }) => {
    // Given: a signed-in reader on the Feed tab with the stories of the set source-filter
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');
    await page.goto('/');
    await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    const list = page.getByTestId('feed-list');
    await expect(list, 'prerequisite (45): the list has settled').not.toHaveAttribute('aria-busy', 'true');

    // When: the reader looks at the filter row
    const row = page.getByTestId('category-filter');
    await expect(row, 'prerequisite (2): the row of category buttons').toBeVisible();
    const controls = row.locator('[data-testid="category-option"], [data-testid="source-filter-button"]');
    const ids = await controls.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));

    // Then: every control but the last is a category button, and the last is the Sources button
    expect(ids.length, 'Then: the filter row has the All button, a category button and the Sources button').toBeGreaterThan(2);
    expect(ids, 'Then: the category buttons, then the Sources button as the last control').toEqual([
      ...Array(ids.length - 1).fill('category-option'),
      'source-filter-button',
    ]);

    // Then: the first reads All with the number of all shown stories
    const all = controls.first();
    expect((await all.innerText()).trim(), 'Then: the first button reads All').toMatch(/^All\b/);
    const shown = await list.getByTestId('feed-item').count();
    expect(shown, 'Then: stories are shown under All').toBeGreaterThan(0);
    await expect(all.getByTestId('category-count'), 'Then: the All count is the number of shown stories').toHaveText(String(shown));

    // Then: the top of the Sources button is at or below the bottom of every category button
    const button = await row.getByTestId('source-filter-button').boundingBox();
    expect(button, 'Then: the Sources button has a box').not.toBeNull();
    const chips = row.getByTestId('category-option');
    const count = await chips.count();
    expect(count, 'Then: the category buttons').toBeGreaterThan(0);
    for (let index = 0; index < count; index += 1) {
      const chip = await chips.nth(index).boundingBox();
      expect(chip, `Then: category button ${index} has a box`).not.toBeNull();
      expect(button!.y, `Then: the Sources button is below category button ${index}`).toBeGreaterThanOrEqual(chip!.y + chip!.height);
    }
  },
);

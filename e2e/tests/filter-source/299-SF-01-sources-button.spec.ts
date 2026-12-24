// 299-SF-01 (scenario, @surface-app, project iphone): priitkustala/ai-news#299 (SFB-1), criterion SF-01.
// Given a signed-out reader on the iPhone web app on the Feed tab, with no source switched off, when the feed
// has loaded, then a Sources button stands below the category buttons, reads Sources, and is at least
// 44 by 44 CSS pixels. The placement changed from first in the row by the settlement of priitkustala/ai-news#300 (D-7).
import { test, expect } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { manifestStories, settledTitles, sourcesButton } from '../../support/source-filter';

test(
  '299-SF-01: the Sources button stands below the category buttons, reads Sources and is 44 by 44',
  { tag: ['@journey-filter-source', '@surface-app', '@story-299'] },
  async ({ page }) => {
    // Given: a signed-out reader (no stored session, no source switched off) and the set source-filter
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');

    // When: the feed has loaded
    await page.goto('/');
    await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    const row = page.getByTestId('category-filter');
    await expect(row, 'prerequisite (2): the row of category buttons').toBeVisible();

    // Then: the Sources button stands below the category buttons, reads Sources and is at least 44 by 44
    const button = await sourcesButton(page);
    const controls = row.locator('[data-testid="category-option"], [data-testid="source-filter-button"]');
    await expect(controls.last(), 'Then: the last control of the row, below the category buttons').toHaveAttribute('data-testid', 'source-filter-button');
    await expect(button, 'Then: it reads Sources').toHaveText('Sources');
    await expect(button.getByTestId('source-filter-off-count'), 'Then: no number off').toHaveCount(0);
    const size = await button.boundingBox();
    expect(size, 'Then: the Sources button has a box').not.toBeNull();
    expect(size!.width, 'Then: at least 44 CSS pixels wide').toBeGreaterThanOrEqual(44);
    expect(size!.height, 'Then: at least 44 CSS pixels high').toBeGreaterThanOrEqual(44);
  },
);

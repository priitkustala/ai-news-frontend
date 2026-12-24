// 300-SF-05 (scenario, @surface-app, project iphone): priitkustala/ai-news#300 (SFB-2), criterion SF-05.
// Given a signed-in reader on the iPhone web app on the Feed tab who has switched off MIT News AI topic and MIT
// Technology Review AI, where every Research story in the feed comes from those two sources, when they tap the
// Research category button, then the feed shows Nothing new in Research today. and the line 2 sources are
// switched off., the Research count reads 0 (W-03), and the Sources button and the All button stay above it
// (W-07, W-11).
import { test, expect } from '../../support/session';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { categoryOption } from '../../support/feed';
import { MIT_NEWS, MIT_REVIEW, manifestStories, settledTitles, sourcesButton, switchOff } from '../../support/source-filter';

test(
  '300-SF-05: with both MIT sources off, Research shows the Empty state with 2 sources are switched off. and count 0',
  { tag: ['@journey-filter-source', '@surface-app', '@story-300'] },
  async ({ page }) => {
    // Given: a signed-in reader with the set source-filter, whose Research stories come from the two MIT
    // sources only, and those two sources switched off
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');
    const research = stories.filter((story) => story.category === 'research');
    expect(research.length, 'the set has Research stories').toBeGreaterThan(0);
    expect(research.filter((story) => ![MIT_NEWS, MIT_REVIEW].includes(story.source_name)), 'every Research story is of the two MIT sources').toEqual([]);
    await page.goto('/');
    await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    await switchOff(page, MIT_NEWS, 'Given');
    await switchOff(page, MIT_REVIEW, 'Given');

    // When: they tap the Research category button
    const chip = await categoryOption(page, 'Research', 'prerequisite (2): the Research category');
    await chip.tap();
    await expect(chip, 'When: Research is chosen').toHaveAttribute('aria-pressed', 'true');

    // Then: Nothing new in Research today. and the line 2 sources are switched off.
    const empty = page.getByTestId('empty-state');
    await expect(empty, 'Then: the Empty state').toBeVisible();
    await expect(page.getByTestId('feed-list').getByTestId('feed-item'), 'Then: no story').toHaveCount(0);
    await expect(empty, 'Then: Nothing new in Research today.').toContainText('Nothing new in Research today.');
    await expect(empty.getByTestId('empty-state-sources'), 'Then: the line of the sources switched off').toHaveText('2 sources are switched off.');

    // Then: the Research count reads 0, and the Sources button and the All button stay shown
    await expect(chip.getByTestId('category-count'), 'Then: the Research count').toHaveText('0');
    await expect(await sourcesButton(page), 'Then: the Sources button').toBeVisible();
    await expect(await categoryOption(page, 'All', 'Then: the All button'), 'Then: the All button').toBeVisible();
  },
);

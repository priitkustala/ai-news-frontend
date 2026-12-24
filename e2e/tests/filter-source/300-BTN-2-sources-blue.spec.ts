// 300-BTN-2 (scenario, @surface-app, project iphone): priitkustala/ai-news#300, Added scope (2026-12-22), second criterion.
// Given the Feed tab, when the reader looks at the Sources button, then its background and text colours equal
// those of the selected category button (the v1 values), with no source switched off and with one switched off.
import type { Locator } from '@playwright/test';
import { test, expect } from '../../support/session';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { categoryOption } from '../../support/feed';
import { MIT_NEWS, manifestStories, settledTitles, sourcesButton, switchOff } from '../../support/source-filter';

// The selected chip of the v1 design (design/ai-news-app/v1): fill #1F4FD1, text white.
const BLUE = 'rgb(31, 79, 209)';
const WHITE = 'rgb(255, 255, 255)';

async function colours(locator: Locator): Promise<{ background: string; text: string }> {
  return locator.evaluate((node) => {
    const style = getComputedStyle(node);
    return { background: style.backgroundColor, text: style.color };
  });
}

// The Sources button has the background and text colour of the pressed chip, and both are the v1 values.
async function expectSameColours(button: Locator, chip: Locator, why: string): Promise<void> {
  const pressed = await colours(chip);
  expect(pressed.background, `${why}: the pressed chip's background`).toBe(BLUE);
  expect(pressed.text, `${why}: the pressed chip's text`).toBe(WHITE);
  const sources = await colours(button);
  expect(sources.background, `${why}: the Sources button's background is the pressed chip's`).toBe(pressed.background);
  expect(sources.text, `${why}: the Sources button's text is the pressed chip's`).toBe(pressed.text);
}

test(
  '300-BTN-2: the Sources button has the colours of the selected category button, with and without a source off',
  { tag: ['@journey-filter-source', '@surface-app', '@story-300'] },
  async ({ page }) => {
    // Given: a signed-in reader on the Feed tab with the set source-filter, All selected
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');
    await page.goto('/');
    await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    const all = await categoryOption(page, 'All', 'prerequisite (2): the All button');
    await expect(all, 'Given: All is selected').toHaveAttribute('aria-pressed', 'true');

    // When: the reader looks at the Sources button, Then: it has the selected button's colours
    const button = await sourcesButton(page);
    await expectSameColours(button, all, 'Then (no source off)');

    // When: MIT News AI topic is switched off, Then: the colours stay the same
    await switchOff(page, MIT_NEWS, 'When');
    await expect(button.getByTestId('source-filter-off-count'), 'When: the Sources button reads 1 off').toHaveText('1 off');
    await expect(all, 'When: All stays selected').toHaveAttribute('aria-pressed', 'true');
    await expectSameColours(button, all, 'Then (one source off)');
  },
);

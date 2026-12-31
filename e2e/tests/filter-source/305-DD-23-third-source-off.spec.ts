// 305-DD-23 (scenario, @surface-app, project iphone): priitkustala/ai-news#305 (DDB-5), criterion DD-23 The source of
// another story switched off. Given today's approved edition after the publish hour whose three stories have three
// distinct sources, and a signed-out reader who switched the source of the third story off in the Sources list of the
// Feed tab, when the reader opens the Daily Debrief tab, then the third story does not show, the lead stays first at
// the lead title size (LEAD_TITLE_SIZE of src/parameters.ts), the second follows it, and the ticker lines show as
// seeded. Settlement D-1: the seed debrief-day, the four values of the settings row given to each page before its first
// navigation (support/edition-settings.ts), the three sources named from the Sources list and written to today's draft
// by the signed-in owner (patchStory), then approved (approveEdition).
import type { APIRequestContext, Browser, Page } from '@playwright/test';
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { useEditionSettings } from '../../support/edition-settings';
import { approveEdition, editionOf, patchStory, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';
import { openSources, optionNames, switchOff } from '../../support/source-filter';
import { LEAD_TITLE_SIZE } from '../../../src/parameters';

type Given = { names: string[]; titles: string[]; ticker: string[] };

// The size in px a title class of src/parameters.ts names inside its brackets, as the computed font size reads it.
function px(size: string): string {
  const match = /\[(\d+)px\]/.exec(size);
  expect(match, `${size} names a size in px`).not.toBeNull();
  return `${match![1]}px`;
}

// Today's draft of the seed debrief-day, its stories given three distinct source names of the Sources list in edition
// order, then approved; returns those names, the titles and the ticker lines as the owner reads them.
async function givenEdition(page: Page, request: APIRequestContext): Promise<Given> {
  seed('debrief-day', runMarker());
  await useEditionSettings(page);
  await page.goto('/');
  const list = await openSources(page);
  await expect
    .poll(async () => new Set(await optionNames(list)).size, { message: 'set-up: the Sources list names three distinct sources' })
    .toBeGreaterThanOrEqual(3);
  const options = [...new Set(await optionNames(list))];
  await list.getByTestId('source-filter-done').tap();
  const owner = { request, token: signInOwner() };
  const today = tallinnDate(0);
  const stories = await storiesOf(owner, today);
  expect(stories, "set-up: the three stories of today's draft").toHaveLength(3);
  const names = options.slice(0, stories.length);
  for (const [index, story] of stories.entries()) await patchStory(owner, today, Number(story.position), { source_name: names[index] });
  await approveEdition(owner, today);
  const approved = await storiesOf(owner, today);
  expect(approved.map((story) => String(story.source_name)), 'set-up: each story has its own source').toEqual(names);
  const ticker = (await editionOf(owner, today)).ticker_lines as string[];
  expect(ticker.length, "set-up: today's edition has ticker lines").toBeGreaterThan(0);
  return { names, titles: approved.map((story) => String(story.title)), ticker };
}

// A fresh signed-out page with the settings row, on the Feed tab.
async function readerPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const reader = await context.newPage();
  await useEditionSettings(reader);
  await reader.goto('/');
  return reader;
}

test(
  '305-DD-23: with the source of the third story off, the lead stays first at the lead size and the ticker is unchanged',
  { tag: ['@journey-filter-source', '@surface-app', '@story-305', '@DD-23'] },
  async ({ page, request, browser }) => {
    test.setTimeout(120_000);
    // Given: today's approved edition with three sources, and a signed-out reader who switched the third's source off
    const { names, titles, ticker } = await givenEdition(page, request);
    const reader = await readerPage(browser);
    await switchOff(reader, names[2], 'Given');

    // When: the reader opens the Daily Debrief tab
    await reader.getByTestId('nav-briefing').tap();

    // Then: the third story does not show, the lead stays first at the lead size, the second follows it
    const panel = reader.getByTestId('briefing-panel');
    const shown = panel.getByTestId('briefing-story').getByTestId('briefing-story-title');
    const expected = titles.slice(0, 2);
    expect(expected.length, 'the stories expected').toBeGreaterThan(0);
    await expect(shown, 'Then: the lead and the second story in edition order').toHaveText(expected);
    await expect(shown.first(), 'Then: the lead title at the lead size').toHaveCSS('font-size', px(LEAD_TITLE_SIZE));
    await expect(panel.getByTestId('briefing-ticker-line'), 'Then: the ticker lines as seeded').toHaveText(ticker);
  },
);

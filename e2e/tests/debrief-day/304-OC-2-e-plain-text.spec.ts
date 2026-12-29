// 304-OC-2-e (scenario, @surface-app, project iphone): priitkustala/ai-news#304, the owner corrections of 2026-12-25
// (Decisions rows 2281 and 2284), criterion OC-2 The editor can format the text, the plain-text rule: nothing else a
// field holds is ever shown as markup. Given yesterday's published edition of the seed debrief-day on the editor page
// with its text tools, when the owner saves in What happened of story 1 and in a new ticker line a text of three parts
// (a script tag that sets a window flag, an img tag whose onerror sets it, a bracketed text with a javascript address
// that sets it), then the closed story and the editor ticker show the text as typed, a signed-out reader on the Daily
// Debrief tab sees the same, the story and the ticker of both pages hold no script, no img and no a whose href starts
// with javascript, and the flag stays undefined on both pages.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { dayRow, editionOf, openEditorDate, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

// What would run if a text were drawn as markup: a script, an image that fails, a javascript address.
const UNSAFE = 'script, img, a[href^="javascript"]';

// Then, on one page: no unsafe element in the story or the ticker, and the window flag never set.
async function inert(page: Page, where: string, story: Locator, ticker: Locator): Promise<void> {
  await expect(story.locator(UNSAFE), `${where}: the story holds no script, img or javascript link`).toHaveCount(0);
  await expect(ticker.locator(UNSAFE), `${where}: the ticker holds no script, img or javascript link`).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).oc2eFlag), `${where}: the window flag is not set`).toBeUndefined();
}

test(
  '304-OC-2-e: a script, an img tag and a javascript link typed by the owner show as plain text in the editor and to a reader',
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@OC-2'] },
  async ({ page, request, browser }) => {
    // Given: yesterday's published edition of the run on the editor page, story 1 open with its text tools
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    const yesterday = tallinnDate(-1);
    expect((await editionOf(owner, yesterday)).status, 'yesterday is approved').toBe('approved');
    await useEditionSettings(page);
    await page.goto('/#editor');
    await expect(dayRow(page, yesterday).getByTestId('editor-day-state'), 'yesterday reads Published').toHaveText('Published');
    const edition = await openEditorDate(page, yesterday);
    const first = edition.getByTestId('editor-story').first();
    await first.getByTestId('editor-story-edit').click();
    await expect(first.getByTestId('editor-tool-bold').first(), 'first unmet step (304 OC-2): the text tools of the open story').toBeVisible();
    const typed = `${run} <script>window.oc2eFlag = 1</script> <img src="x" onerror="window.oc2eFlag = 1"> [open](javascript:window.oc2eFlag=1)`;

    // When: the owner saves the text in What happened of story 1 and in a new ticker line
    await first.getByTestId('editor-story-what').fill(typed);
    await first.getByTestId('editor-story-save').click();
    await expect(first.getByTestId('editor-story-save'), 'the save closes the story').toHaveCount(0);
    const ticker = edition.getByTestId('editor-ticker');
    await ticker.getByTestId('editor-ticker-edit').click();
    await expect(ticker.getByTestId('editor-tool-bold').first(), 'the text tools of the open ticker').toBeVisible();
    await ticker.getByTestId('editor-ticker-line').last().fill(typed);
    await ticker.getByTestId('editor-ticker-save').click();
    await expect(ticker.getByTestId('editor-ticker-save'), 'the save closes the ticker').toHaveCount(0);

    // Then: the owner's reads hold the text, and the editor shows it as typed and inert
    const stories = await storiesOf(owner, yesterday);
    expect(stories.length, "yesterday's edition holds stories").toBeGreaterThan(0);
    expect(stories[0].what_happened, 'the owner read of story 1 holds the text').toBe(typed);
    const lines = (await editionOf(owner, yesterday)).ticker_lines as string[];
    expect(lines.length, "yesterday's ticker holds lines").toBeGreaterThan(0);
    expect(lines.at(-1), 'the owner read of the ticker ends with the text').toBe(typed);
    await expect(first.getByTestId('editor-story-what'), 'the closed story shows the text as typed').toHaveText(typed);
    await expect(ticker.getByTestId('editor-ticker-line').last(), 'the editor ticker shows the text as typed').toHaveText(typed);
    await inert(page, 'the editor page', first, ticker);

    // Then: a signed-out reader on the Daily Debrief tab sees the text as typed and inert
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const reader = await context.newPage();
    await useEditionSettings(reader);
    await reader.goto('/');
    const tab = reader.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = reader.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();
    const story = panel.getByTestId('briefing-story').first();
    const box = panel.getByTestId('briefing-ticker');
    await expect(story.getByTestId('briefing-story-summary'), 'the reader sees the story text as typed').toHaveText(typed);
    await expect(box.getByTestId('briefing-ticker-line').last(), 'the reader sees the ticker line as typed').toHaveText(typed);
    await inert(reader, 'the Daily Debrief tab', story, box);
    await context.close();
  },
);

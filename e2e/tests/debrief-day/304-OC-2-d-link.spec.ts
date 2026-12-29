// 304-OC-2-d (scenario, @surface-app, project iphone): priitkustala/ai-news#304, the owner corrections of 2026-12-25
// (Decisions rows 2281 and 2284), criterion OC-2 The editor can format the text, the mark Link. Given yesterday's
// published edition of the seed debrief-day on the editor page with story 1 open, when the owner fills What happened
// with a text of the run marker, selects one word by keyboard, taps Link and types the rest of an https address where
// the caret stands, and saves, then the field read back holds the word in brackets followed by the address in
// parentheses, the closed story holds an a element with the word, the typed address as href and target _blank, and a
// signed-out reader on the Daily Debrief tab sees the same element with the same text in story 1 of yesterday. The Link
// tool writes https:// with the caret before the closing parenthesis, so the owner types the rest of the address.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { dayRow, editionOf, openEditorDate, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

const WORD = 'linked';

test(
  '304-OC-2-d: the owner marks one word of What happened as a link and a signed-out reader sees it as a link',
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@OC-2'] },
  async ({ page, request, browser }) => {
    // Given: yesterday's published edition of the run on the editor page, story 1 open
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
    const field = first.getByTestId('editor-story-what');
    const text = `${run} the word ${WORD}`;
    await field.fill(text);

    // When: the owner selects the last word by keyboard (End, then Shift and ArrowLeft once per character), taps Link
    // and types the rest of the address where the caret stands, then saves
    await field.press('End');
    for (let at = 0; at < WORD.length; at += 1) await field.press('Shift+ArrowLeft');
    // The tools of What happened: the first of the three rows, one above each text field of the story.
    const tool = first.getByTestId('editor-tool-link').first();
    await expect(tool, 'first unmet step (304 OC-2): the Link tool of What happened').toBeVisible();
    await tool.click();
    await expect(field, 'the tool gives the focus back to the field').toBeFocused();
    const address = `https://example.org/${run}`;
    await page.keyboard.type(address.slice('https://'.length));
    const marked = `${run} the word [${WORD}](${address})`;
    await expect(field, 'the field holds the mark').toHaveValue(marked);
    await first.getByTestId('editor-story-save').click();
    await expect(first.getByTestId('editor-story-save'), 'the save closes the story').toHaveCount(0);

    // Then: the field read back holds the mark, and the closed story shows the a element
    const stories = await storiesOf(owner, yesterday);
    expect(stories.length, "yesterday's edition holds stories").toBeGreaterThan(0);
    expect(stories[0].what_happened, 'the owner read of story 1 holds the mark').toBe(marked);
    const closed = first.getByTestId('editor-story-what').locator('a');
    await expect(closed, 'the closed story shows the a element').toHaveText(WORD);
    await expect(closed, 'the closed link opens the typed address').toHaveAttribute('href', address);
    await expect(closed, 'the closed link opens a new tab').toHaveAttribute('target', '_blank');

    // Then: a signed-out reader on the Daily Debrief tab sees the same element with the same text in story 1 of yesterday
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const reader = await context.newPage();
    await useEditionSettings(reader);
    await reader.goto('/');
    const tab = reader.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = reader.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();
    const summary = panel.getByTestId('briefing-story').first().getByTestId('briefing-story-summary');
    await expect(summary, 'story 1 of yesterday holds the text of the run').toHaveText(text);
    const shown = summary.locator('a');
    await expect(shown, 'the reader sees the a element').toHaveText(WORD);
    await expect(shown, 'the reader link opens the typed address').toHaveAttribute('href', address);
    await expect(shown, 'the reader link opens a new tab').toHaveAttribute('target', '_blank');
    await context.close();
  },
);

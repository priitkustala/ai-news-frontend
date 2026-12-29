// 304-OC-3 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, the owner corrections of 2026-12-25
// (Decisions rows 2281 and 2284), criterion OC-3 The block above the stories has no label (owner answer of
// 2026-12-25T12:22:37Z, option 2: No label at all). Given yesterday's published edition of the seed debrief-day, when a
// signed-out reader opens the Daily Debrief tab and the owner opens yesterday on the editor page, then the reader's
// ticker holds only its lines, its first element child a ticker line, the editor's ticker starts with its first line,
// neither ticker holds the word Live, and the count of ticker lines is the count the owner's read of the edition holds.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { editionOf, openEditorDate, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

test(
  '304-OC-3: the ticker of the Daily Debrief tab and of the editor page has no label and starts with its first line',
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@OC-3'] },
  async ({ page, request, browser }) => {
    // Given: yesterday's published edition of the run and its ticker lines as the owner reads them
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    const yesterday = tallinnDate(-1);
    const edition = await editionOf(owner, yesterday);
    expect(edition.status, 'yesterday is approved').toBe('approved');
    const lines = edition.ticker_lines as string[];
    expect(lines.length, "yesterday's ticker holds lines").toBeGreaterThan(0);

    // When: a signed-out reader opens the Daily Debrief tab
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const reader = await context.newPage();
    await useEditionSettings(reader);
    await reader.goto('/');
    const tab = reader.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = reader.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();

    // Then: every element child of the reader's ticker is a ticker line, the first one included, and no word Live
    const box = panel.getByTestId('briefing-ticker');
    await expect(box.getByTestId('briefing-ticker-line'), 'the ticker lines of the owner read').toHaveCount(lines.length);
    await expect(box.locator(':scope > *').first(), 'first unmet step (304 OC-3): the ticker starts with its first line').toHaveAttribute('data-testid', 'briefing-ticker-line');
    await expect(box.locator(':scope > *'), 'every element child of the ticker is a ticker line').toHaveCount(lines.length);
    await expect(box.locator(':scope > [data-testid="briefing-ticker-line"]'), 'the ticker lines are its element children').toHaveCount(lines.length);
    await expect(box, 'the reader ticker holds no word Live').not.toHaveText(/\bLive\b/);
    await context.close();

    // When: the owner opens yesterday on the editor page
    const editor = await openEditorDate(page, yesterday);
    const ticker = editor.getByTestId('editor-ticker');

    // Then: the editor's ticker starts with its first line, holds the owner's count of lines and no word Live
    await expect(ticker.getByTestId('editor-ticker-line'), 'the editor ticker lines of the owner read').toHaveCount(lines.length);
    await expect(ticker.locator(':scope > *').first(), 'the editor ticker starts with its first line').toHaveAttribute('data-testid', 'editor-ticker-line');
    await expect(ticker, 'the editor ticker holds no word Live').not.toHaveText(/\bLive\b/);
  },
);

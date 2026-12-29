// 304-AS-3 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, added scope (Decisions row 2125), point 3
// Edit any day. Given the published edition of yesterday (the seed debrief-day: yesterday approved, its publish hour passed),
// when the owner opens it on the editor page, changes story 1 and saves, then a signed-out reader on the Daily Debrief tab
// sees the change as story 1 of yesterday. The editor offers the texts What happened, Why it matters and Your move of a
// story, not its title, so the change is the What happened of story 1, which the Daily Debrief tab shows under the title.
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the zone and the hours are
// read from the settings row (support/edition-settings.ts), and each page runs with them.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { useEditionSettings } from '../../support/edition-settings';
import { dayRow, editionOf, openEditorDate, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

test(
  "304-AS-3: the owner corrects story 1 of yesterday's published edition and a signed-out reader sees the correction",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@AS-3'] },
  async ({ page, request, browser }) => {
    // Given: yesterday's edition of the run approved and published
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    const yesterday = tallinnDate(-1);
    expect((await editionOf(owner, yesterday)).status, 'yesterday is approved').toBe('approved');
    await useEditionSettings(page);
    await page.goto('/#editor');
    await expect(dayRow(page, yesterday).getByTestId('editor-day-state'), 'yesterday reads Published').toHaveText('Published');
    const corrected = `${run} corrected: what happened in the lead story.`;

    // When: the owner opens yesterday, edits What happened of story 1 and taps Save
    const edition = await openEditorDate(page, yesterday);
    const first = edition.getByTestId('editor-story').first();
    await first.getByTestId('editor-story-edit').click();
    await first.getByTestId('editor-story-what').fill(corrected);
    await first.getByTestId('editor-story-save').click();
    await expect(first.getByTestId('editor-story-save'), 'the save closes the story').toHaveCount(0);
    await expect(first.getByTestId('editor-story-what'), 'the saved text').toHaveText(corrected);

    // Then: a signed-out reader on the Daily Debrief tab sees the corrected text as story 1 of yesterday
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const reader = await context.newPage();
    await useEditionSettings(reader);
    await reader.goto('/');
    const tab = reader.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = reader.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();
    await expect(panel.getByTestId('briefing-date'), "yesterday's date").toHaveText(shown(yesterday));
    await expect(panel.getByTestId('briefing-story-summary').first(), 'story 1 holds the correction').toHaveText(corrected);
    expect((await editionOf(owner, yesterday)).status, 'the edition stays approved').toBe('approved');
    await context.close();
  },
);

// 304-DD-15 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, criterion DD-15 Tomorrow's approved
// edition stays hidden. Given an edition approved for tomorrow on the editor page, when a signed-out reader opens the
// Daily Debrief tab today, then the edition shown is not tomorrow's. Settlement D-1 and D-2: tomorrow's draft is the one of
// the seed debrief-day; D-3: the shown edition (yesterday's, as seeded) is asserted first, so the never-shown checks
// read a drawn edition; D-4: no clock is set, publication follows the server clock.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { editionOf, nextDate, openEditorDate, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

test(
  "304-DD-15: tomorrow's edition approved on the editor page stays hidden from a signed-out reader today",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@DD-15'] },
  async ({ page, browser, request }) => {
    // Given: the editor approves tomorrow's draft of the run on the editor page
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    const tomorrow = nextDate();
    const tomorrowTitles = (await storiesOf(owner, tomorrow)).map((story) => String(story.title));
    expect(tomorrowTitles.every((title) => title.startsWith(`${run} tomorrow story`)), 'the stories of the tomorrow edition of the run').toBe(true);
    const edition = await openEditorDate(page, tomorrow);
    await expect(edition.getByTestId('editor-story'), "the editor shows tomorrow's draft").toHaveCount(3);
    await page.getByTestId('editor-approve').click();
    await expect(page.getByTestId('editor-approve'), 'the Approve control is gone').toHaveCount(0);
    expect((await editionOf(owner, tomorrow)).status, "tomorrow's edition is approved").toBe('approved');

    // When: a signed-out reader opens the Daily Debrief tab today
    const reader = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
    await useEditionSettings(reader);
    await reader.goto('/');
    const tab = reader.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = reader.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();

    // Then: an edition shows, yesterday's of the run, and it is not tomorrow's
    const date = panel.getByTestId('briefing-date');
    await expect(date, "the edition shown is yesterday's").toHaveText(shown(tallinnDate(-1)));
    await expect(date, "the edition shown is not tomorrow's").not.toHaveText(shown(tomorrow));
    await expect(panel.getByTestId('briefing-story-title'), 'the stories of the edition shown').toHaveCount(3);
    const titles = await panel.getByTestId('briefing-story-title').allTextContents();
    expect(titles.every((title) => title.startsWith(`${run} yesterday story`)), "every story is of yesterday's edition of the run").toBe(true);
    const text = await reader.locator('body').innerText();
    for (const title of tomorrowTitles) expect(text, `no title of tomorrow's edition: ${title}`).not.toContain(title);
  },
);

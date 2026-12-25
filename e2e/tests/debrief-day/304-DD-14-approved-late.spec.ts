// 304-DD-14 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, criterion DD-14 Approved late shows at
// once. Given a signed-out reader at 09:00 Europe/Tallinn and a draft for today that the editor approves at that time
// on the editor page, when the reader opens the Daily Debrief tab after the approval, then today's edition shows with
// today's date and no note. Settlement D-1 and D-2: the draft is the today draft of the seed debrief-day; D-4: the
// reader's page clock is set to 09:00 Tallinn of today because the criterion names the time; the server clock decides
// publication. Control (D-3): before the approval the same reader sees yesterday's edition with the note.
import { test, expect } from '../../support/session';
import type { Page } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { editionOf, openEditorDate, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOTE = "Today's edition is not out yet.";

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// 09:00 Europe/Tallinn of the date (UTC+2 or UTC+3), as an instant in milliseconds.
function tallinnNine(date: string): number {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Tallinn', hour: '2-digit', hourCycle: 'h23' });
  const nine = ['06', '07'].map((utc) => Date.parse(`${date}T${utc}:00:00Z`)).find((at) => hour.format(new Date(at)) === '09');
  expect(nine, `09:00 Tallinn of ${date}`).toBeDefined();
  return nine!;
}

// Opens the app and taps Daily Debrief; returns the panel once its 3 stories show.
async function openBriefing(page: Page, step: string) {
  await page.goto('/');
  const tab = page.getByTestId('nav-briefing');
  await expect(tab, `${step}: the Daily Debrief tab`).toBeVisible();
  await tab.tap();
  const panel = page.getByTestId('briefing-panel');
  await expect(panel, `${step}: the Briefing panel`).toBeVisible();
  await expect(panel.getByTestId('briefing-story'), `${step}: the 3 stories of the edition`).toHaveCount(3);
  return panel;
}

test(
  "304-DD-14: today's draft approved at 09:00 on the editor page shows to the signed-out reader at once, with no note",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@DD-14'] },
  async ({ page, browser, request }) => {
    // Given: today's draft of the run and a signed-out reader at 09:00 Tallinn of today
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    const today = tallinnDate(0);
    const yesterday = tallinnDate(-1);
    expect((await editionOf(owner, today)).status, 'today holds a draft').toBe('draft');
    const reader = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
    await reader.clock.setFixedTime(tallinnNine(today));

    // Control: before the approval the reader sees yesterday's edition with the note
    const before = await openBriefing(reader, 'control');
    await expect(before.getByTestId('briefing-date'), "control: yesterday's date").toHaveText(shown(yesterday));
    await expect(before.getByTestId('briefing-note'), 'control: the note').toHaveText(NOTE);

    // Given: the editor approves today's draft on the editor page, and the edition is approved
    const edition = await openEditorDate(page, today);
    await expect(edition.getByTestId('editor-story'), "the editor shows today's draft").toHaveCount(3);
    await page.getByTestId('editor-approve').click();
    await expect(page.getByTestId('editor-approve'), 'the Approve control is gone').toHaveCount(0);
    expect((await editionOf(owner, today)).status, "today's edition is approved").toBe('approved');
    await expect(edition.getByTestId('editor-edition-state').locator('..'), 'the state line names no 07:00 (F-304-2)').toHaveText(/^Published\.\s*Readers have it\.$/);

    // When: the reader opens the Daily Debrief tab after the approval
    const after = await openBriefing(reader, 'after the approval');

    // Then: today's edition with today's date and no note
    await expect(after.getByTestId('briefing-date'), "today's date").toHaveText(shown(today));
    const titles = await after.getByTestId('briefing-story-title').allTextContents();
    expect(titles, "today's three stories").toHaveLength(3);
    expect(titles.every((title) => title.startsWith(`${run} today story`)), "every story is of today's edition of the run").toBe(true);
    await expect(after.getByTestId('briefing-note'), 'no note').toHaveCount(0);
  },
);

// 304-DD-14 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, criterion DD-14 Approved late shows at
// once. Given a signed-out reader at a time past the publish hour and before the draft hour of today (the criterion
// names a time between the two; here the middle of the two hours of the settings row in its time_zone) and a draft for
// today that the editor approves at that time on the editor page, when the reader
// opens the Daily Debrief tab after the approval, then today's edition shows with today's date and no note. Settlement
// D-1 and D-2: the draft is the today draft of the seed debrief-day; D-4: the reader's page clock is set to that time
// of today because the criterion names a time; the server clock decides publication. Control (D-3): before the
// approval the same reader sees yesterday's edition with the note. Changed by priitkustala/ai-news#304, the added scope
// of 2026-12-25 on no hardcoded values: the hours and the zone are read from the settings row
// (support/edition-settings.ts) and both pages run with them.
import { test, expect } from '../../support/session';
import type { Page } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { instantOf, hourText, useEditionSettings, type EditionSettings } from '../../support/edition-settings';
import { editionOf, openEditorDate, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOTE = "Today's edition is not out yet.";

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// The middle of the publish hour and the draft hour of the date in time_zone of the settings row, as an instant in
// milliseconds: past the publish hour, before the draft hour.
function lateMorning(settings: EditionSettings, date: string): number {
  const publish = instantOf(settings, date, settings.publish_time);
  return publish + (instantOf(settings, date, settings.draft_time) - publish) / 2;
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
  "304-DD-14: today's draft approved after the publish hour on the editor page shows to the signed-out reader at once, with no note",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@DD-14'] },
  async ({ page, browser, request }) => {
    // Given: today's draft of the run and a signed-out reader between the publish hour and the draft hour of today
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    const today = tallinnDate(0);
    const yesterday = tallinnDate(-1);
    expect((await editionOf(owner, today)).status, 'today holds a draft').toBe('draft');
    const reader = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
    const settings = await useEditionSettings(reader);
    await reader.clock.setFixedTime(lateMorning(settings, today));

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
    await expect(edition.getByTestId('editor-edition-state').locator('..'), `the state line names no publish hour ${hourText(settings.publish_time)} (F-304-2)`).toHaveText(/^Published\.\s*Readers have it\.$/);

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

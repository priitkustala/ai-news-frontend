// 214-AC-4-a (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-4, first half.
// Given the seed radarnik-edition (yesterday's edition published, tomorrow's not yet published: its publish hour has
// not passed), when the reader taps Daily Debrief, then the note Today's edition is not out yet. shows above the
// edition dated yesterday and no story of tomorrow's edition shows. Control: with the phone clock at the draft hour of
// that yesterday date, the same tap shows the same edition with no note.
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the dates and the hour are
// read in time_zone of the settings row after the seed (support/edition-settings.ts), and both pages run with the row.
import { test, expect, type Page } from '@playwright/test';
import { hourText, instantOf, useEditionSettings, zoneDate } from '../../support/edition-settings';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOTE = "Today's edition is not out yet.";

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// Opens the app and taps Daily Debrief; returns the panel once its 6 stories show.
async function openBriefing(page: Page, step: string) {
  await page.goto('/');
  const tab = page.getByTestId('nav-briefing');
  await expect(tab, `${step}: the Daily Debrief tab`).toBeVisible();
  await tab.tap();
  const panel = page.getByTestId('briefing-panel');
  await expect(panel, `${step}: the Briefing panel`).toBeVisible();
  await expect(panel.getByTestId('briefing-story'), `${step}: the 6 stories of the edition`).toHaveCount(6);
  return panel;
}

test(
  "214-AC-4-a: before today's edition is out the note shows above yesterday's edition",
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page, context }) => {
    // Given: yesterday's edition published, tomorrow's not yet published (radarnik-edition)
    const start = Date.now();
    const run = runMarker();
    seed('radarnik-edition', run);
    const settings = await useEditionSettings(page);
    const yesterday = zoneDate(settings, -1, start);

    // When: the reader taps Daily Debrief
    const panel = await openBriefing(page, 'first unmet step (214)');

    // Then: the note above the edition dated yesterday, and no story of tomorrow
    const note = panel.getByTestId('briefing-note');
    await expect(note, 'first unmet step (214): the note').toHaveText(NOTE);
    await expect(panel.getByTestId('briefing-date'), 'first unmet step (214): the edition dated yesterday').toHaveText(shown(yesterday));
    const noteBox = await note.boundingBox();
    const dateBox = await panel.getByTestId('briefing-date').boundingBox();
    expect(noteBox, 'first unmet step (214): the note has a box').not.toBeNull();
    expect(dateBox, 'first unmet step (214): the date has a box').not.toBeNull();
    expect(noteBox!.y + noteBox!.height, 'first unmet step (214): the note stands above the edition').toBeLessThanOrEqual(dateBox!.y);
    const titles = await panel.getByTestId('briefing-story-title').allTextContents();
    expect(titles.length, 'first unmet step (214): the story titles').toBe(6);
    expect(titles.every((title) => title.includes(`${run} yesterday story`)), 'first unmet step (214): only yesterday stories').toBe(true);
    expect(titles.some((title) => title.includes('tomorrow')), 'first unmet step (214): no story of tomorrow').toBe(false);

    // Control: the phone clock at the draft hour of that yesterday date shows the same edition with no note
    const onTheDay = await context.newPage();
    await useEditionSettings(onTheDay);
    await onTheDay.clock.setFixedTime(instantOf(settings, yesterday, settings.draft_time));
    const control = await openBriefing(onTheDay, `control (214), the clock at the draft hour ${hourText(settings.draft_time)} of ${yesterday} in ${settings.time_zone}`);
    await expect(control.getByTestId('briefing-date'), 'control (214): the same edition').toHaveText(shown(yesterday));
    await expect(control.getByTestId('briefing-note'), 'control (214): no note on the day of the edition').toHaveCount(0);
  },
);

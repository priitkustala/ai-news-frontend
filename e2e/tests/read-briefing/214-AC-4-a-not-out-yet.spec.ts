// 214-AC-4-a (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-4, first half.
// Given the seed radarnik-edition (yesterday's edition published, tomorrow's not yet published: its 07:00 Tallinn
// has not passed), when the reader taps Daily Debrief, then the note Today's edition is not out yet. shows above the
// edition dated the Tallinn yesterday and no story of tomorrow's edition shows. Control: with the phone clock at
// 12:00 Tallinn of that yesterday date, the same tap shows the same edition with no note.
import { test, expect, type Page } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOTE = "Today's edition is not out yet.";

// The day before the Europe/Tallinn date of the instant, as YYYY-MM-DD.
function tallinnYesterday(instant: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant));
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

// 12:00 Europe/Tallinn of the date (UTC+2 or UTC+3), as an instant in milliseconds.
function tallinnNoon(date: string): number {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Tallinn', hour: '2-digit', hourCycle: 'h23' });
  const noon = [9, 10].map((utc) => Date.parse(`${date}T${String(utc).padStart(2, '0')}:00:00Z`)).find((instant) => hour.format(new Date(instant)) === '12');
  expect(noon, `12:00 Tallinn of ${date}`).toBeDefined();
  return noon!;
}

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
    const yesterday = tallinnYesterday(Date.now());
    const run = runMarker();
    seed('radarnik-edition', run);

    // When: the reader taps Daily Debrief
    const panel = await openBriefing(page, 'first unmet step (214)');

    // Then: the note above the edition dated the Tallinn yesterday, and no story of tomorrow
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

    // Control: the phone clock at 12:00 Tallinn of that yesterday date shows the same edition with no note
    const noon = await context.newPage();
    await noon.clock.setFixedTime(tallinnNoon(yesterday));
    const control = await openBriefing(noon, 'control (214)');
    await expect(control.getByTestId('briefing-date'), 'control (214): the same edition').toHaveText(shown(yesterday));
    await expect(control.getByTestId('briefing-note'), 'control (214): no note on the day of the edition').toHaveCount(0);
  },
);

// 304-DD-13 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, criterion DD-13 Published at 07:00.
// Given a signed-out reader and an edition approved for today, when 07:00 Europe/Tallinn has passed and the reader
// opens the Daily Debrief tab, then today's edition shows with today's date and no note. Settlement D-2: the edition is
// the today draft of the seed debrief-day, approved by approve_edition as the owner; D-4: publication follows the
// server clock, and the reader's page clock is set to 07:05 Tallinn of today because the criterion names the time.
import { test, expect } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { approveEdition, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// 07:05 Europe/Tallinn of the date (UTC+2 or UTC+3), as an instant in milliseconds.
function tallinnFivePastSeven(date: string): number {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Tallinn', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const instant = ['04:05', '05:05'].map((utc) => Date.parse(`${date}T${utc}:00Z`)).find((at) => time.format(new Date(at)) === '07:05');
  expect(instant, `07:05 Tallinn of ${date}`).toBeDefined();
  return instant!;
}

test(
  "304-DD-13: after 07:00 Tallinn a signed-out reader sees today's approved edition with today's date and no note",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@DD-13'] },
  async ({ page, request }) => {
    // Given: today's edition of the run approved, and the reader's clock at 07:05 Tallinn of today
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    const today = tallinnDate(0);
    await approveEdition(owner, today);
    const titles = (await storiesOf(owner, today)).map((story) => String(story.title));
    expect(titles.every((title) => title.startsWith(`${run} today story`)), 'the stories of the today edition of the run').toBe(true);
    await page.clock.setFixedTime(tallinnFivePastSeven(today));

    // When: the signed-out reader opens the Daily Debrief tab
    await page.goto('/');
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();

    // Then: today's date, the stories of today's edition in edition order, and no note
    await expect(panel.getByTestId('briefing-date'), "today's date").toHaveText(shown(today));
    await expect(panel.getByTestId('briefing-story-title'), "the stories of today's edition in edition order").toHaveText(titles);
    await expect(panel.getByTestId('briefing-note'), 'no note').toHaveCount(0);
  },
);

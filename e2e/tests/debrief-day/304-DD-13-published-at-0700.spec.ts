// 304-DD-13 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, criterion DD-13 Published at the
// publish hour. Given a signed-out reader and an edition approved for today, when the publish hour (publish_time of the
// settings row) has passed in its time_zone and the reader opens the Daily Debrief tab, then today's edition shows with
// today's date and no note. Settlement D-2: the edition is the today draft of the seed debrief-day, approved by
// approve_edition as the owner; D-4: publication follows the server clock, and the reader's page clock is set to five
// minutes after the publish hour of today because the criterion names the time. Changed by priitkustala/ai-news#304,
// the added scope of 2026-12-25 on no hardcoded values: the hour and the zone are read from the settings row
// (support/edition-settings.ts) and the page runs with them.
import { test, expect } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { instantOf, hourText, useEditionSettings, type EditionSettings } from '../../support/edition-settings';
import { approveEdition, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// The reader's clock stands this long after the hour the criterion names.
const PAST = 5 * 60 * 1000;

// Five minutes after the publish hour of the date in time_zone of the settings row, as an instant in milliseconds.
function fivePastPublishHour(settings: EditionSettings, date: string): number {
  return instantOf(settings, date, settings.publish_time) + PAST;
}

test(
  "304-DD-13: after the publish hour a signed-out reader sees today's approved edition with today's date and no note",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@DD-13'] },
  async ({ page, request }) => {
    // Given: today's edition of the run approved, and the reader's clock five minutes after the publish hour of today
    const run = runMarker();
    seed('debrief-day', run);
    const settings = await useEditionSettings(page);
    const owner = { request, token: signInOwner() };
    const today = tallinnDate(0);
    await approveEdition(owner, today);
    const titles = (await storiesOf(owner, today)).map((story) => String(story.title));
    expect(titles.every((title) => title.startsWith(`${run} today story`)), 'the stories of the today edition of the run').toBe(true);
    await page.clock.setFixedTime(fivePastPublishHour(settings, today));
    const after = `after the publish hour ${hourText(settings.publish_time)} of ${today} in ${settings.time_zone}`;

    // When: the signed-out reader opens the Daily Debrief tab
    await page.goto('/');
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();

    // Then: today's date, the stories of today's edition in edition order, and no note
    await expect(panel.getByTestId('briefing-date'), `${after}: today's date`).toHaveText(shown(today));
    await expect(panel.getByTestId('briefing-story-title'), `${after}: the stories of today's edition in edition order`).toHaveText(titles);
    await expect(panel.getByTestId('briefing-note'), `${after}: no note`).toHaveCount(0);
  },
);

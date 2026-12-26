// 304-AS-1 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, added scope (Decisions row 2125), point 1
// Publish at noon without approval. Given an edition still a draft at the draft hour (draft_time of the settings row) of
// its date, when a signed-out reader opens the Daily Debrief tab after the draft hour, then that edition shows with its
// drafted content, its date and no note. The Given is the seed debrief-noon of ai-news-backend (yesterday a draft, no
// edition today, tomorrow a draft); the reader's page clock is set to five minutes after the draft hour of yesterday in
// time_zone of the row, because the point names the time. The server clock needs no window: the draft of yesterday is
// past its draft hour at any run time, the draft of tomorrow never is. Changed by priitkustala/ai-news#304, the added
// scope of 2026-12-25 on no hardcoded values: the hour and the zone are read from the settings row
// (support/edition-settings.ts) and the page runs with them.
import { test, expect } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { instantOf, hourText, useEditionSettings, type EditionSettings } from '../../support/edition-settings';
import { editionOf, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// The reader's clock stands this long after the hour the point names.
const PAST = 5 * 60 * 1000;

// Five minutes after the draft hour of the date in time_zone of the settings row, as an instant in milliseconds.
function fivePastDraftHour(settings: EditionSettings, date: string): number {
  return instantOf(settings, date, settings.draft_time) + PAST;
}

test(
  "304-AS-1: after the draft hour a signed-out reader sees the day's draft nobody approved with its date and no note",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@AS-1'] },
  async ({ page, request }) => {
    // Given: yesterday's edition of the run still a draft, and the reader's clock five minutes after the draft hour of yesterday
    const run = runMarker();
    seed('debrief-noon', run);
    const settings = await useEditionSettings(page);
    const owner = { request, token: signInOwner() };
    const yesterday = tallinnDate(-1);
    expect((await editionOf(owner, yesterday)).status, 'yesterday holds a draft').toBe('draft');
    const titles = (await storiesOf(owner, yesterday)).map((story) => String(story.title));
    expect(titles.length, 'the draft of yesterday has stories').toBeGreaterThan(0);
    expect(titles.every((title) => title.startsWith(run)), 'the stories of the yesterday draft of the run').toBe(true);
    await page.clock.setFixedTime(fivePastDraftHour(settings, yesterday));
    const after = `after the draft hour ${hourText(settings.draft_time)} of ${yesterday} in ${settings.time_zone}`;

    // When: the signed-out reader opens the Daily Debrief tab
    await page.goto('/');
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();

    // Then: yesterday's date, the stories of the draft in edition order, and no note
    await expect(panel.getByTestId('briefing-date'), `${after}: yesterday's date`).toHaveText(shown(yesterday));
    await expect(panel.getByTestId('briefing-story-title'), `${after}: the stories of the draft in edition order`).toHaveText(titles);
    await expect(panel.getByTestId('briefing-note'), `${after}: no note`).toHaveCount(0);
  },
);

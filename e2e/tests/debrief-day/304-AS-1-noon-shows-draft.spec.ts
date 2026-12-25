// 304-AS-1 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, added scope (Decisions row 2125), point 1
// Publish at noon without approval. Given an edition still a draft at 12:00 Europe/Tallinn of its date, when a
// signed-out reader opens the Daily Debrief tab after 12:00, then that edition shows with its drafted content, its date and
// no note. The Given is the seed debrief-noon of ai-news-backend (yesterday a draft, no edition today, tomorrow a
// draft); the reader's page clock is set to 12:05 Tallinn of yesterday, because the point names the time. The server
// clock needs no window: the draft of yesterday is past its 12:00 at any run time, the draft of tomorrow never is.
import { test, expect } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { editionOf, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// 12:05 Europe/Tallinn of the date (UTC+2 or UTC+3), as an instant in milliseconds.
function tallinnFivePastNoon(date: string): number {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Tallinn', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const instant = ['09:05', '10:05'].map((utc) => Date.parse(`${date}T${utc}:00Z`)).find((at) => time.format(new Date(at)) === '12:05');
  expect(instant, `12:05 Tallinn of ${date}`).toBeDefined();
  return instant!;
}

test(
  "304-AS-1: after 12:00 Tallinn a signed-out reader sees the day's draft nobody approved with its date and no note",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@AS-1'] },
  async ({ page, request }) => {
    // Given: yesterday's edition of the run still a draft, and the reader's clock at 12:05 Tallinn of yesterday
    const run = runMarker();
    seed('debrief-noon', run);
    const owner = { request, token: signInOwner() };
    const yesterday = tallinnDate(-1);
    expect((await editionOf(owner, yesterday)).status, 'yesterday holds a draft').toBe('draft');
    const titles = (await storiesOf(owner, yesterday)).map((story) => String(story.title));
    expect(titles.length, 'the draft of yesterday has stories').toBeGreaterThan(0);
    expect(titles.every((title) => title.startsWith(run)), 'the stories of the yesterday draft of the run').toBe(true);
    await page.clock.setFixedTime(tallinnFivePastNoon(yesterday));

    // When: the signed-out reader opens the Daily Debrief tab
    await page.goto('/');
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();

    // Then: yesterday's date, the stories of the draft in edition order, and no note
    await expect(panel.getByTestId('briefing-date'), "yesterday's date").toHaveText(shown(yesterday));
    await expect(panel.getByTestId('briefing-story-title'), 'the stories of the draft in edition order').toHaveText(titles);
    await expect(panel.getByTestId('briefing-note'), 'no note').toHaveCount(0);
  },
);

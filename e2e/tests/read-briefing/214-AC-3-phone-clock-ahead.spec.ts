// 214-AC-3 (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-3.
// Given the phone clock set two days ahead and the seed radarnik-edition, when the reader taps Daily Debrief, then the
// edition shown is the same newest published one with its own date (the Tallinn yesterday of the real clock) and the
// same lead headline.
import { test, expect } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 24 * 60 * 60 * 1000;

// The day before the Europe/Tallinn date of the instant, as YYYY-MM-DD.
function tallinnYesterday(instant: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant));
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

test(
  '214-AC-3: with the phone clock two days ahead the reader reads the same newest published edition',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page }) => {
    // Given: the phone clock two days ahead of now, set before the open; yesterday's edition of the run
    const now = Date.now();
    const yesterday = tallinnYesterday(now);
    await page.clock.setFixedTime(now + 2 * DAY_MS);
    const run = runMarker();
    seed('radarnik-edition', run);
    await page.goto('/');

    // When: the reader taps Daily Debrief
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'first unmet step (214): the Daily Debrief tab').toBeVisible();
    await tab.tap();

    // Then: the same edition with its own date and the same lead headline
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'first unmet step (214): the Briefing panel').toBeVisible();
    await expect(panel.getByTestId('briefing-date'), 'first unmet step (214): the edition date of the real clock').toHaveText(shown(yesterday));
    const lead = panel.getByTestId('briefing-story').first();
    await expect(lead, 'first unmet step (214): the lead story').toHaveAttribute('data-position', '1');
    await expect(lead.getByTestId('briefing-story-title'), 'first unmet step (214): the same lead headline').toHaveText(new RegExp(`^${run} yesterday story 1\\b`));
  },
);

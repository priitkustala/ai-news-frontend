// 304-CFG-1 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, the added scope of 2026-12-25 on no
// hardcoded values (Decisions rows 2321 and 2322), acceptance 4: a change of the publish hour in the settings row
// changes what the reader and the editor see, with no other change.
// Given the seed debrief-day with today's draft approved by the owner (as 304-DD-18 does) and a signed-out reader who
// sees the stories of today on the Daily Debrief tab, when the publish hour of the settings row is moved to the next
// whole local hour in its time_zone (edition-settings --publish; the next whole hour after the end of the test's own
// time limit, so that the hour cannot pass while the scenario runs) and the row is read again and given to fresh pages,
// then a signed-out reader sees the edition of yesterday with the date note, and the owner on the editor page sees today
// in the state Approved with the shown text Approved, out at that hour (HH:MM). Afterwards the row is reset
// (edition-settings --reset) and the seed runs again, so that the run clock stands for the next scenario.
import { test, expect } from '../../support/session';
import type { Browser, Page } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { editionSettingsCommand, hourText, useEditionSettings, zoneDate, type EditionSettings } from '../../support/edition-settings';
import { runMarker } from '../../support/env';
import { approveEdition, dayRow, openEditorDate, storiesOf } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOTE = "Today's edition is not out yet.";
const HOUR = 60 * 60 * 1000;

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// The next whole hour in time_zone after an instant, as HH:MM.
function nextWholeHour(settings: EditionSettings, instant: number): string {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: settings.time_zone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(instant + HOUR));
  return `${hour}:00`;
}

// A fresh signed-out page opened on the Daily Debrief tab; returns the page and the settings row it runs with.
async function openReader(browser: Browser, step: string): Promise<{ reader: Page; settings: EditionSettings }> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const reader = await context.newPage();
  const settings = await useEditionSettings(reader);
  await reader.goto('/');
  const tab = reader.getByTestId('nav-briefing');
  await expect(tab, `${step}: the Daily Debrief tab`).toBeVisible();
  await tab.tap();
  await expect(reader.getByTestId('briefing-panel'), `${step}: the Briefing panel`).toBeVisible();
  return { reader, settings };
}

test(
  '304-CFG-1: a later publish hour in the settings row hides the approved edition of today until that hour, for reader and editor',
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@CFG-1'] },
  async ({ page, request, browser }) => {
    test.setTimeout(120_000);
    // Given: today's draft of the run approved by the owner
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    try {
      const before = editionSettingsCommand();
      const today = zoneDate(before, 0);
      const yesterday = zoneDate(before, -1);
      await approveEdition(owner, today);
      const todayTitles = (await storiesOf(owner, today)).map((story) => String(story.title));
      const yesterdayTitles = (await storiesOf(owner, yesterday)).map((story) => String(story.title));
      expect(todayTitles.length, "today's edition holds stories").toBeGreaterThan(0);
      expect(yesterdayTitles.length, "yesterday's edition holds stories").toBeGreaterThan(0);

      // Given: a signed-out reader sees the stories of today, after the publish hour of the row
      const first = await openReader(browser, `after the publish hour ${hourText(before.publish_time)}`);
      const firstPanel = first.reader.getByTestId('briefing-panel');
      await expect(firstPanel.getByTestId('briefing-date'), `after the publish hour ${hourText(before.publish_time)} in ${before.time_zone}: today's date`).toHaveText(shown(today));
      await expect(firstPanel.getByTestId('briefing-story-title'), "the stories of today's edition").toHaveText(todayTitles);
      await first.reader.context().close();

      // When: the publish hour moves to the next whole local hour, and the row is read again
      const later = nextWholeHour(before, Date.now() + test.info().timeout);
      const changed = editionSettingsCommand(['--publish', later]);
      expect(hourText(changed.publish_time), 'the settings row holds the new publish hour').toBe(later);

      // Then: a signed-out reader on a fresh page sees yesterday's edition and the date note
      const second = await openReader(browser, `before the publish hour ${later}`);
      expect(second.settings, 'the fresh reader page runs with the row read again').toEqual(changed);
      const panel = second.reader.getByTestId('briefing-panel');
      await expect(panel.getByTestId('briefing-date'), `before the publish hour ${later} in ${changed.time_zone}: yesterday's date`).toHaveText(shown(yesterday));
      await expect(panel.getByTestId('briefing-story-title'), "the stories of yesterday's edition").toHaveText(yesterdayTitles);
      await expect(panel.getByTestId('briefing-note'), `before the publish hour ${later}: the date note`).toHaveText(NOTE);
      await second.reader.context().close();

      // Then: the owner on the editor page sees today Approved, out at the new hour
      const ownerSettings = await useEditionSettings(page);
      expect(ownerSettings, 'the owner page runs with the row read again').toEqual(changed);
      const edition = await openEditorDate(page, today);
      await expect(edition, `today is in the state Approved before the publish hour ${later}`).toHaveAttribute('data-state', 'Approved');
      await expect(edition.getByTestId('editor-edition-state'), `the state line names the publish hour ${later}`).toHaveText(`Approved, out at ${later}.`);
      await page.getByTestId('editor-back').click();
      await expect(dayRow(page, today).getByTestId('editor-day-state'), `the day list names the publish hour ${later}`).toHaveText(`Approved, out at ${later}`);
    } finally {
      // The row back to its column defaults, and the run clock set again by a seed.
      editionSettingsCommand(['--reset']);
      seed('debrief-day', runMarker());
    }
  },
);

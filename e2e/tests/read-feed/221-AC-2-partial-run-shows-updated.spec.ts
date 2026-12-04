// 221-AC-2 (scenario, @surface-app, project iphone): priitkustala/ai-news#221, after a run that ended partial the
// app shows Updated with that run's date. Owner rule of 2026-12-04 (Decisions row 1187): one failing source must
// not block the feed.
// Given a seeded stack whose sources partly fail (fixture set AC-02a) and an ingest run of today that ended
// partial, when the owner opens the app at iPhone size, then the last-updated line shows today's run date, as
// 45-AC-21-b reads it, and no Stale state is shown.
import { test, expect } from '../../support/session';
import { runDateToday, runMarker, shownDate } from '../../support/env';
import { ingest, seed } from '../../support/job';

test(
  '221-AC-2: after a run that ended partial the app shows Updated with its date',
  { tag: ['@journey-read-feed', '@surface-app', '@story-45', '@bug-221'] },
  async ({ page }) => {
    // Given: sources that partly fail and today's run, which ended partial
    seed('AC-02a', runMarker());
    const day = runDateToday();
    const { report } = ingest(day);
    expect(report, 'prerequisite: the ingest command prints its run report').toBeDefined();
    expect(report?.status, 'prerequisite: the run of today ended partial').toBe('partial');

    // When: the owner opens the app at iPhone size
    await page.goto('/');

    // Then: the last-updated line shows the partial run's date, and no Stale state
    await expect(page.getByTestId('last-updated'), 'the last-updated line of the partial run').toHaveText(shownDate(day));
    await expect(page.getByTestId('stale-state'), 'no Stale state after a run of today').toHaveCount(0);
  },
);

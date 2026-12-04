// 221-AC-1 (scenario, @surface-data, project api): priitkustala/ai-news#221, a run that ended partial counts as a
// refresh for the freshness check. Owner rule of 2026-12-04 (Decisions row 1187): one failing source must not block
// the feed; the failing source is reported, the rest of the sources and the feed go through every day.
// Given a seeded stack whose sources partly fail (fixture set AC-02a) and an ingest run of today that ended
// partial, when a visitor reads the newest finished run with the freshness row's own query (FRESHNESS_RUN_QUERY,
// the one 53-SMOKE-c reads), then that run's run_date is today: the window 0 of freshness.yml is met. Otherwise
// the failure reads as the freshness row's does, naming the run date found (or none) and the window.
import { test, expect } from '@playwright/test';
import { expectRows } from '../../support/data';
import { runDateToday, runMarker } from '../../support/env';
import { ingest, seed } from '../../support/job';
import { FRESHNESS_RUN_QUERY, readQuery } from '../../support/smoke';

test(
  '221-AC-1: a run that ended partial counts for the freshness check',
  { tag: ['@journey-read-feed', '@surface-data', '@story-53', '@bug-221'] },
  async ({ request }) => {
    // Given: sources that partly fail and today's run, which ended partial
    seed('AC-02a', runMarker());
    const day = runDateToday();
    const { report } = ingest(day);
    expect(report, 'prerequisite: the ingest command prints its run report').toBeDefined();
    expect(report?.status, 'prerequisite: the run of today ended partial').toBe('partial');

    // When: a visitor reads the newest finished run as the freshness row reads it
    const result = await readQuery(request, FRESHNESS_RUN_QUERY, null);
    const rows = expectRows(result, 'a visitor reads the last-updated columns of ingestion_runs');

    // Then: its run date is today (window 0)
    const runDate = typeof rows[0]?.run_date === 'string' ? (rows[0].run_date as string) : null;
    if (runDate !== day) {
      throw new Error(`freshness: newest completed run date ${runDate ?? 'none'}, window 0 days`);
    }
  },
);

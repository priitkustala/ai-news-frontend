// 304-CFG-3 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, the owner answer of 2026-12-26 on Owner
// question 1 (option 2) and Decisions row 2345: no visitor reads the settings row, so the app keeps its own copy of the
// four settings of the debrief day in its build binding (config.js of scripts/build.mjs), and this scenario keeps the
// two copies equal at every whole-set run.
// Given the settings row reset to its column defaults (edition-settings --reset) and read, when a page is opened
// without the override of support/edition-settings.ts and the four edition keys of window.AI_NEWS_CONFIG are read (only
// those four), then for each of publish_time, draft_time, time_zone and word_limit the value of the build equals the
// value of the row; each field is compared on its own and a failure names the field and both values. Afterwards the
// seed runs again, so that the run clock stands for the next scenario.
import { test, expect } from '@playwright/test';
import { editionSettingsCommand, type EditionSettings } from '../../support/edition-settings';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';

const FIELDS: (keyof EditionSettings)[] = ['publish_time', 'draft_time', 'time_zone', 'word_limit'];

test(
  '304-CFG-3: the four settings of the debrief day in the build binding equal the settings row at its defaults',
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@CFG-3'] },
  async ({ page }) => {
    try {
      // Given: the settings row at its column defaults, read
      const row = editionSettingsCommand(['--reset']);

      // When: a page without the override reads the four edition keys of the build binding
      await page.goto('/');
      const built = await page.evaluate((fields) => {
        const binding = (window as unknown as { AI_NEWS_CONFIG?: Record<string, unknown> }).AI_NEWS_CONFIG;
        return Object.fromEntries(fields.map((field) => [field, binding?.[field]]));
      }, FIELDS);

      // Then: each field of the build equals the field of the row
      for (const field of FIELDS) {
        expect(row[field], `the settings row holds ${field}`).toBeDefined();
        expect(built[field], `the build binding holds ${field} (the row holds ${JSON.stringify(row[field])})`).toBeDefined();
        expect(built[field], `${field}: the build holds ${JSON.stringify(built[field])}, the settings row ${JSON.stringify(row[field])}`).toBe(row[field]);
      }
    } finally {
      // The run clock set again by a seed.
      seed('debrief-day', runMarker());
    }
  },
);

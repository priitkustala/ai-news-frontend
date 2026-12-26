// 214-AC-4-b (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-4, second half.
// Given a backend copy with no published edition at all (the seed 40g holds no edition), when the reader taps
// Daily Debrief, then the note Today's edition is not out yet. shows alone: no story and no error state.
import { test, expect } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

test(
  '214-AC-4-b: with no published edition the note shows alone and no error',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page }) => {
    // Given: no edition at all (40g)
    const run = runMarker();
    seed('40g', run);
    await useEditionSettings(page);
    await page.goto('/');

    // When: the reader taps Daily Debrief
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'first unmet step (214): the Daily Debrief tab').toBeVisible();
    await tab.tap();

    // Then: the note alone, read from a settled panel (no loading state), no story and no error state
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'first unmet step (214): the Briefing panel').toBeVisible();
    await expect(panel.getByTestId('briefing-note'), 'first unmet step (214): the note').toHaveText("Today's edition is not out yet.");
    await expect(panel.getByTestId('briefing-loading'), 'first unmet step (214): the read has answered').toHaveCount(0);
    await expect(panel.getByTestId('briefing-story'), 'first unmet step (214): no story').toHaveCount(0);
    await expect(panel.getByTestId('briefing-date'), 'first unmet step (214): no edition date').toHaveCount(0);
    await expect(panel.getByTestId('error-state'), 'first unmet step (214): no error state').toHaveCount(0);
  },
);

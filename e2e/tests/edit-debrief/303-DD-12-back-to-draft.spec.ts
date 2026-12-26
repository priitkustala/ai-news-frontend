// 303-DD-12 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-12. Given an approved
// edition for the next date before the publish hour, when the editor taps Back to draft, then the state is Draft again.
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the publish hour, the zone
// and the dates are read from the settings row (support/edition-settings.ts), and the page runs with them.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { hourText, useEditionSettings } from '../../support/edition-settings';
import { editionOf, nextDate, openEditorDate } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-12: Back to draft on the approved edition of the next date makes it a draft again',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-12'] },
  async ({ page, request }) => {
    // Given: the approved edition of the next date, as seeded
    seed('radarnik-edition', runMarker());
    const settings = await useEditionSettings(page);
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    expect((await editionOf(owner, date)).status, 'the seeded edition of the next date is approved').toBe('approved');
    const edition = await openEditorDate(page, date);
    await expect(edition.getByTestId('editor-edition-state'), `first unmet step (303): approved, out at the publish hour ${hourText(settings.publish_time)}`).toHaveText(`Approved, out at ${hourText(settings.publish_time)}.`);

    // When: the editor taps Back to draft
    await page.getByTestId('editor-back-to-draft').click();

    // Then: the state is Draft
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): a draft again').toHaveText('Draft.');
  },
);

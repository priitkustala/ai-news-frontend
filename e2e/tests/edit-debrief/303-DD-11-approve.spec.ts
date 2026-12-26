// 303-DD-11 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-11. Given a complete draft
// for the next date before the publish hour of that date, when the editor taps Approve, then the state is Approved and
// the day list shows Approved, out at the publish hour (HH:MM) for that date.
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the publish hour, the zone
// and the dates are read from the settings row (support/edition-settings.ts), and the page runs with them.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { hourText, useEditionSettings } from '../../support/edition-settings';
import { dayRow, nextDate, openEditorDate, toDraft } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-11: Approve on the complete draft of the next date approves it, out at the publish hour',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-11'] },
  async ({ page, request }) => {
    // Given: the complete draft of the next date
    seed('radarnik-edition', runMarker());
    const settings = await useEditionSettings(page);
    const out = `Approved, out at ${hourText(settings.publish_time)}`;
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    await toDraft(owner, date);
    const edition = await openEditorDate(page, date);
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): a draft').toHaveText('Draft.');

    // When: the editor taps Approve
    await page.getByTestId('editor-approve').click();

    // Then: the state Approved, and the day list for that date
    await expect(edition.getByTestId('editor-edition-state'), `first unmet step (303): approved, out at the publish hour ${hourText(settings.publish_time)}`).toHaveText(`${out}.`);
    await page.getByTestId('editor-back').click();
    await expect(dayRow(page, date).getByTestId('editor-day-state'), `first unmet step (303): the day list, out at the publish hour ${hourText(settings.publish_time)}`).toHaveText(out);
  },
);

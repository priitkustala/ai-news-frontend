// 303-DD-11 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-11. Given a complete draft
// for the next date before 07:00 of that date, when the editor taps Approve, then the state is Approved and the day
// list shows Approved, out at 07:00 for that date.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { dayRow, nextDate, openEditorDate, toDraft } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-11: Approve on the complete draft of the next date approves it, out at 07:00',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-11'] },
  async ({ page, request }) => {
    // Given: the complete draft of the next date
    seed('radarnik-edition', runMarker());
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    await toDraft(owner, date);
    const edition = await openEditorDate(page, date);
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): a draft').toHaveText('Draft.');

    // When: the editor taps Approve
    await page.getByTestId('editor-approve').click();

    // Then: the state Approved, and the day list for that date
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): approved').toHaveText('Approved, out at 07:00.');
    await page.getByTestId('editor-back').click();
    await expect(dayRow(page, date).getByTestId('editor-day-state'), 'first unmet step (303): the day list').toHaveText('Approved, out at 07:00');
  },
);

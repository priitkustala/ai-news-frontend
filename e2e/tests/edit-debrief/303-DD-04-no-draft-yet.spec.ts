// 303-DD-04 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-04 No draft yet.
// Given the next date with no edition (the base seed alone, set 40g), when the editor opens that date, then the page
// shows No draft yet. The daily job makes one attempt a day to draft the next date. and no Approve control.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { nextDate, openEditorDate, ownerEditions } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-04: the next date with no edition shows No draft yet and no Approve control',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-04'] },
  async ({ page, request }) => {
    // Given: no edition at all (the base seed alone)
    seed('40g', runMarker());
    const owner = { request, token: signInOwner() };
    expect(await ownerEditions(owner), 'the owner read of editions reads 0 rows').toHaveLength(0);
    const date = nextDate();

    // When: the editor opens the next date
    const edition = await openEditorDate(page, date);

    // Then: the empty text of the next date, and no Approve control
    await expect(edition.getByTestId('editor-empty'), 'first unmet step (303): the empty text').toHaveText(
      'No draft yet. The daily job makes one attempt a day to draft the next date.',
    );
    await expect(page.getByTestId('editor-approve'), 'first unmet step (303): no Approve control').toHaveCount(0);
  },
);

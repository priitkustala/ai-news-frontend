// 303-DD-10 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-10. Given a draft whose
// third story has an empty Your move, when the editor taps Approve, then the refusal names the third story and Your
// move, and the state stays Draft.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { nextDate, openEditorDate, patchStory, toDraft } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-10: Approve on a draft whose story 3 has an empty Your move is refused naming both',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-10'] },
  async ({ page, request }) => {
    // Given: the next date's draft, its story 3 with an empty Your move
    seed('radarnik-edition', runMarker());
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    await toDraft(owner, date);
    await patchStory(owner, date, 3, { your_move: '' });
    const edition = await openEditorDate(page, date);

    // When: the editor taps Approve
    await page.getByTestId('editor-approve').click();

    // Then: the refusal names story 3 and Your move, and the state is Draft
    const error = page.getByTestId('editor-approve-error');
    await expect(error, 'first unmet step (303): the refusal names story 3').toContainText('Story 3');
    await expect(error, 'first unmet step (303): the refusal names Your move').toContainText('Your move');
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): still a draft').toHaveText('Draft.');
  },
);

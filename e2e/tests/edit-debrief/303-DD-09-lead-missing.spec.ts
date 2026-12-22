// 303-DD-09 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-09. Given a draft whose
// lead story was removed, when the editor taps Approve, then editor-approve-error reads A lead story is missing. Make
// one story the lead before approving. and the state stays Draft.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { nextDate, openEditorDate, removeStory, toDraft } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-09: Approve on a draft without its lead story is refused and the state stays Draft',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-09'] },
  async ({ page, request }) => {
    // Given: the next date's draft with the story at position 1 removed
    seed('radarnik-edition', runMarker());
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    await toDraft(owner, date);
    await removeStory(owner, date, 1);
    const edition = await openEditorDate(page, date);

    // When: the editor taps Approve
    await page.getByTestId('editor-approve').click();

    // Then: the refusal and the state Draft
    await expect(page.getByTestId('editor-approve-error'), 'first unmet step (303): the refusal').toHaveText(
      'A lead story is missing. Make one story the lead before approving.',
    );
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): still a draft').toHaveText('Draft.');
  },
);

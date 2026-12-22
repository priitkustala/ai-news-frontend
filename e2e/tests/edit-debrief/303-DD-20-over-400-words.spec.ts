// 303-DD-20 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-20. Given a draft for the
// next date of 452 words a reader sees, when the editor taps Approve, then the refusal reads This edition has 452
// words; the limit is 400. Shorten or remove a story before approving. and the state stays Draft; the day list shows
// 452 of 400 words for that date (the rule of DDB-1; a 400-word fixture shows 400 of 400).
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { dayRow, nextDate, openEditorDate, setWords, toDraft } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-20: Approve on a draft of 452 words is refused, and the day list counts 452 then 400 of 400 words',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-20'] },
  async ({ page, request }) => {
    // Given: the next date's draft written to 452 words
    seed('radarnik-edition', runMarker());
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    await toDraft(owner, date);
    await setWords(owner, date, 452);
    const edition = await openEditorDate(page, date);

    // When: the editor taps Approve
    await page.getByTestId('editor-approve').click();

    // Then: the refusal with the count, and the state Draft
    await expect(page.getByTestId('editor-approve-error'), 'first unmet step (303): the refusal').toHaveText(
      'This edition has 452 words; the limit is 400. Shorten or remove a story before approving.',
    );
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): still a draft').toHaveText('Draft.');

    // Then: the day list counts 452 of 400 words for that date
    await page.getByTestId('editor-back').click();
    await expect(dayRow(page, date).getByTestId('editor-day-words'), 'first unmet step (303): 452 of 400').toHaveText('452 of 400 words');

    // Then: written to 400 words, the day list counts 400 of 400 words
    await setWords(owner, date, 400);
    await page.reload();
    await expect(dayRow(page, date).getByTestId('editor-day-words'), 'first unmet step (303): 400 of 400').toHaveText('400 of 400 words');
  },
);

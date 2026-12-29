// 303-DD-20 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-20. Given a draft for the
// next date of 52 words over the word limit a reader sees, when the editor taps Approve, then the refusal reads This
// edition has <count> words; the limit is <limit>. Shorten or remove a story before approving. and the state stays
// Draft; the day list shows <count> of <limit> words for that date (the rule of DDB-1; a fixture of exactly the limit
// shows <limit> of <limit>). Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values:
// the limit is word_limit of the settings row (support/edition-settings.ts), and the page runs with it.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { useEditionSettings } from '../../support/edition-settings';
import { dayRow, nextDate, openEditorDate, setWords, toDraft } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-20: Approve on a draft over the word limit is refused, and the day list counts it then the limit of the limit',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-20'] },
  async ({ page, request }) => {
    // Given: the next date's draft written to 52 words over the word limit
    seed('radarnik-edition', runMarker());
    const { word_limit: limit } = await useEditionSettings(page);
    const over = limit + 52;
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    await toDraft(owner, date);
    await setWords(owner, date, over);
    const edition = await openEditorDate(page, date);

    // When: the editor taps Approve
    await page.getByTestId('editor-approve').click();

    // Then: the refusal with the count, and the state Draft
    await expect(page.getByTestId('editor-approve-error'), 'first unmet step (303): the refusal').toHaveText(
      `This edition has ${over} words; the limit is ${limit}. Shorten or remove a story before approving.`,
    );
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): still a draft').toHaveText('Draft.');

    // Then: the day list counts the words of the draft against the word limit for that date
    await page.getByTestId('editor-back').click();
    await expect(dayRow(page, date).getByTestId('editor-day-words'), `first unmet step (303): ${over} of ${limit}`).toHaveText(`${over} of ${limit} words`);

    // Then: written to exactly the word limit, the day list counts the limit of the limit
    await setWords(owner, date, limit);
    await page.reload();
    await expect(dayRow(page, date).getByTestId('editor-day-words'), `first unmet step (303): ${limit} of ${limit}`).toHaveText(`${limit} of ${limit} words`);
  },
);

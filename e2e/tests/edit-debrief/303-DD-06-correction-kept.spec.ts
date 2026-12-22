// 303-DD-06 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-06 A correction is kept.
// Given a draft open, when the editor changes the Why it matters text of the second story and taps Save, then after a
// reload the second story holds the new text and the edition is still a draft.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { nextDate, openEditorDate, toDraft } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-06: a corrected Why it matters of story 2 is kept after a reload and the edition stays a draft',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-06'] },
  async ({ page, request }) => {
    // Given: the next date's draft open
    const run = runMarker();
    seed('radarnik-edition', run);
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    await toDraft(owner, date);
    let edition = await openEditorDate(page, date);
    const corrected = `${run} corrected: why the second story matters.`;

    // When: the editor edits Why it matters of story 2 and taps Save
    const second = edition.getByTestId('editor-story').nth(1);
    await second.getByTestId('editor-story-edit').click();
    await second.getByTestId('editor-story-why').fill(corrected);
    await second.getByTestId('editor-story-save').click();
    await expect(second.getByTestId('editor-story-save'), 'first unmet step (303): the save closes the story').toHaveCount(0);

    // Then: after a reload, story 2 holds the new text and the state is Draft
    await page.reload();
    edition = await openEditorDate(page, date);
    await expect(edition.getByTestId('editor-story').nth(1).getByTestId('editor-story-why'), 'first unmet step (303): the kept text').toHaveText(corrected);
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): still a draft').toHaveText('Draft.');
  },
);

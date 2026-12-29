// 304-DD-01 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, criterion DD-01 (screen half). After
// the draft command for the next date, the editor's day list shows that date as Draft with its word count against the
// word limit (word_limit of the settings row), the first story marked Lead. Settlement D-1: the draft command of DDB-2 is not relayed, so the draft is the
// seed fixture debrief-day of the same shape (D-2); D-3: the behaviour is on main, so this may be green at its first run.
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the word limit, the zone and
// the hours are read from the settings row (support/edition-settings.ts), and the page runs with them.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { useEditionSettings } from '../../support/edition-settings';
import { dayRow, editionOf, nextDate, openEditorDate, storiesOf, wordCount } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '304-DD-01: the draft of the next date shows in the day list as Draft with its words of the word limit, the first story the Lead',
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@DD-01'] },
  async ({ page, request }) => {
    // Given: the draft of the next date (debrief-day, in the shape the draft command writes)
    const run = runMarker();
    seed('debrief-day', run);
    const settings = await useEditionSettings(page);
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    expect((await editionOf(owner, date)).status, 'the next date holds a draft').toBe('draft');
    const words = await wordCount(owner, date);
    expect(words, 'the draft of the next date counts words').toBeGreaterThan(0);
    const lead = String((await storiesOf(owner, date))[0].title);
    expect(lead, 'story 1 of the draft is the tomorrow story 1 of the run').toMatch(new RegExp(`^${run} tomorrow story 1\\b`));

    // When: the editor opens the editor page
    await page.goto('/#editor');

    // Then: the row of the next date reads Draft and its words against the word limit
    const row = dayRow(page, date);
    await expect(row.getByTestId('editor-day-state'), 'the next date is a Draft').toHaveText('Draft');
    await expect(row.getByTestId('editor-day-words'), `the words of the next date against the word limit ${settings.word_limit}`).toHaveText(`${words} of ${settings.word_limit} words`);

    // Then: opened, the first story carries the Lead mark and the title of story 1
    const edition = await openEditorDate(page, date);
    const first = edition.getByTestId('editor-story').first();
    await expect(first.getByTestId('editor-story-lead'), 'the first story is marked Lead').toHaveText('Lead');
    await expect(first.getByTestId('editor-story-title'), 'the first story is story 1 of the draft').toHaveText(lead);
  },
);

// 303-DD-07 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-07 Another lead story.
// Given a draft open, when the editor taps Make lead on a story that is not the lead, then that story stands first
// with the mark Lead, the former lead stands second and the others keep their order.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { nextDate, openEditorDate, storiesOf, toDraft } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-07: Make lead on story 3 puts it first with Lead, the former lead second and story 2 third',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-07'] },
  async ({ page, request }) => {
    // Given: the next date's draft open, its three seeded titles in order
    seed('radarnik-edition', runMarker());
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    await toDraft(owner, date);
    const titles = (await storiesOf(owner, date)).map((story) => String(story.title));
    expect(titles, 'the seeded draft has three stories').toHaveLength(3);
    const edition = await openEditorDate(page, date);
    const stories = edition.getByTestId('editor-story');
    await expect(stories.getByTestId('editor-story-title'), 'first unmet step (303): the seeded order').toHaveText(titles);

    // When: the editor taps Make lead on story 3
    await stories.nth(2).getByTestId('editor-story-make-lead').click();

    // Then: story 3 first with Lead, the former lead second, the former story 2 third
    await expect(stories.getByTestId('editor-story-title'), 'first unmet step (303): the new order').toHaveText([titles[2], titles[0], titles[1]]);
    await expect(stories.first().getByTestId('editor-story-lead'), 'first unmet step (303): the Lead mark').toHaveText('Lead');
    await expect(edition.getByTestId('editor-story-lead'), 'one Lead mark only').toHaveCount(1);
  },
);

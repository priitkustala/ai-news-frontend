// 303-DD-17 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-17. Given a date whose
// 07:00 Europe/Tallinn has passed with its edition still a draft (the day before yesterday of the seed), when the
// editor opens the day list, then that date shows Not approved and the draft is unchanged.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { dayRow, editionOf, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-17: the draft of the day before yesterday reads Not approved in the day list and stays unchanged',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-17'] },
  async ({ page, request }) => {
    // Given: the seeded draft of the day before yesterday, its two titles read before
    seed('radarnik-edition', runMarker());
    const owner = { request, token: signInOwner() };
    const date = tallinnDate(-2);
    expect((await editionOf(owner, date)).status, 'the seeded edition of the day before yesterday is a draft').toBe('draft');
    const titles = (await storiesOf(owner, date)).map((story) => String(story.title));
    expect(titles, 'the seeded draft has two stories').toHaveLength(2);

    // When: the editor opens the day list
    await page.goto('/#editor');

    // Then: that date reads Not approved
    await expect(dayRow(page, date).getByTestId('editor-day-state'), 'first unmet step (303): Not approved').toHaveText('Not approved');

    // Then: the owner read shows the draft unchanged
    expect((await editionOf(owner, date)).status, 'the edition is still a draft').toBe('draft');
    expect((await storiesOf(owner, date)).map((story) => String(story.title)), 'its two seeded titles').toEqual(titles);
  },
);

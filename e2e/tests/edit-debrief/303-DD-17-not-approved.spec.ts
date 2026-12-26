// 303-DD-17 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-17. Given a date whose
// publish hour has passed with its edition still a draft (the day before yesterday of the seed), when the
// editor opens the day list, then that date shows its state and the draft is unchanged.
// Changed by priitkustala/ai-news#304 added scope, Decisions row 2125, point 1: a draft past its draft hour is published,
// so the draft of the day before yesterday now reads Published (it read Not approved before the added scope).
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the hours, the zone and the
// dates are read from the settings row (support/edition-settings.ts), and the page runs with them.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { hourText, useEditionSettings } from '../../support/edition-settings';
import { dayRow, editionOf, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-17: the draft of the day before yesterday reads Published in the day list and stays unchanged',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-17'] },
  async ({ page, request }) => {
    // Given: the seeded draft of the day before yesterday, its two titles read before
    seed('radarnik-edition', runMarker());
    const settings = await useEditionSettings(page);
    const owner = { request, token: signInOwner() };
    const date = tallinnDate(-2);
    expect((await editionOf(owner, date)).status, 'the seeded edition of the day before yesterday is a draft').toBe('draft');
    const titles = (await storiesOf(owner, date)).map((story) => String(story.title));
    expect(titles, 'the seeded draft has two stories').toHaveLength(2);

    // When: the editor opens the day list
    await page.goto('/#editor');

    // Then: that date reads Published, its draft hour passed (priitkustala/ai-news#304 added scope, point 1)
    await expect(dayRow(page, date).getByTestId('editor-day-state'), `published past its draft hour ${hourText(settings.draft_time)} (304 added scope)`).toHaveText('Published');

    // Then: the owner read shows the draft unchanged
    expect((await editionOf(owner, date)).status, 'the edition is still a draft').toBe('draft');
    expect((await storiesOf(owner, date)).map((story) => String(story.title)), 'its two seeded titles').toEqual(titles);
  },
);

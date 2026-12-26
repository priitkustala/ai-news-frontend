// 304-OC-1-b (scenario, @surface-app, project iphone): priitkustala/ai-news#304, the owner corrections of 2026-12-25
// (Decisions rows 2281 and 2284), criterion OC-1 The reader sees the three parts of every story: a part with no text
// shows no heading.
// Given the draft of yesterday of the seed debrief-noon (past its draft hour, so readers have it) with the Your move of
// story 2 set to an empty text by the owner, when a signed-out reader opens the Daily Debrief tab, then story 2 shows
// the headings What happened and Why it matters and neither a Your move heading nor its text, and story 1 shows all
// three headings.
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the zone and the hours are
// read from the settings row (support/edition-settings.ts), and the page runs with them.
import { test, expect } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { useEditionSettings } from '../../support/edition-settings';
import { editionOf, patchStory, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '304-OC-1-b: a story whose Your move is empty shows no Your move heading to a signed-out reader',
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@OC-1'] },
  async ({ page, request }) => {
    // Given: yesterday's draft of the run, story 2 with an empty Your move
    const run = runMarker();
    seed('debrief-noon', run);
    await useEditionSettings(page);
    const owner = { request, token: signInOwner() };
    const yesterday = tallinnDate(-1);
    expect((await editionOf(owner, yesterday)).status, 'yesterday holds a draft').toBe('draft');
    await patchStory(owner, yesterday, 2, { your_move: '' });
    const stories = await storiesOf(owner, yesterday);
    expect(stories.length, "yesterday's draft holds at least two stories").toBeGreaterThanOrEqual(2);
    expect(stories[1].your_move, 'story 2 holds an empty Your move').toBe('');

    // When: the signed-out reader opens the Daily Debrief tab
    await page.goto('/');
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();
    const shown = panel.getByTestId('briefing-story');
    await expect(shown.getByTestId('briefing-story-title'), "yesterday's stories in edition order").toHaveText(stories.map((story) => String(story.title)));

    // Then: story 2 has the headings What happened and Why it matters, and no Your move heading or text
    const second = shown.nth(1);
    await expect(second.getByTestId('briefing-story-heading'), 'first unmet step (304 OC-1): story 2 shows two headings').toHaveText(['What happened', 'Why it matters']);
    await expect(second.getByTestId('briefing-story-move'), 'story 2 shows no Your move').toHaveCount(0);

    // Then: story 1 has all three headings
    await expect(shown.first().getByTestId('briefing-story-heading'), 'story 1 shows the three headings in order').toHaveText(['What happened', 'Why it matters', 'Your move']);
  },
);

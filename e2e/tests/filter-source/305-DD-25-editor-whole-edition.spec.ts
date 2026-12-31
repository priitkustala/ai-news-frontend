// 305-DD-25 (scenario, @surface-app, project iphone): priitkustala/ai-news#305 (DDB-5), criterion DD-25 The editor
// page still shows the whole edition (criterion 6 of the item). Given today's approved edition after the publish hour
// whose three stories have three distinct sources, and the signed-in owner who switched the source of the lead story
// off in the Sources list of the Feed tab, when the owner opens the editor page at /#editor at today, then the three
// stories of the seed show in edition order, the lead first with its Lead mark. A guard: the editor is unchanged.
// Settlement D-1: the seed debrief-day, the four values of the settings row given to the page before its first
// navigation (support/edition-settings.ts), the three sources named from the Sources list and written to today's draft
// by the signed-in owner (patchStory), then approved (approveEdition).
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { useEditionSettings } from '../../support/edition-settings';
import { approveEdition, openEditorDate, patchStory, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';
import { openSources, optionNames, switchOff } from '../../support/source-filter';

test(
  '305-DD-25: with the source of the lead story off, the editor page shows the whole edition in edition order',
  { tag: ['@journey-filter-source', '@surface-app', '@story-305', '@DD-25'] },
  async ({ page, request }) => {
    test.setTimeout(120_000);
    // Given: today's draft with three sources named from the Sources list, approved
    seed('debrief-day', runMarker());
    await useEditionSettings(page);
    await page.goto('/');
    const list = await openSources(page);
    await expect
      .poll(async () => new Set(await optionNames(list)).size, { message: 'set-up: the Sources list names three distinct sources' })
      .toBeGreaterThanOrEqual(3);
    const options = [...new Set(await optionNames(list))];
    await list.getByTestId('source-filter-done').tap();
    const owner = { request, token: signInOwner() };
    const today = tallinnDate(0);
    const stories = await storiesOf(owner, today);
    expect(stories, "set-up: the three stories of today's draft").toHaveLength(3);
    const names = options.slice(0, stories.length);
    for (const [index, story] of stories.entries()) await patchStory(owner, today, Number(story.position), { source_name: names[index] });
    await approveEdition(owner, today);
    const titles = (await storiesOf(owner, today)).map((story) => String(story.title));
    expect(titles.length, 'set-up: the stories of the edition').toBeGreaterThan(0);

    // Given: the owner switches the source of the lead story off on the Feed tab
    await switchOff(page, names[0], 'Given');

    // When: the owner opens the editor page at today
    const edition = await openEditorDate(page, today);

    // Then: the three stories of the seed in edition order, the lead first with its Lead mark
    const shown = edition.getByTestId('editor-story');
    await expect(shown.getByTestId('editor-story-title'), 'Then: every story in edition order').toHaveText(titles);
    await expect(shown.first().getByTestId('editor-story-source'), 'Then: the lead shows its switched-off source').toHaveText(names[0]);
    await expect(shown.first().getByTestId('editor-story-lead'), 'Then: the Lead mark on the first story').toHaveCount(1);
  },
);

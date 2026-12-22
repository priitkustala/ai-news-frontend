// 303-FB (scenarios, @surface-app, project iphone): priitkustala/ai-news#303, Failure behaviour, the reorder and removal
// part of D-3 of the settlement (evaluation finding F-303-4 of round 2). Given a draft open, when a reorder ends on a
// refusal that changed no row after earlier position updates reached the data service, or a removal changes no row,
// then the page reads the edition again and shows what the store holds with one line of the error, never a claim
// that nothing was changed. The refusal is the data service's own answer to an update or delete that matched no row:
// the story is removed through the owner's data write of support/editions.ts before the request reaches it.
import { type Locator, type Page, type Route } from '@playwright/test';
import { test, expect } from '../../support/session';
import { signInOwner, type Row } from '../../support/data';
import { runMarker } from '../../support/env';
import { nextDate, openEditorDate, removeStory, storiesOf, toDraft, type Owner } from '../../support/editions';
import { seed } from '../../support/job';

// The route of test one must see the data requests: with the client's service worker in control, WebKit's requests
// bypass page.route (S-09 finding B2, as 214-AC-5).
test.use({ serviceWorkers: 'block' });

const NOTHING_CHANGED = 'nothing was changed';

function isRelation(url: URL, relation: string): boolean {
  return url.pathname.endsWith(`/rest/v1/${relation}`);
}

// The failure of the When of test one: the first two position updates reach the data service; before the third is
// let through, the story at position 2 is removed through the owner's data write, so the data service answers the
// third update as an update that matched no row. Returns the count of updates, the filter of the third and the
// outcome of the removal ('removed', or the message it failed with).
async function removeBeforeThirdUpdate(page: Page, owner: Owner, date: string) {
  let updates = 0;
  let third = '';
  let removal: Promise<string> = Promise.resolve('not attempted');
  await page.route((url) => isRelation(url, 'edition_stories'), async (route: Route) => {
    const request = route.request();
    if (request.method() !== 'PATCH') return route.continue();
    updates += 1;
    if (updates === 3) {
      third = String(new URL(request.url()).searchParams.get('id'));
      removal = removeStory(owner, date, 2).then(() => 'removed', (error: Error) => error.message);
      await removal;
    }
    return route.continue();
  });
  return { updates: () => updates, third: () => third, removal: () => removal };
}

// Given: the next date's draft (the seeded approved edition after toDraft, three stories A, B, C at positions 1, 2, 3)
// open in the editor.
async function draftOpen(page: Page, owner: Owner) {
  seed('radarnik-edition', runMarker());
  const date = nextDate();
  await toDraft(owner, date);
  const seeded = await storiesOf(owner, date);
  expect(seeded.map((story) => Number(story.position)), 'the seeded draft has stories at positions 1, 2, 3').toEqual([1, 2, 3]);
  const edition = await openEditorDate(page, date);
  await expect(edition.getByTestId('editor-story').getByTestId('editor-story-title'), 'the seeded order').toHaveText(seeded.map((story) => String(story.title)));
  return { date, edition, seeded };
}

// Then: the screen shows the stories the store holds, in its order and position by position, a Lead mark only if the
// store holds a story at position 1, and exactly one error line, which does not say that nothing was changed.
async function expectStoredWithOneLine(page: Page, edition: Locator, stored: Row[]) {
  expect(stored.length, 'the store holds stories after the failure').toBeGreaterThan(0);
  const stories = edition.getByTestId('editor-story');
  await expect(stories.getByTestId('editor-story-title'), 'first unmet step (303-FB): the order the store holds').toHaveText(stored.map((story) => String(story.title)));
  for (const [index, story] of stored.entries()) {
    await expect(stories.nth(index), `first unmet step (303-FB): story ${index + 1} at its stored position ${story.position}`).toHaveAttribute('data-position', String(story.position));
  }
  const leads = stored.filter((story) => Number(story.position) === 1).length;
  await expect(edition.getByTestId('editor-story-lead'), 'first unmet step (303-FB): a Lead mark only for a stored position 1').toHaveCount(leads);
  const errors = page.getByRole('alert');
  await expect(errors, 'first unmet step (303-FB): exactly one error line').toHaveCount(1);
  await expect(errors.first(), 'the error line has its text').not.toHaveText('');
  await expect(errors.first(), 'first unmet step (303-FB): the line does not say nothing was changed').not.toContainText(NOTHING_CHANGED, { ignoreCase: true });
}

test(
  '303-FB-3: Make lead ending on a refusal that changed no row after two updates shows the order the store holds and one line, not that nothing was changed',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@FB'] },
  async ({ page, request }) => {
    // Given: the next date's draft open, stories A, B, C at positions 1, 2, 3
    const owner = { request, token: signInOwner() };
    const { date, edition, seeded } = await draftOpen(page, owner);
    const route = await removeBeforeThirdUpdate(page, owner, date);

    // When: the owner presses Make lead on story C; the first two position updates reach the data service, story B is
    // removed before the third, so the data service answers the third update with no row changed
    await edition.getByTestId('editor-story').nth(2).getByTestId('editor-story-make-lead').click();
    await expect.poll(route.updates, { message: 'the third position update reached the route' }).toBe(3);
    expect(route.third(), 'the third update is the one of story B').toBe(`eq.${seeded[1].id}`);
    expect(await route.removal(), 'story B was removed through the owner data write before the third update').toBe('removed');
    await expect(page.getByRole('alert'), 'one error line').toHaveCount(1);

    // Then: the screen shows what the store holds, with exactly one error line that does not say nothing was changed
    const stored = await storiesOf(owner, date);
    expect(route.updates(), 'no update after the refused one').toBe(3);
    await expectStoredWithOneLine(page, edition, stored);
  },
);

test(
  '303-FB-4: Remove of a story that is no longer stored shows what the store holds and one line, not that nothing was changed',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@FB'] },
  async ({ page, request }) => {
    // Given: the next date's draft open, stories A, B, C at positions 1, 2, 3; story B already removed through the
    // owner data write, still on the screen
    const owner = { request, token: signInOwner() };
    const { date, edition, seeded } = await draftOpen(page, owner);
    await removeStory(owner, date, 2);
    const story = edition.getByTestId('editor-story').nth(1);
    await expect(story.getByTestId('editor-story-title'), 'story B is on the screen').toHaveText(String(seeded[1].title));

    // When: the owner presses Remove on story B; the data service answers the delete with no row changed
    await story.getByTestId('editor-story-remove').click();
    await expect(page.getByRole('alert'), 'one error line').toHaveCount(1);

    // Then: the screen shows what the store holds, with exactly one error line that does not say nothing was changed
    const stored = await storiesOf(owner, date);
    expect(stored.map((row) => String(row.title)), 'the store holds stories A and C').toEqual([String(seeded[0].title), String(seeded[2].title)]);
    await expectStoredWithOneLine(page, edition, stored);
  },
);

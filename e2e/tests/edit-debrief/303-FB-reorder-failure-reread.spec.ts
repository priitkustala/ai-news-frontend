// 303-FB (scenarios, @surface-app, project iphone): priitkustala/ai-news#303, Failure behaviour, the reorder part of
// D-3 of the settlement (evaluation finding F-303-1 of round 1). Given a draft open, when Make lead fails at the
// network after earlier position updates reached the data service, then the page reads the edition again and shows
// what the store holds with one line of the error, never a claim that nothing was changed; when that read fails too,
// one line says the order could not be confirmed.
import { type Page, type Route } from '@playwright/test';
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { nextDate, openEditorDate, storiesOf, toDraft, type Owner } from '../../support/editions';
import { seed } from '../../support/job';

// The refusing route must see the data requests: with the client's service worker in control, WebKit's requests
// bypass page.route (S-09 finding B2, as 214-AC-5).
test.use({ serviceWorkers: 'block' });

const NOTHING_CHANGED = 'nothing was changed';

function isRelation(url: URL, relation: string): boolean {
  return url.pathname.endsWith(`/rest/v1/${relation}`);
}

// The failure of the When: the first two position updates of the stories reach the data service and the third is
// aborted at the network; reads pass until the failure, and after it as well unless failReread is set, when every
// read of editions or edition_stories is aborted. Returns the count of updates the route saw.
async function failThirdUpdate(page: Page, failReread: boolean): Promise<{ updates: () => number; rereadsAborted: () => number }> {
  let updates = 0;
  let aborted = 0;
  await page.route((url) => isRelation(url, 'edition_stories') || isRelation(url, 'editions'), async (route: Route) => {
    const request = route.request();
    if (request.method() === 'PATCH' && isRelation(new URL(request.url()), 'edition_stories')) {
      updates += 1;
      return updates === 3 ? route.abort('failed') : route.continue();
    }
    if (failReread && updates >= 3 && request.method() === 'GET') {
      aborted += 1;
      return route.abort('failed');
    }
    return route.continue();
  });
  return { updates: () => updates, rereadsAborted: () => aborted };
}

// Given: the next date's draft (the seeded approved edition after toDraft, three stories) open in the editor.
async function draftOpen(page: Page, owner: Owner) {
  seed('radarnik-edition', runMarker());
  const date = nextDate();
  await toDraft(owner, date);
  const titles = (await storiesOf(owner, date)).map((story) => String(story.title));
  expect(titles, 'the seeded draft has three stories').toHaveLength(3);
  const edition = await openEditorDate(page, date);
  await expect(edition.getByTestId('editor-story').getByTestId('editor-story-title'), 'the seeded order').toHaveText(titles);
  return { date, edition };
}

test(
  '303-FB-1: Make lead failing at the network after two updates shows the order the store holds and one line, not that nothing was changed',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@FB'] },
  async ({ page, request }) => {
    // Given: the next date's draft open, three stories
    const owner = { request, token: signInOwner() };
    const { date, edition } = await draftOpen(page, owner);
    const route = await failThirdUpdate(page, false);

    // When: the owner taps Make lead on story 3; the first two position updates reach the data service, the third
    // fails at the network
    await edition.getByTestId('editor-story').nth(2).getByTestId('editor-story-make-lead').click();
    await expect.poll(route.updates, { message: 'the third position update reached the failing route' }).toBe(3);
    const errors = page.getByRole('alert');
    await expect(errors, 'one error line').toHaveCount(1);

    // Then: the screen shows the stories in the order the store holds, position by position
    const stored = await storiesOf(owner, date);
    expect(stored, 'the store holds the three stories').toHaveLength(3);
    expect(route.updates(), 'no update after the failed one').toBe(3);
    const stories = edition.getByTestId('editor-story');
    await expect(stories.getByTestId('editor-story-title'), 'first unmet step (303-FB): the order the store holds').toHaveText(stored.map((story) => String(story.title)));
    const positions = stored.map((story) => String(story.position));
    for (const [index, position] of positions.entries()) {
      await expect(stories.nth(index), `first unmet step (303-FB): story ${index + 1} at its stored position ${position}`).toHaveAttribute('data-position', position);
    }

    // Then: a Lead mark only if the store holds a story at position 1
    const leads = stored.filter((story) => Number(story.position) === 1).length;
    await expect(edition.getByTestId('editor-story-lead'), 'first unmet step (303-FB): a Lead mark only for a stored position 1').toHaveCount(leads);

    // Then: exactly one error line, which does not say that nothing was changed
    await expect(errors, 'first unmet step (303-FB): exactly one error line').toHaveCount(1);
    await expect(errors.first(), 'the error line has its text').not.toHaveText('');
    await expect(errors.first(), 'first unmet step (303-FB): the line does not say nothing was changed').not.toContainText(NOTHING_CHANGED, { ignoreCase: true });
  },
);

test(
  '303-FB-2: Make lead failing at the network and the read after it failing too says the order could not be confirmed',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@FB'] },
  async ({ page, request }) => {
    // Given: the next date's draft open, three stories
    const owner = { request, token: signInOwner() };
    const { edition } = await draftOpen(page, owner);
    const route = await failThirdUpdate(page, true);

    // When: the owner taps Make lead on story 3; the third position update fails at the network, and so does the
    // next read of the edition
    await edition.getByTestId('editor-story').nth(2).getByTestId('editor-story-make-lead').click();
    await expect.poll(route.updates, { message: 'the third position update reached the failing route' }).toBe(3);

    // Then: one error line that says the order could not be confirmed
    const errors = page.getByRole('alert');
    await expect(errors.first(), 'first unmet step (303-FB): the line says the order could not be confirmed').toContainText('The order could not be confirmed', { timeout: 15_000 });
    await expect(errors, 'first unmet step (303-FB): one error line').toHaveCount(1);
    expect(route.rereadsAborted(), 'the read after the failure reached the failing route').toBeGreaterThan(0);

    // Then: no text on the screen says that nothing was changed
    const text = await page.locator('body').innerText();
    expect(text.length, 'the screen has text').toBeGreaterThan(0);
    expect(text.toLowerCase(), 'first unmet step (303-FB): no text says nothing was changed').not.toContain(NOTHING_CHANGED);
  },
);

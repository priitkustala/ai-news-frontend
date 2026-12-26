// 303-DD-08 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-08 Only the owner may write
// (screen side). Given a reader signed in with an account that is not the owner's (the persona second-user), or signed
// out, when the reader opens the address of the editor page, then the page shows nothing of the drafts: no
// editor-story and no draft text. The owner's page at the same address showing the draft first is the control that
// makes the never-shown checks fail when nothing could have been shown (code-quality rule 4).
import { test, expect, devices, type Browser, type Page } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { nextDate, openEditorDate, signInPersona, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

// A page of a new browser context, with a persona's saved sign-in or none (a visitor).
async function pageOf(browser: Browser, storageState?: string): Promise<Page> {
  const { defaultBrowserType: _engine, ...device } = devices['iPhone 15'];
  void _engine;
  const context = await browser.newContext({ ...device, baseURL: test.info().project.use.baseURL, storageState });
  return context.newPage();
}

// The reader at /#editor once the page has settled: no editor-story and none of the titles in the page text.
async function showsNoDraft(page: Page, titles: string[], who: string): Promise<void> {
  await useEditionSettings(page);
  await page.goto('/#editor');
  const drawn = page.getByTestId('app-name').or(page.getByTestId('editor-days')).filter({ visible: true });
  await expect(drawn.first(), `${who}: the page draws`).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('editor-story'), `${who}: no editor-story`).toHaveCount(0);
  const text = await page.locator('body').innerText();
  for (const title of titles) expect(text, `${who}: no draft text`).not.toContain(title);
}

test(
  '303-DD-08: a visitor and the persona second-user at /#editor see nothing of the drafts',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-08'] },
  async ({ browser, request }) => {
    test.setTimeout(120_000);
    // Given: the seeded draft of the day before yesterday and the approved edition of the next date
    seed('radarnik-edition', runMarker());
    const owner = { request, token: signInOwner() };
    const date = tallinnDate(-2);
    const titles = [...(await storiesOf(owner, date)), ...(await storiesOf(owner, nextDate()))].map((story) => String(story.title));
    expect(titles, 'the seeded titles of the draft and of the next date').toHaveLength(5);

    // Control: the owner's page at the address shows the draft
    const ownerFile = test.info().outputPath('owner-state.json');
    signInPersona('owner', ownerFile);
    const ownerPage = await pageOf(browser, ownerFile);
    const edition = await openEditorDate(ownerPage, date);
    await expect(edition.getByTestId('editor-story'), 'first unmet step (303): the owner sees the draft').toHaveCount(2);
    await ownerPage.context().close();

    // When and Then: a visitor at the address
    const visitor = await pageOf(browser);
    await showsNoDraft(visitor, titles, 'the visitor');
    await visitor.context().close();

    // When and Then: the persona second-user, signed in by the same sign-in command, at the address
    const readerFile = test.info().outputPath('second-user-state.json');
    signInPersona('second-user', readerFile);
    const reader = await pageOf(browser, readerFile);
    await showsNoDraft(reader, titles, 'second-user');
    await reader.context().close();
  },
);

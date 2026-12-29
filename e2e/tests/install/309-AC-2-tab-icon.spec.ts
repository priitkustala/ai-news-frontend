// AC-2 (scenario, @surface-app, project iphone): priitkustala/ai-news#309 (RLG-2), criterion 2 (C5).
// Given a reader on the iPhone in a Safari tab, signed in or not, when the tab shows, then its title reads
// Radarnik and the page names the square mark as its icon: exactly one link rel icon, whose address is
// /apple-touch-icon.png, answering 200 as image/png. The server sends the same static page to a visitor and to a
// signed-in reader (the session lives in the browser, not in the page), so one reading of the page covers both.
// The look in a real Safari tab is the owner phone test of the release item.
import { test, expect } from '@playwright/test';

test(
  '309-AC-2: the tab is titled Radarnik and its one icon is the square mark',
  { tag: ['@journey-install', '@surface-app', '@story-309'] },
  async ({ request }) => {
    // Given: the built client served on localhost
    // When: the tab reads the page head
    const page = await request.get('/');
    expect(page.status(), 'the page loads').toBe(200);
    const html = await page.text();

    // Then: the tab title reads Radarnik
    expect(html.match(/<title>([^<]*)<\/title>/i)?.[1], 'the page title').toBe('Radarnik');

    // And: exactly one link whose rel is icon, naming /apple-touch-icon.png
    const tags = html.match(/<link\b[^>]*>/gi) ?? [];
    expect(tags.length, 'the page head holds links').toBeGreaterThan(0);
    const icons = tags.filter((tag) => /\brel=[\x22\x27]icon[\x22\x27]/i.test(tag));
    expect(icons, 'first unmet step (309): the count of icon links').toHaveLength(1);
    const href = icons[0].match(/\bhref=[\x22\x27]([^\x22\x27]+)[\x22\x27]/i)?.[1];
    expect(href, 'the address of the tab icon').toBe('/apple-touch-icon.png');

    // And: that address answers 200 as image/png
    const icon = await request.get(href as string);
    expect(icon.status(), 'the tab icon answers').toBe(200);
    expect(icon.headers()['content-type'], 'the tab icon content type').toMatch(/^image\/png/);
  },
);

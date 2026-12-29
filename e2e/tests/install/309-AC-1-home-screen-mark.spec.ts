// AC-1 (scenario, @surface-app, project iphone): priitkustala/ai-news#309 (RLG-2), criterion 1 (C4).
// Given a reader on the iPhone who adds the app to the Home Screen, when the Home Screen shows, then the icon is
// the square mark of the official logo set on white, labelled Radarnik: the apple-touch-icon link and the one
// manifest icon name one address answering 200 as image/png, the SHA-256 of its body is the owner-given square
// picture's, and the meta apple-mobile-web-app-title reads Radarnik. The look on the real Home Screen is the
// owner phone test of the release item.
import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { fetchManifest } from '../../support/platform';

const SQUARE_MARK_SHA256 = '8d40f0350769f497c8cb07e076ce026038c7ac71534b4fe6c036fb612757c467';

test(
  '309-AC-1: the Home Screen icon is the square Radarnik mark, labelled Radarnik',
  { tag: ['@journey-install', '@surface-app', '@story-309'] },
  async ({ request }) => {
    // Given: the built client served on localhost
    const html = await (await request.get('/')).text();

    // When: the Home Screen reads the touch icon link, the manifest icon and the Home Screen title
    const tags = html.match(/<link\b[^>]*>/gi) ?? [];
    const link = tags.find((tag) => /\brel=[\x22\x27]?apple-touch-icon[\x22\x27]?/i.test(tag));
    const href = link?.match(/\bhref=[\x22\x27]([^\x22\x27]+)[\x22\x27]/i)?.[1];
    const manifest = await fetchManifest(request);
    const listed = manifest.body?.icons;
    expect(manifest.status, 'the manifest is served').toBe(200);
    expect(Array.isArray(listed), 'the manifest lists its icons').toBe(true);
    const icons = listed as Array<{ src?: unknown }>;

    // Then: the touch icon link and the one manifest icon name the same address
    expect(href, 'the page head links an Apple touch icon').toBeTruthy();
    expect(icons, 'the manifest lists exactly one icon').toHaveLength(1);
    expect(icons[0].src, 'the manifest icon and the touch icon are one address').toBe(href);

    // And: it answers 200 as image/png, and its body is the owner-given square picture
    const icon = await request.get(href as string);
    expect(icon.status(), 'the icon answers').toBe(200);
    expect(icon.headers()['content-type'], 'the icon content type').toMatch(/^image\/png/);
    const sha256 = createHash('sha256').update(await icon.body()).digest('hex');
    expect(sha256, 'first unmet step (309): the SHA-256 of the square mark').toBe(SQUARE_MARK_SHA256);

    // And: the Home Screen title stays Radarnik
    const title = html.match(/<meta\b[^>]*\bname=[\x22\x27]apple-mobile-web-app-title[\x22\x27][^>]*>/i)?.[0];
    expect(title, 'the page head holds the Home Screen title').toBeTruthy();
    expect(title?.match(/\bcontent=[\x22\x27]([^\x22\x27]*)[\x22\x27]/i)?.[1], 'the Home Screen title').toBe('Radarnik');
  },
);

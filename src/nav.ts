// The tab bar of priitkustala/ai-news#51 (S-16), drawn after the approved artboard 13
// (design/ai-news-app/v1): Feed, Daily Debrief (priitkustala/ai-news#214, the calendar icon of the v1 set) and
// Bookmarks, fixed at the bottom of the viewport, each tab at least 64 by 48, the selected one bold and blue with
// aria-current page. A tap selects a tab in place: no history entry and no routing, so a reload starts on the Feed
// tab. From 768 px the bar sits at the top of the window, the width of the column
// (priitkustala/ai-news-frontend#70). The Bookmarks tab stands in the bar only on a signed-in screen
// (priitkustala/ai-news#214, Owner question 1 of the settlement, option 1).
import { BOOKMARK } from './bookmarks/control.js';
import { el, icon } from './dom.js';

export type Tab = 'feed' | 'briefing' | 'bookmarks';

const FEED = 'M4 6h16M4 12h16M4 18h10';
const CALENDAR = 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4';
const TAB =
  'flex min-h-12 min-w-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs text-[#545A66] aria-[current=page]:font-bold aria-[current=page]:text-[#1F4FD1] md:flex-row md:gap-2 md:text-sm';

// The Bookmarks link of each bar, which showBookmarks puts in or takes out.
const bookmarksLinks = new WeakMap<HTMLElement, HTMLElement>();

// Marks tab as the selected one.
export function markTab(bar: HTMLElement, tab: Tab): void {
  for (const link of bar.querySelectorAll<HTMLElement>('a[data-tab]')) {
    if (link.dataset.tab === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

// Puts the Bookmarks link last in the bar for a signed-in screen (shown true), or takes it out for a visitor's.
export function showBookmarks(bar: HTMLElement, shown: boolean): void {
  const link = bookmarksLinks.get(bar);
  if (!link) return;
  if (shown) bar.append(link);
  else link.remove();
}

export function tabBar(select: (tab: Tab) => void): HTMLElement {
  const link = (tab: Tab, path: string, name: string) => {
    const node = el('a', { class: TAB, href: `#${tab}`, 'data-tab': tab, 'data-testid': `nav-${tab}` }, icon(22, path), name);
    node.addEventListener('click', (event) => {
      event.preventDefault();
      markTab(bar, tab);
      select(tab);
    });
    return node;
  };
  const bar = el('nav', {
    class: 'fixed bottom-0 left-1/2 z-20 flex w-full max-w-[393px] -translate-x-1/2 border-t border-[#D9DCE1] bg-white px-2 pt-1 pb-[22px] md:sticky md:top-0 md:bottom-auto md:left-auto md:order-first md:mx-auto md:max-w-2xl md:translate-x-0 md:border-t-0 md:border-b md:pt-0 md:pb-0 lg:max-w-5xl',
    'aria-label': 'Screens',
  });
  const bookmarks = link('bookmarks', BOOKMARK, 'Bookmarks');
  bookmarksLinks.set(bar, bookmarks);
  bar.append(link('feed', FEED, 'Feed'), link('briefing', CALENDAR, 'Daily Debrief'), bookmarks);
  markTab(bar, 'feed');
  return bar;
}

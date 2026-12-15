// Google Analytics through the Firebase SDK (priitkustala/ai-news#260): page views only, as the SDK
// collects them by itself. It starts only with the web configuration a build carried (src/config
// gives it, app.ts passes it in); scripts/build.mjs then puts the two SDK browser files in /vendor.
import type { FirebaseOptions } from 'firebase/app';

export interface AnalyticsSdk {
  initializeApp: typeof import('firebase/app').initializeApp;
  getAnalytics: typeof import('firebase/analytics').getAnalytics;
}

// Addresses of the copies in dist/vendor; tsc cannot resolve them, so they are imported through
// constants and typed as the package's own modules.
const APP_FILE = '/vendor/firebase-app.js';
const ANALYTICS_FILE = '/vendor/firebase-analytics.js';

async function loadSdk(): Promise<AnalyticsSdk> {
  const [app, analytics] = await Promise.all([
    import(APP_FILE) as Promise<typeof import('firebase/app')>,
    import(ANALYTICS_FILE) as Promise<typeof import('firebase/analytics')>,
  ]);
  return { initializeApp: app.initializeApp, getAnalytics: analytics.getAnalytics };
}

export async function startAnalytics(
  options: FirebaseOptions | null,
  load: () => Promise<AnalyticsSdk> = loadSdk,
): Promise<void> {
  if (options === null) return;
  try {
    const { initializeApp, getAnalytics } = await load();
    getAnalytics(initializeApp(options));
  } catch (error) {
    // By design the app goes on without analytics: the cause is logged and nothing is thrown.
    console.error('analytics did not start', error instanceof Error ? error.message : String(error));
  }
}

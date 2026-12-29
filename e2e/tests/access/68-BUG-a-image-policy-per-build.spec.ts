// 68-BUG-a (scenario, @surface-app, project iphone): bug 68 (priitkustala/ai-news-frontend#68, IP-1), row 68-BUG-a.
// Source: the regression contract (ai-news-team-context rules/regression-contract.md), Test integrity 2:
// a bug is reproduced by a scenario that fails before the fix.
// Given the client built for a target (hosted, the staging form, or the local test stack), when the build writes
// dist/index.html, then the img-src of its Content-Security-Policy is 'self' only, and only the local test stack's
// build adds the image hosts of src/config/images.ts. Each row rebuilds dist/ with the environment as it is at its
// end, also when an assertion fails (AC-4). Nothing is printed: dist/config.js holds the publishable key.
import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildWithKeyB } from '../../support/client-build';
import { builtClientDir, repositoryRoot, requireEnv } from '../../support/env';

// priitkustala/ai-news#300: no trace for these tests: a test types a sign-in, so its trace would hold it.
test.use({ trace: 'off' });

const SELF = "img-src 'self'";

// scripts/build.mjs with the environment as it is and these overrides; a name given as undefined is deleted.
function buildWith(overrides: Record<string, string | undefined>, label: string): void {
  const env = { ...process.env };
  for (const [name, value] of Object.entries(overrides)) {
    if (value === undefined) delete env[name];
    else env[name] = value;
  }
  const result = spawnSync('node', ['scripts/build.mjs'], { cwd: repositoryRoot(), env, encoding: 'utf8', timeout: 120_000 });
  if (result.error || result.status !== 0) {
    throw new Error(`The build ${label} failed (exit ${result.status}): ${String(result.stderr).slice(0, 500)}`);
  }
}

// The content of the one Content-Security-Policy meta element of dist/index.html.
function pagePolicy(): string {
  const html = fs.readFileSync(path.join(builtClientDir(), 'index.html'), 'utf8');
  const metas = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*\/?>/gi)];
  expect(metas, 'Content-Security-Policy meta elements of dist/index.html').toHaveLength(1);
  return metas[0][1];
}

test(
  "68-BUG-a AC-1: the hosted build writes img-src 'self' only",
  { tag: ['@journey-access', '@surface-app', '@bug-68'] },
  async ({}) => {
    try {
      // Given: the client built for the hosted target; When: the build writes dist/index.html
      buildWith({ AI_NEWS_BUILD_TARGET: 'hosted', SUPABASE_URL: 'https://hosted.invalid' }, 'for the hosted target');

      // Then: the img-src of its policy is 'self' only
      expect(pagePolicy()).toBe(SELF);
    } finally {
      buildWithKeyB();
    }
  },
);

test(
  "68-BUG-a AC-2: the staging build (default target, 127.0.0.1) writes img-src 'self' only",
  { tag: ['@journey-access', '@surface-app', '@bug-68'] },
  async ({}) => {
    try {
      // Given: the client built in the staging form; When: the build writes dist/index.html
      buildWith({ AI_NEWS_BUILD_TARGET: undefined, SUPABASE_URL: 'http://127.0.0.1:8000' }, 'in the staging form');

      // Then: the img-src of its policy is 'self' only
      expect(pagePolicy()).toBe(SELF);
    } finally {
      buildWithKeyB();
    }
  },
);

test(
  "68-BUG-a AC-3: the local test stack's build keeps 'self' and the image hosts of src/config/images.ts",
  { tag: ['@journey-access', '@surface-app', '@bug-68'] },
  async ({}) => {
    // Precondition: the box builds for the local test stack
    expect(new URL(requireEnv('SUPABASE_URL', 'the interface address the box builds with')).hostname).toBe('ai-news-api');
    try {
      // Given: the client built with the box's own environment; When: the build writes dist/index.html
      buildWithKeyB();
      const { imageHosts } = (await import(pathToFileURL(path.join(builtClientDir(), 'config', 'images.js')).href)) as { imageHosts: string[] };
      expect(imageHosts, 'the image hosts of src/config/images.ts').not.toHaveLength(0);

      // Then: the img-src of its policy is 'self' followed by exactly those hosts
      expect(pagePolicy()).toBe([SELF, ...imageHosts].join(' '));
    } finally {
      buildWithKeyB();
    }
  },
);

test(
  "68-BUG-a AC-4: dist/ is the box's own build again after the rows",
  { tag: ['@journey-access', '@surface-app', '@bug-68'] },
  async ({}) => {
    // Given: the rows above ran; Then: dist/config.js holds the environment's address (a boolean only) ...
    const supabaseUrl = requireEnv('SUPABASE_URL', 'the interface address the box builds with');
    expect(fs.readFileSync(path.join(builtClientDir(), 'config.js'), 'utf8').includes(JSON.stringify(supabaseUrl)), 'dist/config.js holds the SUPABASE_URL of the environment').toBe(true);

    // ... and the policy is the local test stack's, as in AC-3
    const { imageHosts } = (await import(pathToFileURL(path.join(builtClientDir(), 'config', 'images.js')).href)) as { imageHosts: string[] };
    expect(imageHosts, 'the image hosts of src/config/images.ts').not.toHaveLength(0);
    expect(pagePolicy()).toBe([SELF, ...imageHosts].join(' '));
  },
);

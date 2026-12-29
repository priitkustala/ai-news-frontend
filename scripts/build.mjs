// Last step of `npm run build` (after tsc and the Tailwind CSS build): copies public/ and the
// Supabase browser module into dist/ and writes dist/config.js with the local interface
// address and the local publishable key (priitkustala/ai-news#40). Both are read from the
// environment or the git-ignored .env.local at the repository root; the build refuses a
// secret key and an address outside the local stack, so only local values reach the client;
// the client reads config.js only through src/config, which refuses a non-publishable key (#43).
// With AI_NEWS_BUILD_TARGET=hosted (the release workflow, priitkustala/ai-news#56) SUPABASE_URL must be
// an https address of any host and the build line prints no address; absent or local keeps the local checks.
// It also fills the Content-Security-Policy img-src of index.html: the image hosts of src/config/images.ts,
// as tsc compiled it (priitkustala/ai-news#46, S-09 plan step 4), are written only for the local test
// stack (SUPABASE_URL host IMAGE_POLICY_HOST); every other build writes img-src 'self' only
// (priitkustala/ai-news-frontend#68). It
// writes into dist/sw.js the list of the files its install stores for offline reading and the
// cache name made from their content (priitkustala/ai-news-frontend#4, S-19).
// FIREBASE_WEB_CONFIG, the Firebase web configuration as one line of JSON, switches on Google Analytics:
// config.js gets it as analytics and dist/vendor the two SDK browser files (priitkustala/ai-news#260).
// Without it the build carries no analytics: no key, no Firebase file.
// The four settings of the debrief day (priitkustala/ai-news#304, Decisions rows 2321 and 2345) go into config.js
// beside the other keys, each from EDITION_DEFAULTS unless its environment variable of the build is set.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The settings of the debrief day, named once here: the column defaults of the settings row of ai-news-backend
// (db/migrations/0027_debrief_settings.sql). No visitor reads that row, so the app keeps this copy (owner answer of
// 2026-12-26, Decisions row 2345), and the scenario 304-CFG-3 fails when the two copies differ. A change of a value is
// a new backend migration and the same change here, or the variable of the build. src/config checks each value.
const EDITION_DEFAULTS = { publish_time: '07:00:00', draft_time: '12:00:00', time_zone: 'Europe/Tallinn', word_limit: 400 };
const EDITION_VARIABLES = { publish_time: 'EDITION_PUBLISH_TIME', draft_time: 'EDITION_DRAFT_TIME', time_zone: 'EDITION_TIME_ZONE', word_limit: 'EDITION_WORD_LIMIT' };
// The host of the local test stack's interface, the one host whose build writes the image hosts into img-src (#68).
const IMAGE_POLICY_HOST = 'ai-news-api';
// The hosts of SUPABASE_URL a local build accepts: the local stack only (#40).
const LOCAL_STACK_HOSTS = [IMAGE_POLICY_HOST, 'localhost', '127.0.0.1'];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const localEnv = path.join(root, '.env.local');
if (fs.existsSync(localEnv)) process.loadEnvFile(localEnv);

function fail(message) {
  console.error(`build: ${message}`);
  process.exit(1);
}

const supabaseUrl = process.env.SUPABASE_URL ?? '';
const publishableKey = process.env.PUBLISHABLE_KEY ?? '';
if (!supabaseUrl) fail('SUPABASE_URL is not set (the local interface address; see e2e/README.md, Variables).');
if (!publishableKey) fail('PUBLISHABLE_KEY is not set (the local publishable key; see e2e/README.md, Variables).');
if (!publishableKey.startsWith('sb_publishable_')) fail('PUBLISHABLE_KEY is not a publishable key; nothing else may enter the client.');
const target = process.env.AI_NEWS_BUILD_TARGET || 'local';
if (!['local', 'hosted'].includes(target)) fail(`AI_NEWS_BUILD_TARGET ${target} is not one of local or hosted.`);
if (target === 'hosted') {
  if (!URL.canParse(supabaseUrl) || new URL(supabaseUrl).protocol !== 'https:') {
    fail('SUPABASE_URL is not an https address; the hosted build needs the hosted interface over https.');
  }
} else {
  const host = new URL(supabaseUrl).hostname;
  if (!LOCAL_STACK_HOSTS.includes(host)) {
    fail(`SUPABASE_URL host ${host} is not the local stack; this build is for the local test environment only.`);
  }
}

// The Firebase web configuration of FIREBASE_WEB_CONFIG (#260), read once here: blank text is no
// analytics; anything else is JSON with the seven fields as non-empty strings. No value is printed.
const ANALYTICS_FIELDS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId'];
function analyticsConfig(text) {
  if (!text?.trim()) return undefined;
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    // The parser's message quotes the text it read, so it is not printed: the field names only.
    fail('FIREBASE_WEB_CONFIG is not JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) fail('FIREBASE_WEB_CONFIG is not a JSON object.');
  const config = {};
  for (const field of ANALYTICS_FIELDS) {
    if (typeof parsed[field] !== 'string' || parsed[field].trim() === '') {
      fail(`FIREBASE_WEB_CONFIG has no ${field} (a non-empty string).`);
    }
    config[field] = parsed[field];
  }
  return config;
}

// The two SDK browser files of the package firebase in dist/vendor when analytics is wanted, else
// neither (a leftover of an earlier build is removed). firebase-analytics.js imports firebase-app.js
// from the Google file host; that one import is pointed at the copy beside it.
const ANALYTICS_SDK = ['firebase-app.js', 'firebase-analytics.js'];
function writeAnalyticsSdk(wanted) {
  const vendor = path.join(dist, 'vendor');
  if (!wanted) {
    for (const file of ANALYTICS_SDK) fs.rmSync(path.join(vendor, file), { force: true });
    return;
  }
  const sdk = path.join(root, 'node_modules', 'firebase');
  fs.copyFileSync(path.join(sdk, 'firebase-app.js'), path.join(vendor, 'firebase-app.js'));
  const text = fs.readFileSync(path.join(sdk, 'firebase-analytics.js'), 'utf8');
  const imports = text.match(/from\s*"https:\/\/www\.gstatic\.com\/firebasejs\/[^"/]+\/firebase-app\.js"/g) ?? [];
  if (imports.length !== 1) {
    fail(`node_modules/firebase/firebase-analytics.js has ${imports.length} imports of firebase-app.js from the Google file host, not one.`);
  }
  fs.writeFileSync(path.join(vendor, 'firebase-analytics.js'), text.replace(imports[0], 'from"./firebase-app.js"'));
}

const analytics = analyticsConfig(process.env.FIREBASE_WEB_CONFIG);

const edition = Object.fromEntries(
  Object.entries(EDITION_DEFAULTS).map(([key, value]) => {
    const set = process.env[EDITION_VARIABLES[key]]?.trim();
    if (!set) return [key, value];
    return [key, typeof value === 'number' ? Number(set) : set];
  }),
);

fs.cpSync(path.join(root, 'public'), dist, { recursive: true });
fs.mkdirSync(path.join(dist, 'vendor'), { recursive: true });
fs.copyFileSync(
  path.join(root, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js'),
  path.join(dist, 'vendor', 'supabase.js'),
);
writeAnalyticsSdk(analytics !== undefined);
// JSON.stringify leaves analytics out when it is undefined.
fs.writeFileSync(
  path.join(dist, 'config.js'),
  `window.AI_NEWS_CONFIG = ${JSON.stringify({ supabaseUrl, publishableKey, analytics, ...edition })};\n`,
);
// img-src 'self' plus the image hosts, written only for the local test stack (#68); each must be an
// http or https origin, nothing else.
const { imageHosts } = await import(pathToFileURL(path.join(dist, 'config', 'images.js')).href);
const writtenHosts = new URL(supabaseUrl).hostname === IMAGE_POLICY_HOST ? imageHosts : [];
for (const host of imageHosts) {
  const url = URL.canParse(host) ? new URL(host) : null;
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.origin !== host) {
    fail(`image host ${host} in src/config/images.ts is not an http or https origin.`);
  }
}
const imgSrc = ["'self'", ...writtenHosts].join(' ');
const indexFile = path.join(dist, 'index.html');
const index = fs.readFileSync(indexFile, 'utf8');
if (!index.includes("'self' {{IMAGE_HOSTS}}")) fail("public/index.html has no 'self' {{IMAGE_HOSTS}} in its Content-Security-Policy.");
fs.writeFileSync(indexFile, index.replace("'self' {{IMAGE_HOSTS}}", imgSrc));

// The service worker's shell: every file of dist/ but sw.js itself, "/" for index.html, in a
// cache named ai-news-shell- and the first 12 characters of the SHA-256 of their bytes.
const swFile = path.join(dist, 'sw.js');
const sw = fs.readFileSync(swFile, 'utf8');
if (!sw.includes("'{{SHELL_CACHE}}'") || !sw.includes('{{SHELL_FILES}}')) {
  fail('public/sw.js has no {{SHELL_CACHE}} or {{SHELL_FILES}}.');
}
const shellFiles = fs
  .readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(dist, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .filter((file) => file !== 'sw.js')
  .sort();
const digest = crypto.createHash('sha256');
for (const file of shellFiles) digest.update(fs.readFileSync(path.join(dist, file)));
const shellCache = `ai-news-shell-${digest.digest('hex').slice(0, 12)}`;
const shellPaths = shellFiles.map((file) => (file === 'index.html' ? '/' : `/${file}`));
fs.writeFileSync(swFile, sw.replace("'{{SHELL_CACHE}}'", JSON.stringify(shellCache)).replace('{{SHELL_FILES}}', JSON.stringify(shellPaths)));

console.log(`build: wrote ${path.relative(root, dist)}/ (interface ${target === 'hosted' ? 'hosted' : supabaseUrl}; img-src ${imgSrc}; ${shellPaths.length} shell files)`);

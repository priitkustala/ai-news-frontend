// The hosts the per-source image policy allows images from (priitkustala/ai-news#46, S-09 plan
// step 4; Locked B-10) on the local test stack only: there the client's Content-Security-Policy is
// img-src 'self' plus this list, which scripts/build.mjs writes into the meta element of index.html
// when the host of SUPABASE_URL is ai-news-api. Each entry is an origin (scheme, host and port): the
// fixture feeds host of the local stack, which serves the images of the seeded licensed and
// owner-accepted hotlink sources. The hosted and staging pages allow images from their own site
// only (img-src 'self', priitkustala/ai-news-frontend#68) until a source gets a licensed or hotlink policy.
export const imageHosts: readonly string[] = ['http://ai-news-feeds:8081'];

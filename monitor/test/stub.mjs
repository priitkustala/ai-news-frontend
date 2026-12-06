// A local stub of the services the probes of monitor/probes.mjs read, for the tests only: the GitHub
// list of runs of a workflow, the data interface paths and the web app manifest, on 127.0.0.1 at a
// free port. A mode makes exactly one probe fail; every other path answers as production should. It
// only answers reads and is never pointed at, or forwards to, any other address.
// The refused runs-list modes and the record of runs-list reads are of priitkustala/ai-news#217.
import { createServer } from 'node:http';

export const MODES = [
  'good',
  'ingestion-old',
  'ingestion-failed',
  'data-interface-open',
  'feed-no-rows',
  'feed-token-refused',
  'no-manifest',
  'not-paused-no-answer',
  'ingestion-rate-limited',
  'ingestion-refused',
];

const HOUR_MS = 3_600_000;

// GitHub's request-limit headers of a used-up limit; the reset is epoch seconds, 00:58:12Z.
const RATE_LIMIT_HEADERS = { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764118692' };

function send(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}

// A refused runs-list read: 403 with the request-limit headers (ingestion-rate-limited) or with none
// of them (ingestion-refused).
function refuseRunsList(response, mode) {
  const limitHeaders = mode === 'ingestion-rate-limited' ? RATE_LIMIT_HEADERS : {};
  response.writeHead(403, { 'Content-Type': 'application/json', ...limitHeaders });
  response.end(JSON.stringify({ message: 'API rate limit exceeded' }));
}

const ROWS = [
  { id: 'item-2', title: 'Stub article two', published_at: '2026-11-19T10:00:00Z' },
  { id: 'item-1', title: 'Stub article one', published_at: '2026-11-19T09:00:00Z' },
];

// Starts the stub; resolves with its base address, the keyed feed reads it saw and a close function.
// A keyed feed read is answered only when its apikey is the stub key.
export async function startStub({ mode = 'good', token }) {
  if (!MODES.includes(mode)) throw new Error(`unknown stub mode ${mode}`);
  const feedReads = [];
  const runsReads = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (request.method !== 'GET') return send(response, 405, { message: 'reads only' });

    if (/^\/repos\/[^/]+\/[^/]+\/actions\/workflows\/[^/]+\/runs$/.test(url.pathname)) {
      // Each runs-list read: the Authorization header it sent, undefined when it sent none.
      runsReads.push({ authorization: request.headers.authorization });
      if (mode === 'ingestion-rate-limited' || mode === 'ingestion-refused') return refuseRunsList(response, mode);
      const ageHours = mode === 'ingestion-old' ? 48 : 1;
      const conclusion = mode === 'ingestion-failed' ? 'failure' : 'success';
      return send(response, 200, {
        total_count: 1,
        workflow_runs: [
          {
            id: 1001,
            status: 'completed',
            conclusion,
            run_started_at: new Date(Date.now() - ageHours * HOUR_MS - 600_000).toISOString(),
            updated_at: new Date(Date.now() - ageHours * HOUR_MS).toISOString(),
          },
        ],
      });
    }

    if (url.pathname === '/rest/v1/' || url.pathname === '/rest/v1') {
      // A paused project: this read gets no answer; the probe's timeout ends it.
      if (mode === 'not-paused-no-answer') return;
      return send(response, 401, { message: 'No API key found in request' });
    }

    if (url.pathname === '/rest/v1/feed') {
      const authorization = request.headers.authorization;
      const apikey = request.headers.apikey;
      if (authorization === undefined && apikey === undefined) {
        return mode === 'data-interface-open' ? send(response, 200, ROWS) : send(response, 401, { message: 'No API key found in request' });
      }
      // Each keyed feed read: the apikey it sent and whether an Authorization header came with it.
      feedReads.push({ apikey, authorization: authorization !== undefined });
      if (mode === 'feed-token-refused' || apikey !== token) {
        return send(response, 401, { message: 'Invalid authentication credentials' });
      }
      return send(response, 200, mode === 'feed-no-rows' ? [] : ROWS);
    }

    if (url.pathname === '/manifest.webmanifest' && mode !== 'no-manifest') {
      return send(response, 200, { name: 'Stub app', short_name: 'Stub', start_url: '/' });
    }

    return send(response, 404, { message: 'not found' });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    feedReads,
    runsReads,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

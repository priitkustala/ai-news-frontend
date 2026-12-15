// The smoke line on every item in Ready for Live (priitkustala/ai-news-frontend#67). After a release the
// owner starts by hand, it reads board 1 of priitkustala and posts one short line of the smoke result on
// every item whose Status is Ready for Live, open or closed, in any of the three repositories: a check
// icon for a smoke that passed, a stop sign icon for one that failed. It calls gh with an argument array
// and no shell, and prints only the items and the line, never a token, a title or a body, because the
// logs of this public repository are readable by anyone. It is called by the job smoke-line of
// .github/workflows/release.yml.
//
// node release/post-smoke-line.mjs <green|red> <run page link> [--dry-run] [--board-json <file>]
//   <green|red>          the result of the smoke job
//   <run page link>      https://github.com/priitkustala/ai-news-frontend/actions/runs/<digits>
//   --dry-run            posts nothing: one WOULD POST line per item and then the LINE
//   --board-json <file>  a saved board answer in place of the board read, only with --dry-run
// The environment variable GITHUB_RUN_NUMBER names the release run in the line.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const LANE = 'Ready for Live';
const ICONS = { green: '\u2705', red: '\u{1F6D1}' };
const RUN_LINK = /^https:\/\/github\.com\/priitkustala\/ai-news-frontend\/actions\/runs\/\d+$/;
const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const STATES = ['OPEN', 'CLOSED'];
const NOTHING = 'no item in Ready for Live, nothing posted';
// The board answer holds every item of board 1, more than the 1 MiB default of spawnSync.
const MAX_ANSWER_BYTES = 64 * 1024 * 1024;

const QUERY =
  'query($endCursor:String){user(login:"priitkustala"){projectV2(number:1){items(first:100,after:$endCursor){pageInfo{hasNextPage endCursor} nodes{fieldValueByName(name:"Status"){... on ProjectV2ItemFieldSingleSelectValue{name}} content{... on Issue{number state repository{nameWithOwner}}}}}}}}';

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseCommandLine(argv) {
  try {
    return parseArgs({
      args: argv,
      options: { 'dry-run': { type: 'boolean' }, 'board-json': { type: 'string' } },
      allowPositionals: true,
      strict: true,
    });
  } catch (error) {
    throw new Error(`arguments refused (${error.message})`, { cause: error });
  }
}

// The colour and the run page link, each refused by name; their values are not printed.
function readPositionals(positionals) {
  if (positionals.length !== 2) throw new Error(`expected the colour and the run page link, got ${positionals.length} arguments`);
  const [colour, link] = positionals;
  if (!Object.hasOwn(ICONS, colour)) throw new Error('the colour is not green or red');
  if (!RUN_LINK.test(link)) throw new Error('the run page link is not https://github.com/priitkustala/ai-news-frontend/actions/runs/<digits>');
  return { colour, link };
}

function readRunNumber(env) {
  const value = env.GITHUB_RUN_NUMBER;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new Error('GITHUB_RUN_NUMBER is not set to digits');
  return value;
}

// The inputs, read once: a saved board is accepted only in a dry run, so that it never causes a comment.
export function readInputs(argv, env) {
  const { values, positionals } = parseCommandLine(argv);
  const { colour, link } = readPositionals(positionals);
  const runNumber = readRunNumber(env);
  const dryRun = values['dry-run'] === true;
  const boardJson = values['board-json'];
  if (boardJson !== undefined && !dryRun) throw new Error('--board-json is accepted only with --dry-run');
  if (boardJson === '') throw new Error('--board-json without a file');
  return { colour, link, runNumber, dryRun, boardJson };
}

// One gh call: what it printed, or an error holding the error text gh printed.
function gh(args) {
  const result = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: MAX_ANSWER_BYTES, stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error) throw new Error(result.error.message, { cause: result.error });
  if (result.status !== 0) {
    const text = result.stderr.trim();
    throw new Error(text === '' ? `gh ended with ${result.status ?? result.signal} and printed no error` : text);
  }
  return result.stdout;
}

// The board answer as text: the saved file of a dry run, or the board read through gh.
function readBoardText(boardJson) {
  if (boardJson !== undefined) {
    try {
      return readFileSync(boardJson, 'utf8');
    } catch (error) {
      throw new Error(`board file not read (${error.message})`, { cause: error });
    }
  }
  try {
    return gh(['api', 'graphql', '--paginate', '--slurp', '-f', `query=${QUERY}`]);
  } catch (error) {
    throw new Error(`board read refused: ${error.message}`, { cause: error });
  }
}

function parseBoard(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`board answer is not JSON (${error.message})`, { cause: error });
  }
}

// The items record of one page, refused naming what it lacks.
function pageItems(page, index) {
  const items = page?.data?.user?.projectV2?.items;
  if (!isObject(items)) throw new Error(`board page ${index + 1} without data.user.projectV2.items`);
  if (typeof items.pageInfo?.hasNextPage !== 'boolean') throw new Error(`board page ${index + 1} without pageInfo.hasNextPage`);
  if (!Array.isArray(items.nodes)) throw new Error(`board page ${index + 1} without nodes`);
  return items;
}

// The Status of one item, or null when it has none.
function laneOf(node) {
  if (!isObject(node)) throw new Error('board item is not an object');
  const value = node.fieldValueByName;
  if (value === null) return null;
  if (!isObject(value) || typeof value.name !== 'string') throw new Error('board item with a Status without name');
  return value.name;
}

// The issue of an item in Ready for Live, refused when the token cannot read it whole.
function releasedIssue(content) {
  if (!isObject(content)) throw new Error('board answer not whole: an item in Ready for Live has no issue content (the token may not be able to read it)');
  if (!Number.isInteger(content.number)) throw new Error('board answer not whole: an item in Ready for Live without issue number');
  if (!STATES.includes(content.state)) throw new Error('board answer not whole: an item in Ready for Live without issue state');
  const repository = content.repository?.nameWithOwner;
  if (typeof repository !== 'string' || !REPOSITORY.test(repository)) throw new Error('board answer not whole: an item in Ready for Live without repository');
  return { repository, number: content.number };
}

// The items in Ready for Live of the pages, in the order of the board; the answer is refused when it is
// not a list of whole pages, when the last page says there is more, or when the pages hold no item.
export function readReleased(pages) {
  if (!Array.isArray(pages) || pages.length === 0) throw new Error('board answer is not a list of pages');
  const all = pages.map(pageItems);
  if (all.at(-1).pageInfo.hasNextPage) throw new Error('board answer not whole: the last page says hasNextPage true');
  const nodes = all.flatMap((items) => items.nodes);
  if (nodes.length === 0) throw new Error('board answer not whole: the pages hold no item');
  return nodes.filter((node) => laneOf(node) === LANE).map((node) => releasedIssue(node.content));
}

// The one line for all items, with the UTC time to the minute.
export function smokeLine({ colour, runNumber, link }, now) {
  const time = now.toISOString().slice(0, 16).replace('T', ' ');
  return `Smoke after deploy: ${ICONS[colour]}, ${time} UTC, production, release run ${runNumber}, ${link}`;
}

// One comment per item; the number of refused posts.
function postAll(items, line) {
  let refused = 0;
  for (const { repository, number } of items) {
    try {
      gh(['issue', 'comment', String(number), '--repo', repository, '--body', line]);
      console.log(`POSTED ${repository}#${number}`);
    } catch (error) {
      // By design a refused post is reported with its cause and the other items are still posted.
      console.error(`FAILED ${repository}#${number}: ${error.message}`);
      refused += 1;
    }
  }
  return refused;
}

// The exit code of one run.
function run(argv, env, now) {
  const inputs = readInputs(argv, env);
  const items = readReleased(parseBoard(readBoardText(inputs.boardJson)));
  if (items.length === 0) {
    console.log(NOTHING);
    return 0;
  }
  const line = smokeLine(inputs, now);
  if (inputs.dryRun) {
    for (const { repository, number } of items) console.log(`WOULD POST ${repository}#${number}`);
    console.log(`LINE ${line}`);
    return 0;
  }
  return postAll(items, line) === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = run(process.argv.slice(2), process.env, new Date());
  } catch (error) {
    console.error(`SMOKE LINE FAILED ${error.message}`);
    process.exitCode = 1;
  }
}

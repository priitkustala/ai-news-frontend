// The intake of the hourly check (priitkustala/ai-news#232, OPS-3). It reads the boards of the user
// account priitkustala and the open issues of priitkustala/ai-news, priitkustala/ai-news-frontend and
// priitkustala/ai-news-backend (priitkustala/ai-news#313), and puts every open report that stands on no
// board on its board, once: an alert report of the monitor (label agent-discovered, a title starting
// Monitor alert) and a Bug-form report (label needs-triage and a line ### Precondition) into the lane
// Triage of the Operations board, every other needs-triage report into the lane Inbox of the Product
// Discovery board. A report labelled triaged (the triage workflow has replaced needs-triage) is taken
// like a needs-triage one. It calls gh with an argument
// array and no shell; each id it reads goes only into the next board call. It prints one line per add
// and a summary, never a title, a body, an id or the token, because the logs of this public repository
// are readable by anyone.
//
// node monitor/intake.mjs [--fixture <file>] [--dry-run]
//   --fixture <file>  one JSON file holding the four read answers (keys boards, ai-news, ai-news-frontend
//                     and ai-news-backend) in place of the board read and the three issue reads
//   --dry-run         no board write: one WOULD ADD line per add and the summary INTAKE DRY RUN
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const OWNER = 'priitkustala';
const REPOSITORIES = ['priitkustala/ai-news', 'priitkustala/ai-news-frontend', 'priitkustala/ai-news-backend'];
const ISSUE_FIELDS = ['id', 'number', 'title', 'labels', 'body', 'projectItems'];
const FIXTURE_KEYS = ['boards', 'ai-news', 'ai-news-frontend', 'ai-news-backend'];
const STATUS_FIELD = 'Status';
const PRECONDITION = '### Precondition';
// The answer of an issue read holds up to 1000 whole bodies, more than the 1 MiB default of spawnSync.
const MAX_ANSWER_BYTES = 256 * 1024 * 1024;

export const OPERATIONS = { title: 'Operations board', lane: 'Triage' };
export const DISCOVERY = { title: 'Product Discovery', lane: 'Inbox' };

const QUERY_BOARDS =
  'query($login:String!){user(login:$login){projectsV2(first:20){nodes{id title fields(first:30){nodes{... on ProjectV2SingleSelectField{id name options{id name}}}}}}}}';
const MUTATION_ADD =
  'mutation($project:ID!,$content:ID!){addProjectV2ItemById(input:{projectId:$project,contentId:$content}){item{id}}}';
const MUTATION_LANE =
  'mutation($project:ID!,$item:ID!,$field:ID!,$option:String!){updateProjectV2ItemFieldValue(input:{projectId:$project,itemId:$item,fieldId:$field,value:{singleSelectOptionId:$option}}){projectV2Item{id}}}';

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The two optional arguments; an empty fixture path is refused.
export function readArguments(argv) {
  const { values } = parseArgs({ args: argv, options: { fixture: { type: 'string' }, 'dry-run': { type: 'boolean' } }, strict: true });
  if (values.fixture === '') throw new Error('argument --fixture without a file');
  return { fixture: values.fixture, dryRun: values['dry-run'] === true };
}

// One gh call: what it printed, or an error naming the call and the error text gh printed.
function gh(call, args) {
  const result = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: MAX_ANSWER_BYTES, stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error) throw new Error(`${call}: ${result.error.message}`, { cause: result.error });
  if (result.status !== 0) {
    const text = result.stderr.trim();
    throw new Error(`${call}: ${text === '' ? `gh ended with ${result.status ?? result.signal} and printed no error` : text}`);
  }
  return result.stdout;
}

function parseAnswer(call, text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${call}: the answer is not JSON (${error.message})`, { cause: error });
  }
}

// The three reads from gh: the boards of the account and the open issues of a repository.
function ghReads() {
  return {
    boards: () => parseAnswer('BOARDS', gh('BOARDS', ['api', 'graphql', '-f', `query=${QUERY_BOARDS}`, '-f', `login=${OWNER}`])),
    issues: (repository) =>
      parseAnswer(
        'ISSUES',
        gh('ISSUES', ['issue', 'list', '--repo', repository, '--state', 'open', '--limit', '1000', '--json', ISSUE_FIELDS.join(',')]),
      ),
  };
}

// The three reads from a fixture file, refused when it is unreadable or lacks one of its keys.
function fixtureReads(file) {
  let document;
  try {
    document = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`fixture not read (${error.message})`, { cause: error });
  }
  if (!isObject(document)) throw new Error('fixture is not an object');
  const missing = FIXTURE_KEYS.find((key) => !(key in document));
  if (missing !== undefined) throw new Error(`fixture without ${missing}`);
  return { boards: () => document.boards, issues: (repository) => document[repository.split('/')[1]] };
}

// One single-select field of a board, or null for any other field (the query gives it as an empty object).
function readField(field, title) {
  if (!isObject(field)) throw new Error(`field record of ${title} is not an object`);
  if (Object.keys(field).length === 0) return null;
  if (typeof field.id !== 'string') throw new Error(`field record of ${title} without id`);
  if (typeof field.name !== 'string') throw new Error(`field record of ${title} without name`);
  if (!Array.isArray(field.options) || !field.options.every((option) => isObject(option) && typeof option.id === 'string' && typeof option.name === 'string')) {
    throw new Error(`field record of ${title} without options`);
  }
  return { id: field.id, name: field.name, options: field.options.map(({ id, name }) => ({ id, name })) };
}

// The boards of the BOARDS answer: per board its id, title and single-select fields.
export function readBoards(answer) {
  const nodes = answer?.data?.user?.projectsV2?.nodes;
  if (!Array.isArray(nodes)) throw new Error('boards answer without data.user.projectsV2.nodes');
  return nodes.map((node) => {
    if (!isObject(node)) throw new Error('board record is not an object');
    for (const key of ['id', 'title']) if (typeof node[key] !== 'string') throw new Error(`board record without ${key}`);
    if (!Array.isArray(node.fields?.nodes)) throw new Error(`board record of ${node.title} without fields`);
    const fields = node.fields.nodes.map((field) => readField(field, node.title)).filter((field) => field !== null);
    return { id: node.id, title: node.title, fields };
  });
}

// The board, Status field and option ids of one destination, refused when the board or the lane is missing.
export function targetOf(boards, { title, lane }) {
  const board = boards.find((candidate) => candidate.title === title);
  if (board === undefined) throw new Error(`no board titled ${title}`);
  const status = board.fields.find((field) => field.name === STATUS_FIELD);
  const option = status?.options.find((candidate) => candidate.name === lane);
  if (option === undefined) throw new Error(`no lane ${lane} on ${title}`);
  return { title, lane, project: board.id, field: status.id, option: option.id };
}

const ISSUE_CHECKS = {
  id: (value) => typeof value === 'string' && value !== '',
  number: (value) => Number.isInteger(value),
  title: (value) => typeof value === 'string',
  labels: (value) => Array.isArray(value) && value.every((label) => isObject(label) && typeof label.name === 'string'),
  body: (value) => typeof value === 'string',
  projectItems: (value) => Array.isArray(value) && value.every((item) => isObject(item) && typeof item.title === 'string'),
};

// The open issues of one ISSUES answer, each refused naming the first field it lacks.
export function readIssues(answer, repository) {
  if (!Array.isArray(answer)) throw new Error(`issues answer of ${repository} is not a list`);
  return answer.map((record) => {
    if (!isObject(record)) throw new Error('issue record is not an object');
    const missing = ISSUE_FIELDS.find((field) => !ISSUE_CHECKS[field](record[field]));
    if (missing !== undefined) throw new Error(`issue record without ${missing}`);
    return {
      repository,
      number: record.number,
      id: record.id,
      title: record.title,
      labels: record.labels.map((label) => label.name),
      body: record.body,
      onBoard: record.projectItems.length > 0,
    };
  });
}

// A report of the contributor forms: labelled needs-triage, or triaged once the triage workflow has
// replaced needs-triage by triaged (priitkustala/ai-news#313).
export function isFormReport(issue) {
  return issue.labels.includes('needs-triage') || issue.labels.includes('triaged');
}

// Where an issue goes, in the order of the item; null skips it. (a) on a board already: skip;
// (b) an alert report: Operations board; (c) a Bug-form report: Operations board; (d) any other
// needs-triage or triaged report: Product Discovery; (e) anything else: skip.
export function destinationOf(issue) {
  if (issue.onBoard) return null;
  if (issue.labels.includes('agent-discovered') && issue.title.startsWith('Monitor alert')) return OPERATIONS;
  if (!isFormReport(issue)) return null;
  return issue.body.split(/\r?\n/).some((line) => line.trim() === PRECONDITION) ? OPERATIONS : DISCOVERY;
}

// The two board writes of one add: the item, then its lane.
function addToBoard(issue, target) {
  const item = gh('ADD', [
    'api', 'graphql', '-f', `query=${MUTATION_ADD}`, '-f', `project=${target.project}`, '-f', `content=${issue.id}`,
    '--jq', '.data.addProjectV2ItemById.item.id',
  ]).trim();
  if (item === '' || item === 'null') throw new Error('ADD: gh printed no item id');
  gh('LANE', [
    'api', 'graphql', '-f', `query=${MUTATION_LANE}`, '-f', `project=${target.project}`, '-f', `item=${item}`,
    '-f', `field=${target.field}`, '-f', `option=${target.option}`, '--silent',
  ]);
}

function run(argv) {
  const args = readArguments(argv);
  const reads = args.fixture === undefined ? ghReads() : fixtureReads(args.fixture);
  const boards = readBoards(reads.boards());
  const targets = new Map([OPERATIONS, DISCOVERY].map((destination) => [destination, targetOf(boards, destination)]));
  const issues = REPOSITORIES.flatMap((repository) => readIssues(reads.issues(repository), repository));
  const adds = issues.map((issue) => ({ issue, destination: destinationOf(issue) })).filter((entry) => entry.destination !== null);
  const skipped = issues.length - adds.length;
  for (const { issue, destination } of adds) {
    const target = targets.get(destination);
    const line = `${issue.repository}#${issue.number} to ${target.title} ${target.lane}`;
    if (args.dryRun) {
      console.log(`WOULD ADD ${line}`);
      continue;
    }
    addToBoard(issue, target);
    console.log(`ADDED ${line}`);
  }
  console.log(args.dryRun ? `INTAKE DRY RUN ${adds.length} to add ${skipped} skipped` : `INTAKE DONE ${adds.length} added ${skipped} skipped`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    console.error(`INTAKE FAILED ${error.message}`);
    process.exitCode = 1;
  }
}

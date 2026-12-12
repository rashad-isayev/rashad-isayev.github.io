#!/usr/bin/env node
/**
 * Turns a Memories submission issue into a pull request, and closes the
 * loop when Rashad merges or closes it. Run only by the workflows in
 * .github/workflows/memories-*.yml, always from main's own code:
 *
 *   validate   read-only: is this issue a well-formed submission, within
 *              the limits? Writes the outcome as step outputs.
 *   publish    the one step that writes: a branch with one signature file,
 *              a pull request, labels and a comment on the issue.
 *   moderate   after a signature pull request is merged or closed: marks
 *              the issue approved or declined and tidies the branch away.
 *
 * Everything in an issue is untrusted. It is only ever parsed as JSON and
 * checked field by field (js/memories/schema.js); it never reaches a shell,
 * a file path, a branch name or a workflow expression. File and branch
 * names come from the signature's id, a hash computed here.
 *
 * Every step can be run again safely: whatever already exists (branch,
 * pull request, labels, comments) is found and reused, never duplicated.
 */
import { readFile, appendFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { GitHub } from './github.js';
import { SCHEMA, validateSubmission, signatureId, validateRecord, encodeInk } from '../../js/memories/schema.js';
import { parseIssueBody } from '../../js/memories/issue.js';

const SITE = 'https://rashad-isayev.github.io';
const BOT = 'github-actions[bot]';
const DIR = 'content/memories';
const LIMITS = { openPerAccount: 3, perDay: 5 };
const LABEL = {
  all: 'memories',
  pending: 'memories-pending',
  approved: 'memories-approved',
  rejected: 'memories-rejected',
  invalid: 'memories-invalid',
  duplicate: 'memories-duplicate',
  failed: 'memories-processing-failed',
};
const DONE = [LABEL.approved, LABEL.rejected, LABEL.duplicate];

/* What a visitor is told, in the voice of the book. Each comment carries a
   hidden marker so it is never posted twice. */
const REASONS = {
  'not-a-submission': 'it does not look like a submission from the website',
  'too-long': 'it is longer than a submission can be',
  'no-data': 'the block of numbers that holds the drawing is missing (if the site copied your mark, paste it over the whole description)',
  'several-blocks': 'it holds more than one block of numbers',
  'not-json': 'the block of numbers is incomplete or was changed',
  'not-an-object': 'the block of numbers is incomplete or was changed',
  'unexpected-fields': 'the block of numbers was changed',
  'unknown-version': 'it was prepared by a different version of the site',
  consent: 'the agreement to publish your name and mark was not given',
  name: 'the first name or surname is missing or has characters other than letters',
  'bad-ink': 'the drawing could not be read',
  empty: 'the drawing is blank or too small',
  'too-many-strokes': 'the drawing has more strokes than the book allows',
  'too-many-points': 'the drawing is more detailed than the book allows',
  'bad-stroke': 'the drawing could not be read',
  'bad-point': 'the drawing could not be read',
  'out-of-bounds': 'the drawing goes beyond the sheet',
  'too-many-open': `this account already has ${LIMITS.openPerAccount} marks waiting for approval`,
  'too-many-today': `this account has sent ${LIMITS.perDay} marks in the last day`,
};

const COMMENT = {
  received: (pr, id) =>
    `<!-- memories:received -->\nThank you. Your mark has been received and is awaiting moderation. You can follow its review here: ${pr.html_url}\n\nThis is how it will look: ${SITE}/review/?mark=${id}`,
  invalid: (reason) =>
    `<!-- memories:invalid -->\nThank you for stopping by. This mark could not be accepted, because ${REASONS[reason] ?? 'it could not be read'}.\n\nYou are welcome to try again from the book: ${SITE}/#/memories/sign`,
  approvedAlready: () => `<!-- memories:duplicate -->\nThis exact mark is already in the book, so there is nothing more to do: ${SITE}/#/memories`,
  pendingAlready: (pr) => `<!-- memories:duplicate -->\nThis exact mark has already been submitted and is awaiting moderation here: ${pr.html_url}`,
  declinedAlready: () => `<!-- memories:duplicate -->\nThis exact mark was submitted before and was not added to the book, so it has not been sent for review again.`,
  approved: () => `<!-- memories:approved -->\nYour mark has been approved. It will appear in Memories once the site has been rebuilt, usually within a few minutes: ${SITE}/#/memories`,
  declined: () => `<!-- memories:declined -->\nThank you for your visit. This mark was not added to the book.`,
  failed: () =>
    `<!-- memories:failed -->\nYour mark was received, but it could not be prepared for review just now. Nothing is lost: it will be looked at and tried again.`,
};

/* ------------------------------------------------------------ helpers */

async function event() {
  return JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
}

async function output(values) {
  const file = process.env.GITHUB_OUTPUT;
  const lines = [];
  for (const [k, v] of Object.entries(values)) {
    const end = `EOF_${randomBytes(8).toString('hex')}`;
    lines.push(`${k}<<${end}`, String(v), end);
  }
  if (file) await appendFile(file, `${lines.join('\n')}\n`);
  else console.log(lines.join('\n'));
}

const labelsOf = (issue) => (issue.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name));
const isSignatureBranch = (ref) => /^memories\/[a-f0-9]{16}$/.test(ref);
const issueOfPr = (pr) => {
  const m = /<!-- memories-issue: (\d{1,9}) -->/.exec(pr?.body ?? '');
  return m && pr.user?.login === BOT ? Number(m[1]) : null;
};
// Names are letters, spaces and . ' ’ - only (schema.js); this keeps them
// inert in Markdown all the same.
const md = (s) => String(s).replace(/[\\`*_{}[\]()#+!<>|~@]/g, '\\$&');

async function comment(gh, issue, text) {
  const marker = text.split('\n')[0];
  const comments = await gh.list(`/issues/${issue}/comments`, { max: 300 });
  if (comments.some((c) => c.user?.login === BOT && c.body?.startsWith(marker))) return;
  await gh.request('POST', `/issues/${issue}/comments`, { body: text });
}

async function setLabels(gh, number, { add = [], remove = [] }) {
  if (add.length) await gh.request('POST', `/issues/${number}/labels`, { labels: add });
  for (const name of remove) await gh.request('DELETE', `/issues/${number}/labels/${encodeURIComponent(name)}`, null, { ok: [404] });
}

async function close(gh, issue, reason) {
  await gh.request('PATCH', `/issues/${issue}`, { state: 'closed', state_reason: reason });
}

/* ----------------------------------------------------------- validate */

/**
 * Read-only. Decides what an issue is: "ignore" (not a submission, or
 * already handled), "invalid" (with a reason), or "ok" (with the cleaned
 * submission for the publish step).
 */
async function validate() {
  const ev = await event();
  const gh = new GitHub();
  let issue = ev.issue;
  if (process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
    const n = Number(process.env.ISSUE_NUMBER);
    if (!Number.isInteger(n) || n < 1) throw new Error('ISSUE_NUMBER must be an issue number');
    issue = (await gh.get(`/issues/${n}`)).data;
  }
  const done = (outcome, extra = {}) => output({ outcome, issue: issue?.number ?? '', reason: '', submission: '', ...extra });

  if (!issue || issue.pull_request) return done('ignore', { reason: 'not an issue' });
  if (issue.user?.type === 'Bot') return done('ignore', { reason: 'opened by a bot' });
  if (issue.state !== 'open') return done('ignore', { reason: 'issue is closed' });
  if (labelsOf(issue).some((l) => DONE.includes(l))) return done('ignore', { reason: 'already handled' });

  const parsed = parseIssueBody(issue.body ?? '');
  if (parsed.error === 'not-a-submission') return done('ignore', { reason: 'not a Memories submission' });
  if (parsed.error) return done('invalid', { reason: parsed.error });
  const check = validateSubmission(parsed.value);
  if (check.error) return done('invalid', { reason: check.error });

  // Limits for each account (the owner is exempt). Earlier submissions are
  // counted whatever became of them, so a stream of invalid ones counts too.
  const login = issue.user.login;
  if (login !== gh.owner) {
    const mine = await gh.list(`/issues?creator=${encodeURIComponent(login)}&labels=${LABEL.all}&state=all`, { max: 300 });
    const others = mine.filter((i) => i.number !== issue.number && !i.pull_request);
    const open = others.filter((i) => i.state === 'open' && labelsOf(i).includes(LABEL.pending));
    const dayAgo = Date.now() - 24 * 3600 * 1000;
    const today = others.filter((i) => Date.parse(i.created_at) > dayAgo);
    if (open.length >= LIMITS.openPerAccount) return done('invalid', { reason: 'too-many-open' });
    if (today.length >= LIMITS.perDay) return done('invalid', { reason: 'too-many-today' });
  }
  const { first, last, strokes } = check.value;
  return done('ok', {
    submission: JSON.stringify({ first, last, ink: encodeInk(strokes), login, created: issue.created_at }),
  });
}

/* ------------------------------------------------------------ publish */

/** A signature file: readable fields, then one stroke per line. */
function formatRecord(r) {
  const head = JSON.stringify({ schema: r.schema, id: r.id, name: r.name, submitted: r.submitted }, null, 2).slice(0, -2);
  return `${head},\n  "strokes": [\n${r.strokes.map((s) => `    ${JSON.stringify(s)}`).join(',\n')}\n  ]\n}\n`;
}

async function publish() {
  const gh = new GitHub();
  const issue = Number(process.env.ISSUE);
  const outcome = process.env.OUTCOME;
  if (!Number.isInteger(issue) || issue < 1) throw new Error('ISSUE must be an issue number');
  try {
    if (outcome === 'invalid') {
      const reason = process.env.REASON in REASONS ? process.env.REASON : 'bad-ink';
      await setLabels(gh, issue, { add: [LABEL.all, LABEL.invalid], remove: [LABEL.failed] });
      await comment(gh, issue, COMMENT.invalid(reason));
      await close(gh, issue, 'not_planned');
      console.log(`#${issue}: not accepted (${reason})`);
      return;
    }
    if (outcome !== 'ok') return console.log(`#${issue}: nothing to do (${outcome})`);
    await publishMark(gh, issue, JSON.parse(process.env.SUBMISSION));
  } catch (e) {
    console.error(e.stack ?? e.message);
    try {
      await setLabels(gh, issue, { add: [LABEL.all, LABEL.failed] });
      await comment(gh, issue, COMMENT.failed());
    } catch {
      // Reported by the failed run itself.
    }
    process.exitCode = 1;
  }
}

async function publishMark(gh, issue, sub) {
  // Checked again: this step trusts nothing it is handed.
  const check = validateSubmission({ memories: SCHEMA, first: sub.first, last: sub.last, consent: true, ink: sub.ink });
  if (check.error) throw new Error(`submission no longer valid: ${check.error}`);
  const { first, last, strokes } = check.value;
  const id = await signatureId({ first, last, strokes });
  const branch = `memories/${id}`;
  const path = `${DIR}/${id}.json`;
  const record = { schema: SCHEMA, id, name: { first, last }, submitted: new Date(Date.parse(sub.created)).toISOString(), strokes };
  if (validateRecord(record).error) throw new Error('record failed validation');

  const accepted = async (pr) => {
    await setLabels(gh, pr.number, { add: [LABEL.all, LABEL.pending] });
    await setLabels(gh, issue, { add: [LABEL.all, LABEL.pending], remove: [LABEL.failed, LABEL.invalid] });
    await comment(gh, issue, COMMENT.received(pr, id));
    console.log(`#${issue}: awaiting moderation in ${pr.html_url}`);
  };
  const duplicate = async (text) => {
    await setLabels(gh, issue, { add: [LABEL.all, LABEL.duplicate], remove: [LABEL.failed] });
    await comment(gh, issue, text);
    await close(gh, issue, 'not_planned');
    console.log(`#${issue}: duplicate of ${id}`);
  };

  // Every pull request this mark has ever had.
  const prs = (await gh.list(`/pulls?state=all&head=${encodeURIComponent(`${gh.owner}:${branch}`)}`)).filter((p) => p.user?.login === BOT);
  const own = prs.find((p) => issueOfPr(p) === issue);
  if (own?.state === 'open') return accepted(own); // a run that stopped half-way
  if (own) return console.log(`#${issue}: already moderated in ${own.html_url}`);

  const onMain = await gh.get(`/contents/${path}?ref=main`, { ok: [404] });
  if (onMain.status === 200) return duplicate(COMMENT.approvedAlready());
  const open = prs.find((p) => p.state === 'open');
  if (open) return duplicate(COMMENT.pendingAlready(open));
  if (prs.length) return duplicate(COMMENT.declinedAlready());

  // The branch: made in one step (tree, commit, then the ref), so it either
  // holds exactly the signature file or does not exist.
  for (let tries = 0; ; tries++) {
    const existing = await gh.get(`/git/ref/heads/${branch}`, { ok: [404] });
    if (existing.status === 200) {
      const cmp = (await gh.get(`/compare/main...${branch}`)).data;
      const files = cmp.files ?? [];
      if (cmp.ahead_by !== 1 || files.length !== 1 || files[0].filename !== path || files[0].status !== 'added') {
        throw new Error(`branch ${branch} already exists with other changes; left untouched`);
      }
      break;
    }
    const main = (await gh.get('/git/ref/heads/main')).data.object.sha;
    const base = (await gh.get(`/git/commits/${main}`)).data.tree.sha;
    const tree = (
      await gh.request('POST', '/git/trees', {
        base_tree: base,
        tree: [{ path, mode: '100644', type: 'blob', content: formatRecord(record) }],
      })
    ).data.sha;
    const commit = (
      await gh.request('POST', '/git/commits', { message: `Memories: a mark from ${first} ${last}`, tree, parents: [main] })
    ).data.sha;
    const made = await gh.request('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: commit }, { ok: [422] });
    if (made.status !== 422) break;
    if (tries) throw new Error(`could not create ${branch}`);
  }

  const points = strokes.reduce((n, s) => n + s.length / 3, 0);
  const body = [
    `<!-- memories-issue: ${issue} -->`,
    `A mark for the **Memories** guestbook, from issue #${issue}.`,
    '',
    '| | |',
    '|---|---|',
    `| Name | ${md(first)} ${md(last)} |`,
    `| Sent by | GitHub account \`${sub.login.replace(/[^\w-]/g, '')}\` |`,
    `| Received | ${record.submitted.replace('T', ' ').slice(0, 16)} UTC |`,
    `| File | \`${path}\` |`,
    `| Drawing | ${strokes.length} ${strokes.length === 1 ? 'stroke' : 'strokes'}, ${points} points |`,
    '',
    `**[See the mark](${SITE}/review/?mark=${id})**, drawn by the site's own code from this pull request's file.`,
    '',
    'Merging publishes the mark in Memories with the next deployment. Closing this pull request declines it: the mark never appears in the book, and the issue is closed as declined.',
  ].join('\n');
  let pr;
  const made = await gh.request(
    'POST',
    '/pulls',
    { title: `Memories: a mark from ${first} ${last}`, head: branch, base: 'main', body, maintainer_can_modify: true },
    { ok: [422] }
  );
  if (made.status === 422) {
    pr = (await gh.list(`/pulls?state=open&head=${encodeURIComponent(`${gh.owner}:${branch}`)}`))[0];
    if (!pr) throw new Error(`could not open a pull request for ${branch}: ${made.data?.message}`);
  } else pr = made.data;

  // Ask the owner to review: that is the notification. GitHub also creates
  // the "Memories check" run for this pull request, but holds it until the
  // owner approves it, because a workflow opened the pull request.
  await gh.request('POST', `/pulls/${pr.number}/requested_reviewers`, { reviewers: [gh.owner] }, { ok: [422] }).catch(() => {});
  await accepted(pr);
}

/* ----------------------------------------------------------- moderate */

async function moderate() {
  const gh = new GitHub();
  let pr = (await event()).pull_request;
  if (process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
    const n = Number(process.env.PR_NUMBER);
    if (!Number.isInteger(n) || n < 1) throw new Error('PR_NUMBER must be a pull request number');
    pr = (await gh.get(`/pulls/${n}`)).data;
    if (pr.state !== 'closed') return console.log(`#${n} is still open: nothing to do until it is merged or closed`);
  }
  if (!pr || pr.user?.login !== BOT || !isSignatureBranch(pr.head?.ref) || pr.head?.repo?.full_name !== gh.repo) {
    return console.log('not a Memories pull request');
  }
  const issue = issueOfPr(pr);
  const id = pr.head.ref.slice('memories/'.length);
  if (pr.merged) {
    await setLabels(gh, pr.number, { add: [LABEL.approved], remove: [LABEL.pending] });
    if (issue) {
      await setLabels(gh, issue, { add: [LABEL.approved], remove: [LABEL.pending, LABEL.failed] });
      await comment(gh, issue, COMMENT.approved());
      await close(gh, issue, 'completed');
    }
  } else {
    await setLabels(gh, pr.number, { add: [LABEL.rejected], remove: [LABEL.pending] });
    if (issue) {
      await setLabels(gh, issue, { add: [LABEL.rejected], remove: [LABEL.pending, LABEL.failed] });
      await comment(gh, issue, COMMENT.declined());
      await close(gh, issue, 'not_planned');
    }
  }
  // Tidy the branch away, but only if it still holds nothing but the mark.
  const ref = await gh.get(`/git/ref/heads/${pr.head.ref}`, { ok: [404] });
  if (ref.status === 200 && ref.data.object.sha === pr.head.sha) {
    const cmp = (await gh.get(`/compare/${pr.base.sha}...${pr.head.sha}`)).data;
    const files = cmp.files ?? [];
    if (files.length === 1 && files[0].filename === `${DIR}/${id}.json`) {
      await gh.request('DELETE', `/git/refs/heads/${pr.head.ref}`, null, { ok: [404, 422] });
    }
  }
  console.log(`${pr.html_url}: ${pr.merged ? 'approved' : 'declined'}${issue ? `, issue #${issue} closed` : ''}`);
}

/* ---------------------------------------------------------------- run */

const commands = { validate, publish, moderate };
const command = commands[process.argv[2]];
if (!command) {
  console.error('usage: process-submission.js validate | publish | moderate');
  process.exit(2);
}
await command();

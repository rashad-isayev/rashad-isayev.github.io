import { MEMORIES } from './config.js';
import { issueBody, issueTitle } from './issue.js';

/**
 * Prepares a finished mark for GitHub. The site sends nothing itself: it
 * opens GitHub's "new issue" page with the submission filled in, and the
 * visitor submits it there with their own account. If the mark is too
 * detailed for a link, the visitor copies the submission and pastes it into
 * the same page instead.
 */
const NEW_ISSUE = `https://github.com/${MEMORIES.REPO}/issues/new`;

export function prepareSubmission({ first, last, strokes }) {
  const title = issueTitle(first, last);
  const body = issueBody({ first, last, strokes });
  const q = (params) => `${NEW_ISSUE}?${new URLSearchParams(params).toString().replace(/\+/g, '%20')}`;
  const url = q({ template: MEMORIES.TEMPLATE, title, body });
  // A signed-out visitor goes through github.com/login?return_to=<the link>.
  const fits = url.length <= MEMORIES.MAX_URL && encodeURIComponent(url).length + 40 <= MEMORIES.MAX_URL;
  return { title, body, url: fits ? url : null, blankUrl: q({ template: MEMORIES.TEMPLATE, title }) };
}

/** Copies text; resolves to whether it worked. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

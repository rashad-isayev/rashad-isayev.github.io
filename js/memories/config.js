/**
 * Where a Memories submission goes: an issue in this site's own repository.
 * A GitHub Action reads the issue, checks it, and opens a pull request that
 * Rashad approves or closes. Nothing here is secret.
 */
export const MEMORIES = {
  REPO: 'rashad-isayev/rashad-isayev.github.io',
  TEMPLATE: 'memories-submission.md',
  // Longest prefilled link to offer. GitHub refuses links from about 7,000
  // characters, and a signed-out visitor is first sent to the sign-in page
  // carrying the whole link again, escaped; both are kept under this.
  MAX_URL: 6000,
};

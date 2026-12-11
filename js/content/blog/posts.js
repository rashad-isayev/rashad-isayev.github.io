/**
 * BLOG — the articles bound into Volume IV.
 *
 * To publish an article, add an entry to this list (newest anywhere: they
 * are sorted by date). The body is Markdown; see ../markdown.js for what it
 * supports. Images go in assets/images/blog/.
 *
 *   {
 *     slug: 'a-short-unique-name',       // used in the page id
 *     title: 'The title of the article',
 *     date: '2027-01-15',                // YYYY-MM-DD
 *     category: 'Notes',                 // optional
 *     summary: 'One sentence for the contents page.',
 *     body: `
 *   The first paragraph.
 *
 *   ## A subheading
 *
 *   More text, with *emphasis* and a [link](https://example.com).
 *   `,
 *   },
 *
 * (Inside the body, write \` for a literal backtick.)
 *
 * No articles have been written yet, so the book opens on its empty state.
 */
export const POSTS = [];

/**
 * Helpers for writing book content as plain HTML strings.
 *
 * `todo()` and `photo()` without a source render as clearly marked
 * placeholders (striped, dashed outline) so missing personal content is
 * impossible to mistake for real text. `npm`-free: just template strings.
 */

/** Inline placeholder for content the owner still has to provide. */
export const todo = (prompt) => `<span class="placeholder" data-todo>[${prompt}]</span>`;

/**
 * A photograph or screenshot. Without `src` it renders a placeholder box.
 * Always pass width/height (or ratio) so the page can be laid out before
 * the image loads.
 */
export function photo({ src, alt, caption, ratio = '4 / 3', width, height, className = '' }) {
  const media = src
    ? `<img src="${src}" alt="${alt}" loading="lazy" decoding="async"${width ? ` width="${width}" height="${height}"` : ''} style="aspect-ratio:${ratio}">`
    : `<div class="photo-ph" data-todo style="aspect-ratio:${ratio}" role="img" aria-label="Placeholder: ${alt}"><span>Photo needed:<br>${alt}</span></div>`;
  return `<figure class="${className}">${media}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;
}

/** A link inside a book that takes the visitor to another book. */
export const bookLink = (id, text) => `<a href="#/${id}" class="book-link">${text}</a>`;

/** Shared facts used in several places (only things that are confirmed). */
export const SITE = {
  name: 'Rashad Isayev',
  github: 'https://github.com/rashad-isayev',
  repo: 'https://github.com/rashad-isayev/rashad-isayev.github.io',
  course: 'SITE 1101 — Principles of Information Systems',
  university: 'ADA University',
};

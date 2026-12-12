import { photo, bookLink, SITE } from './blocks.js';

/**
 * HOME — Volume I, the introduction. Six pages:
 *   1 portrait · 2 title page · 3 Hello · 4 On this shelf ·
 *   5 Getting around · 6 Elsewhere
 *
 * The text is Rashad's own; the portrait is assets/images/home/portrait.webp.
 */

/* Restrained single-colour platform glyphs, drawn on a 24-unit grid. */
const ICON = {
  github:
    '<path d="M12 2.5a9.5 9.5 0 0 0-3 18.5c.48.09.65-.2.65-.46v-1.6c-2.64.57-3.2-1.27-3.2-1.27-.43-1.1-1.06-1.4-1.06-1.4-.86-.59.07-.58.07-.58.95.07 1.45.98 1.45.98.85 1.45 2.22 1.03 2.76.79.09-.61.33-1.03.6-1.27-2.1-.24-4.32-1.05-4.32-4.69 0-1.03.37-1.88.98-2.54-.1-.24-.43-1.2.09-2.5 0 0 .8-.26 2.61.97a9 9 0 0 1 4.76 0c1.81-1.23 2.61-.97 2.61-.97.52 1.3.19 2.26.1 2.5.6.66.97 1.51.97 2.54 0 3.65-2.22 4.45-4.34 4.68.34.3.65.88.65 1.78v2.64c0 .26.17.56.66.46A9.5 9.5 0 0 0 12 2.5Z" fill="currentColor"/>',
  linkedin:
    '<rect x="3" y="3" width="18" height="18" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7.6 10.2v6.3M7.6 7.4v.1M11.3 16.5v-6.3m0 2.9c0-1.7 1-2.9 2.5-2.9s2.4 1 2.4 2.8v3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  instagram:
    '<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="3.9" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="16.9" cy="7.1" r="1" fill="currentColor"/>',
  youtube:
    '<rect x="2.5" y="5.5" width="19" height="13" rx="3.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.2 9.2v5.6l4.8-2.8Z" fill="currentColor"/>',
};
const icon = (name) =>
  `<svg class="elsewhere__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">${ICON[name]}</svg>`;

const LINKS = [
  { name: 'GitHub', icon: 'github', href: SITE.github, label: 'github.com/rashad-isayev' },
  { name: 'LinkedIn', icon: 'linkedin', href: 'https://linkedin.com/in/isayevrashad', label: 'linkedin.com/in/isayevrashad' },
  { name: 'Instagram', icon: 'instagram', href: 'https://instagram.com/rashh.is', label: 'instagram.com/rashh.is' },
  { name: 'YouTube', icon: 'youtube', href: 'https://www.youtube.com/@rashadik', label: 'youtube.com/@rashadik' },
];

/** One row of the controls key: keys on the left, what they do on the right. */
const row = (keys, does) => `<div><dt>${keys}</dt><dd>${does}</dd></div>`;
const k = (label, name = label) => `<kbd aria-label="${name}">${label}</kbd>`;

export default {
  id: 'home',
  title: 'Home',
  blocks: [
    // Page 1: frontispiece portrait.
    {
      page: 'frontispiece',
      html: `
        <figure class="frontispiece">
          ${photo({ src: 'assets/images/home/portrait.webp', width: 960, height: 1200, alt: 'Rashad Isayev in a beige half-zip jumper, standing in front of a cream stone column', caption: 'Authored by Rashad Isayev', ratio: '4 / 5' })}
        </figure>`,
    },
    // Page 2: title page.
    {
      page: 'title',
      html: `
        <div class="title-page">
          <p class="title-page__over">Volume I</p>
          <h1 class="title-page__name">${SITE.name}</h1>
          <p class="title-page__line">Between logic and imagination.</p>
          <div class="title-page__rule" aria-hidden="true"></div>
          <p class="title-page__imprint">A Personal Collection</p>
        </div>`,
    },

    // Page 3.
    { chapter: 'Hello', kicker: 'Introduction', id: 'hello' },
    `<p class="lead">I've always been interested in understanding how things work and exploring what could be done differently. For me, programming is both a way of solving problems and a medium for creative expression.</p>`,
    `<p>This library brings together my experiences, projects, interests, and occasional thoughts. Feel free to look around.</p>`,

    // Page 4.
    { chapter: 'On this shelf', kicker: 'How to read this library', id: 'guide' },
    `<p class="lead lead--guide">This portfolio is a bookshelf. Five volumes of one series hold its parts, and you can take any of them down, read it, and put it back.</p>`,
    `<p>You are holding <em>Home</em>, the introduction.</p>`,
    `<p>${bookLink('about', 'About')} tells my story through my background, experiences, and interests. Some things, however, are not visible at first glance.</p>`,
    `<p>${bookLink('projects', 'Projects')} brings together the things I've built, documenting the ideas, challenges, and lessons behind them.</p>`,
    `<p class="keep-next">${bookLink('blog', 'Blog')} is a space for my thoughts, observations, and ideas, bound into pages as I write them.</p>`,
    `<p class="keep">${bookLink('memories', 'Memories')} belongs to those who have visited this library. Here, you can leave a handwritten mark of your visit and become part of its pages.</p>`,

    // Page 5: a compact, typeset key to the controls (kept as one block so
    // the paginator never splits it across two pages).
    { chapter: 'Getting around', kicker: 'Controls', id: 'controls' },
    `<div class="keys-page">
       <dl class="keys">
         ${row('Move the cursor', 'Look around the room')}
         ${row('Hover a book', 'Bring it forward; click to open it')}
         ${row('Corners or swipe', 'Turn the page')}
         ${row(`${k('Tab')} ${k('⇧ Tab', 'Shift Tab')}`, 'Move between books, links and objects')}
         ${row(`${k('Enter')} ${k('Space')}`, 'Select the focused book or object')}
         ${row(`${k('→', 'Right arrow')} ${k('PgDn', 'Page Down')}`, 'Next page')}
         ${row(`${k('←', 'Left arrow')} ${k('PgUp', 'Page Up')}`, 'Previous page')}
         ${row(`${k('Home')} ${k('End')}`, 'First page, last page')}
         ${row(k('Esc', 'Escape'), 'Return the book to the shelf')}
       </dl>
       <h3 class="keys__head">Ultraviolet flashlight <em>exclusive to About</em></h3>
       <dl class="keys">
         ${row(k('F'), 'Pick it up, or switch it on and off')}
         ${row(k('Q'), 'Put it back')}
         ${row(`${k('W')} ${k('A')} ${k('S')} ${k('D')}`, 'Aim it from the keyboard')}
         ${row('Move the cursor', 'Aim it; on a touch screen, drag')}
       </dl>
       <p class="keys__note">Clicking outside an open book also returns it to the shelf. Music is switched on and off from the header, and <a href="#/read">Read plainly</a> offers every book as simple text.</p>
     </div>`,

    // Page 6.
    { chapter: 'Elsewhere', kicker: 'Links', id: 'links' },
    `<p>Other places to find me and my work.</p>`,
    `<ul class="elsewhere">
       ${LINKS.map(
         (l) => `<li><a href="${l.href}" target="_blank" rel="noopener">${icon(l.icon)}<span class="elsewhere__name">${l.name}</span><span class="elsewhere__url">${l.label}</span></a></li>`
       ).join('\n       ')}
     </ul>`,
    `<p class="elsewhere__source">The source code of this library is <a href="${SITE.repo}" target="_blank" rel="noopener">on GitHub</a>.</p>`,
  ],
};

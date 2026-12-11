import { todo, photo, bookLink, SITE } from './blocks.js';

/**
 * HOME — the first book: who Rashad is, in his own words.
 *
 * Everything inside todo(...) is waiting for Rashad's own text. Facts that
 * are already confirmed (name, course, university, GitHub) are written out.
 */
export default {
  id: 'home',
  title: 'Home',
  blocks: [
    // Spread 1, left: frontispiece portrait.
    {
      page: 'frontispiece',
      html: `
        <figure class="frontispiece">
          ${photo({ alt: 'Portrait of Rashad Isayev (profile photo)', ratio: '4 / 5' })}
          <figcaption>${SITE.name}</figcaption>
        </figure>`,
    },
    // Spread 1, right: title page.
    {
      page: 'title',
      html: `
        <div class="title-page">
          <p class="title-page__over">A small library of</p>
          <h1 class="title-page__name">${SITE.name}</h1>
          <p class="title-page__line">${todo('One line about you, e.g. your programme and year at ADA University')}</p>
          <div class="title-page__rule" aria-hidden="true"></div>
          <p class="title-page__imprint">${SITE.university}<br>Baku, 2026</p>
        </div>`,
    },

    { chapter: 'Hello', kicker: 'Introduction', id: 'hello' },
    `<p class="lead">${todo('Two or three sentences introducing yourself, in your own voice: who you are, what you study, what you care about')}</p>`,
    `<p>${todo('Where you are now: your programme at ADA University, your year, and what drew you to it')}</p>`,
    `<p>${todo('What you enjoy building or learning, and the kind of problems you like to work on')}</p>`,
    `<p>${todo('What you are looking for next: internships, collaborations, areas you want to grow in')}</p>`,

    { chapter: 'On this shelf', kicker: 'How to read this library', id: 'guide' },
    `<p class="lead">This portfolio is a bookshelf. Four volumes of one series hold its parts, and you can take any of them down, read it and put it back.</p>`,
    `<p>You are holding <em>Home</em>, the introduction.</p>`,
    `<p>${bookLink('about', 'About')} is a journal I have not finished writing. Some of its pages hold photographs, letters and notes tucked between them. Open them and the journal fills in the story of my background, education and activities. If you would rather just read it, the ribbon on its first page shows everything at once.</p>`,
    `<p>${bookLink('projects', 'Projects')} documents the three projects from SITE 1101: Logic Gates, Hour of Code and Robotics.</p>`,
    `<p>${bookLink('blog', 'Blog')} is where my articles will be bound as I write them.</p>`,
    `<h3>Getting around</h3>`,
    `<ul>
       <li>Turn pages with the arrow keys, the page corners, or by swiping.</li>
       <li>Press <kbd>Esc</kbd>, or click outside the book, to put it back.</li>
       <li>Every book is also available as plain text under <a href="#/read">Read plainly</a>.</li>
     </ul>`,

    { chapter: 'Elsewhere', kicker: 'Links', id: 'links' },
    `<p class="no-indent">The source code of this website, and of my other public work, is on GitHub:</p>`,
    `<ul class="link-list">
       <li><a href="${SITE.repo}" target="_blank" rel="noopener">This library's source code</a></li>
       <li><a href="${SITE.github}" target="_blank" rel="noopener">github.com/rashad-isayev</a></li>
       <li>${todo('LinkedIn or other public profiles you want listed (optional)')}</li>
     </ul>`,
    `<p class="colophon">Built for ${SITE.course} at ${SITE.university}. Set in Literata, Caveat and IBM Plex Mono. The room, the shelf and the books are drawn in the browser with Three.js.</p>`,
  ],
};

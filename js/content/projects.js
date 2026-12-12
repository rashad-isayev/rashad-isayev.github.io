import { SITE } from './blocks.js';
import { DATA } from './store.js';
import { escapeHtml as esc } from './markdown.js';
import { contentsEntry } from '../book/paginate.js';

/**
 * PROJECTS — Volume III, in two parts.
 *
 * Course Projects: the three SITE 1101 projects, written by hand here.
 * They never depend on GitHub, so they are always in the book.
 *
 * Independent Projects: Rashad's public GitHub repositories, from the
 * catalogue the site build generates (data/projects.json; see
 * tools/build/projects.js and docs/managing-content.md). Each starts its own
 * chapter; the contents list and the page numbers follow automatically.
 */
const COURSE = 'Course Projects';
const INDEPENDENT = 'Independent Projects';

// YouTube's play-button mark, drawn in one colour like the GitHub mark.
const YOUTUBE_MARK =
  '<svg class="gh-mark yt-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z"/></svg>';

/** A photograph from a course project: shown whole (never cropped), at one
 *  height for every plate, with the book's caption. */
const plate = ({ src, width, height, alt, caption }) =>
  `<figure class="course-photo"><img src="assets/images/projects/${src}.webp" width="${width}" height="${height}" alt="${esc(alt)}" loading="lazy" decoding="async"><figcaption>${esc(caption)}</figcaption></figure>`;

/** One course project: its text, the video link, then its two photographs. */
const project = ({ n, id, title, kicker, text, video, photos }) => [
  { chapter: title, kicker: `Course project ${String(n).padStart(2, '0')} · ${kicker}`, id, part: COURSE },
  ...text.map((t, i) => `<p${i === 0 ? ' class="lead"' : ''}>${esc(t)}</p>`),
  `<p class="repo-links keep"><a href="${esc(video)}" target="_blank" rel="noopener noreferrer" class="repo-links__source">${YOUTUBE_MARK}Watch project video</a></p>`,
  ...photos.map(plate),
];

const courseProjects = [
  ...project({
    n: 1,
    id: 'logic-gates',
    title: 'Logic Gates',
    kicker: 'Digital logic',
    text: [
      'For our first project, we built logic gates using physical electronic components on a breadboard. It was interesting to see how the Boolean operations we had studied in class could actually be implemented using wires and transistors.',
      'Working with physical circuits was quite different from writing code. Even a small mistake in the wiring could affect the entire circuit.',
    ],
    video: 'https://youtu.be/OxZcXes4e-g',
    photos: [
      { src: 'logic-gates-breadboard', width: 1000, height: 870, alt: 'Rashad leaning over a breadboard, pressing a jumper wire into place beside its power module', caption: 'Working on our logic gate circuit.' },
      { src: 'logic-gates-assembling', width: 1000, height: 637, alt: 'Two hands fitting orange and yellow jumper wires into a breadboard, with a transistor lying on the table in front', caption: 'Connecting the electronic components.' },
    ],
  }),
  ...project({
    n: 2,
    id: 'hour-of-ai',
    title: 'Hour of AI',
    kicker: 'Teaching programming',
    text: [
      'For our second project, we visited a school and introduced students to programming through interactive activities.',
      'I explained some of the basic concepts on the blackboard and demonstrated coding exercises on my laptop. It was a different experience for me because, instead of learning programming myself, I had to explain it to someone who was just getting started.',
    ],
    video: 'https://youtu.be/x-3-xO95mcQ',
    photos: [
      { src: 'hour-of-ai-blackboard', width: 1000, height: 610, alt: 'Rashad writing on a green blackboard covered in chalk diagrams, with students gathered close around him', caption: 'Explaining programming concepts on the blackboard.' },
      { src: 'hour-of-ai-laptop', width: 1000, height: 636, alt: 'Rashad in a classroom holding an open laptop that shows a block-based coding game', caption: 'Demonstrating a coding exercise to the students.' },
    ],
  }),
  ...project({
    n: 3,
    id: 'robotics',
    title: 'Robotics',
    kicker: 'Hardware & control',
    text: [
      'For our third project, we worked with a LEGO Mindstorms EV3 robot and programmed it to navigate a track marked on the floor.',
      'Unlike most of my previous programming experience, this project involved controlling something physical. We had to test how the robot responded to our code and make adjustments based on its actual movements.',
    ],
    video: 'https://youtu.be/xl1BdaiO93A',
    photos: [
      { src: 'robotics-track', width: 1000, height: 586, alt: 'A LEGO Mindstorms EV3 robot at the corner of a rectangular track of black tape on a tiled floor', caption: 'Testing our robot on the track.' },
      { src: 'robotics-code', width: 746, height: 552, alt: 'Rashad pressing a button on the EV3 robot, holding a phone, next to the black tape line', caption: "Working on the robot's code." },
    ],
  }),
];

/* ------------------------------------------------ independent projects */

const MONTH = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : '');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A slug-safe id for a repository's chapter (and its address). */
export const repoId = (name) => `repo-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

function figure({ src, alt, caption }) {
  return `<figure class="repo-figure"><img src="${esc(src)}" alt="${esc(alt ?? '')}" loading="lazy" decoding="async" referrerpolicy="no-referrer">${
    caption ? `<figcaption>${esc(caption)}</figcaption>` : ''
  }</figure>`;
}

function repoBlocks(p) {
  const year = p.created ? new Date(p.created).getFullYear() : '';
  const kicker = [p.featured ? 'Featured' : '', p.language, year].filter(Boolean).join(' · ');
  const blocks = [{ chapter: esc(p.title || p.name), kicker: esc(kicker), id: repoId(p.name), part: INDEPENDENT, link: true }];

  const paragraphs = p.text?.length ? p.text : p.description ? [p.description] : [];
  paragraphs.forEach((t, i) => blocks.push(`<p${i === 0 ? ' class="lead"' : ''}>${esc(t)}</p>`));
  if (p.cover) blocks.push(figure(p.cover));

  const facts = [];
  if (p.languages?.length) facts.push(['Written in', p.languages.join(', ')]);
  if (p.topics?.length) facts.push(['Topics', p.topics.join(', ')]);
  if (p.created) facts.push(['Begun', MONTH(p.created)]);
  if (p.updated) facts.push(['Last worked on', MONTH(p.updated)]);
  if (p.license) facts.push(['Licence', p.license]);
  if (p.stars || p.forks) facts.push(['On GitHub', [p.stars ? plural(p.stars, 'star') : '', p.forks ? plural(p.forks, 'fork') : ''].filter(Boolean).join(', ')]);
  blocks.push(
    `<dl class="repo-facts keep">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`,
    `<p class="repo-links keep"><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" class="repo-links__source">Source on ${GITHUB_MARK}GitHub</a>${
      p.homepage ? ` <span aria-hidden="true">·</span> <a href="${esc(p.homepage)}" target="_blank" rel="noopener noreferrer">Visit the project</a>` : ''
    }</p>`
  );
  for (const shot of p.screenshots ?? []) blocks.push(figure(shot));
  return blocks;
}

// GitHub's own mark (Octicons "mark-github"), set inline with the text.
const GITHUB_MARK =
  '<svg class="gh-mark" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>';

function independentProjects() {
  const catalogue = DATA.projects;
  const list = (catalogue?.projects ?? []).filter((p) => p && p.name && /^https:\/\/github\.com\//.test(p.url ?? ''));
  if (list.length) return list.flatMap(repoBlocks);
  // Only reached if the catalogue could not be loaded at all.
  return [
    { chapter: 'On GitHub', kicker: INDEPENDENT, id: 'independent', part: INDEPENDENT },
    `<p class="lead">My own projects are listed here from GitHub, and they could not be loaded just now.</p>`,
    `<p>They are all on <a href="${SITE.github}" target="_blank" rel="noopener noreferrer">my GitHub profile</a>.</p>`,
  ];
}

export default {
  id: 'projects',
  title: 'Projects',
  blocks: () => [
    {
      page: 'title',
      html: `
        <div class="title-page">
          <p class="title-page__over">Volume III</p>
          <h1 class="title-page__name">Projects</h1>
          <p class="title-page__line">The ideas, challenges, and lessons behind the things I've built.</p>
          <div class="title-page__rule" aria-hidden="true"></div>
          <p class="title-page__imprint">${SITE.name}<br>A Personal Collection</p>
        </div>`,
    },
    {
      contents: true,
      // The course part names its course; the independent part its source.
      render: (chapters, { bookId }) => ({ entries: contentsWithParts(chapters, bookId) }),
    },
    ...courseProjects,
    ...independentProjects(),
  ],
};


function contentsWithParts(chapters, bookId) {
  // Names and page numbers only, under the two part headings.
  const out = [];
  let part = null;
  for (const c of chapters) {
    if (c.part !== part) {
      part = c.part;
      const li = document.createElement('li');
      li.className = 'contents__part';
      li.innerHTML = `<span class="contents__part-name">${part}</span>`;
      out.push(li);
    }
    out.push(contentsEntry({ ...c, kicker: '', summary: '' }, bookId));
  }
  return out;
}
